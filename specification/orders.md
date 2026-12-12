# Orders — Checkout, Status, Webhooks, Reveal

The single source of truth for how an order is created, paid, expired and revealed. Other docs ([specs.md §5](./specs.md), [scope.md](./scope.md), [edge-cases.md §5–6](./edge-cases.md), [US-4](./userstories/04-cart-checkout.md), [US-5](./userstories/05-key-reveal.md)) summarize this file. If they disagree, this file wins.

**Related docs:** [api-conventions.md](./api-conventions.md) (error format) · [ER/database-schema.md](./ER/database-schema.md) · [Payment-provider.md](./Payment-provider.md)

---

## Why this matters

Checkout is where money and keys change hands. Three promises must hold even when the network, the payment provider or our server fails:

| Promise | What it means for the buyer |
|:--|:--|
| **No double charges** | Retrying "Pay Now" never creates a second order |
| **No duplicate keys** | Two buyers can never receive the same key |
| **No lost money** | If the buyer paid, they get keys — or the order is flagged for a human |

---

## 1. Checkout in two short transactions

**The problem with one big transaction:** calling the payment provider inside a database transaction would hold row locks and a pooled connection for up to 10 seconds. The pool has about 10 connections ([edge-cases.md 8.2](./edge-cases.md)), so ten slow checkouts would stall the whole API.

**The fix:** reserve first and commit, *then* call the provider. If the provider fails, a second small transaction undoes the reservation (a "compensating" step).

```mermaid
sequenceDiagram
    participant B as Browser
    participant API as Go API
    participant DB as PostgreSQL
    participant Pay as Payment provider

    B->>API: POST /api/orders/checkout (Idempotency-Key, items, waiverAccepted)
    API->>DB: Tx 1 — look up (user_id, idempotency_key)
    alt Key already used
        API-->>B: Replay rules (section 3)
    else New key
        API->>DB: Count caller's PENDING orders, read current prices,<br/>lock keys FOR UPDATE SKIP LOCKED
        alt Too many pending / unknown product / price changed / not enough keys
            API->>DB: ROLLBACK
            API-->>B: 409 PENDING_ORDER_LIMIT, 404 PRODUCT_NOT_FOUND,<br/>409 PRICE_CHANGED or OUT_OF_STOCK
        else Keys locked
            API->>DB: Keys → RESERVED (reserved_until = now + 15 min)<br/>Insert order PENDING (expires_at = now + 15 min)
            API->>DB: COMMIT
            API->>Pay: Create checkout session (10 s timeout, provider idempotency key = order id,<br/>client_reference_id = order id, card payments only)
            alt Provider OK
                Pay-->>API: session id + checkout URL
                API->>DB: Tx 2 — save provider_checkout_id, checkout_url
                API-->>B: 201 { orderId, checkoutUrl }
            else Timeout or 5xx
                API->>DB: Tx 2 — order → EXPIRED, its keys → AVAILABLE
                API-->>B: 503 SERVICE_UNAVAILABLE
            end
        end
    end
```

**Request body example:**

```json
{
  "items": [
    { "productId": "3f2a…", "quantity": 2, "unitPriceCents": 1999 }
  ],
  "waiverAccepted": true
}
```

`unitPriceCents` is the price the cart showed. The server **never charges it** — `total_cents` is computed from database prices. It is only compared: if any line differs, the answer is `409 PRICE_CHANGED` with the current prices.

**Limits on one request:** at most **50 lines** and 10 per line (`400 VALIDATION_FAILED` above that), matching the cart cap ([US-4.1](./userstories/04-cart-checkout.md)). A product may appear on one line only (`400 VALIDATION_FAILED`, reason `duplicate`), as `order_items` holds one line per product.

**Unknown or inactive product:** `404 PRODUCT_NOT_FOUND` with `details.items: [{ "productId" }]`, so the frontend can drop those lines. It is checked before prices.

**Provider refuses the request** (an error that is not a timeout or 5xx): the same compensating step runs, then `500 INTERNAL` with an alert log.

**At most 2 `PENDING` orders per user.** Without a cap, one account could mint new idempotency keys and reserve a product's whole stock for 15 minutes at a time. A third checkout gets `409 PENDING_ORDER_LIMIT`; the frontend sends the buyer to `/orders` to finish or wait out the open one. Tx 1 takes a per-user transaction advisory lock first, so the count and the insert are one step and two checkouts of one user never race past the cap.

**If the server crashes between Tx 1 and Tx 2**, the order is PENDING with no checkout URL. The buyer never received a payment link, so nobody can pay it. The sweeper (section 4) expires it and frees the keys after 15 minutes. A retry with the same Idempotency-Key in the meantime resumes it (section 3).

**Provider timeout in Tx 2 is guarded too:** a timeout doesn't prove the session wasn't created, but the buyer never got its URL, so expiring the order is safe. The update is `WHERE id = $1 AND status = 'PENDING'` like every transition (section 4).

**Deadlock rule:** always lock keys sorted by `product_id ASC, id ASC`.

**False "out of stock" under contention:** `SKIP LOCKED` skips keys another checkout is holding. If those are released a moment later, a buyer could see `OUT_OF_STOCK` while stock exists. The API retries the lock once before answering 409.

---

## 2. Payment session lifetime

**The problem:** our reservation lasts **15 minutes**, but Stripe Checkout sessions live at least **30 minutes**. Left alone, a buyer could pay on minute 20 after their keys were released, and the order would often end in a manual refund.

**The fix — close the payment window when the reservation ends:**

| When | What happens |
|:--|:--|
| Checkout | The session ends at `expires_at + 31 min` (46 min after checkout), and `client_reference_id` = our order id. The end time is fixed by the order, so a retry with the same provider idempotency key sends an identical request (Stripe refuses a reused key with different parameters), and it is still more than the provider's 30-minute minimum away at any retry inside the reservation |
| Minute 15, sweeper picks the order | It **asks the provider** for the session before expiring anything (section 4) |
| Session already paid (webhook lost or late) | Fulfil exactly as the success webhook would |
| Session still open | **Expire the session at the provider first**, then expire the order. The buyer can no longer pay |

The late-payment path (section 5) still exists for the rare race where a payment lands between the provider check and the expiry, so it stays fully tested.

**Limit and upgrade path:** this needs one provider call per expiring order. If that ever matters, set the provider session lifetime equal to the reservation where the provider allows it.

---

## 3. Idempotency key rules

The browser sends an `Idempotency-Key` header (a UUID) with every checkout. The server stores it with a **hash of the request body** (`orders.request_hash`).

### When the browser makes a new key

| Event | New key? |
|:--|:--|
| First "Pay Now" | Yes |
| Network retry / double click of the same request | **No** — reuse it |
| Any `4xx` answer (`OUT_OF_STOCK`, `PRICE_CHANGED`, waiver missing, `ORDER_ALREADY_FINALIZED`…) | Yes |
| `503 SERVICE_UNAVAILABLE` (the compensating step already expired the order) | Yes |
| The cart changes | Yes |
| Redirect to the payment page happened | Yes (next checkout is a new purchase) |

### What the server returns when a key is reused

| Existing order | Request body | Response |
|:--|:--|:--|
| Any | Different hash | `422 IDEMPOTENCY_KEY_REUSED` |
| `PENDING`, `expires_at` passed | Same | Expire it now (as the sweeper would: provider session first), then `409 ORDER_ALREADY_FINALIZED { status: "EXPIRED" }`. If the session can't be closed because it was just paid, the order is left for the webhook: `409 ORDER_ALREADY_FINALIZED { status: "PENDING" }`, and the frontend opens the order |
| `PENDING` with a checkout URL | Same | `200 { orderId, checkoutUrl }` (same as before) |
| `PENDING` without a checkout URL (provider call failed or crashed) | Same | Call the provider again (same provider idempotency key), then `200` or `503` |
| `COMPLETED`, `NEEDS_FULFILLMENT` or `EXPIRED` | Same | `409 ORDER_ALREADY_FINALIZED { orderId, status }` — frontend opens the order, or starts over with a new key if `EXPIRED` |

**Two first requests at the same moment** (same key, sent twice in parallel) both miss the lookup; the second insert fails on `UNIQUE (user_id, idempotency_key)` (Postgres error `23505`). The server catches it, re-reads the existing order and applies the table above — it never answers 500.

---

## 4. Order status

### States

| Status | Meaning | Final in the MVP? |
|:--|:--|:--|
| `PENDING` | Keys reserved, waiting for payment | No |
| `COMPLETED` | Paid; keys are `SOLD` and can be revealed | Yes |
| `EXPIRED` | Not paid in time, payment failed, or provider unreachable. Keys released | Yes, except a late success webhook (below) |
| `NEEDS_FULFILLMENT` | Paid, but we could not hand out all keys, or the paid amount didn't match. `status_reason` says why. A human fixes it ([operations.md §6](./operations.md)) | Yes |

`REFUNDED` is **deferred** with the admin console ([scope.md](./scope.md)). It is not used in the MVP.

### Transitions

```mermaid
stateDiagram-v2
    [*] --> PENDING: checkout Tx 1
    PENDING --> COMPLETED: success webhook, keys still reserved
    PENDING --> NEEDS_FULFILLMENT: success webhook, amount or key-count mismatch
    PENDING --> EXPIRED: session-expired webhook / sweeper / provider error
    EXPIRED --> COMPLETED: late success webhook, replacement keys found
    EXPIRED --> NEEDS_FULFILLMENT: late success webhook, no replacement keys
    COMPLETED --> [*]
    NEEDS_FULFILLMENT --> [*]
```

| Event | Order is… | Result |
|:--|:--|:--|
| Success webhook | `PENDING` | Reserved keys → `SOLD`, order → `COMPLETED`. The number of keys moved must equal the ordered quantity; if not, roll back to `NEEDS_FULFILLMENT` (`KEY_COUNT_MISMATCH`), release the order's `RESERVED` keys so they never stay stuck, and alert |
| Success webhook | `EXPIRED` | **Late payment:** allocate fresh `AVAILABLE` keys for **every** line → `COMPLETED`. If a line comes up short, retry the allocation up to 3 times (keys can be briefly locked by a checkout that then fails). Still short → allocate nothing → `NEEDS_FULFILLMENT` (`NO_KEYS`). All-or-nothing keeps the manual fix simple |
| Success webhook | `COMPLETED` or `NEEDS_FULFILLMENT` | Ignore, return 200 |
| Session-expired webhook | `PENDING` | Order → `EXPIRED`, keys → `AVAILABLE` |
| Session-expired webhook | Anything else | Ignore, return 200 (a failure never undoes a payment) |
| Sweeper finds `expires_at < now()` | `PENDING` | Check the provider first (section 2), then order → `EXPIRED`, keys → `AVAILABLE` |
| Success webhook with wrong amount or currency | `PENDING` or `EXPIRED` | Order → `NEEDS_FULFILLMENT` (`AMOUNT_MISMATCH`); any `RESERVED` keys → `AVAILABLE` so they never stay stuck. A person allocates keys by hand after checking the payment |

**Every success records the payment:** `paid_amount_cents`, `paid_currency`, `provider_payment_id` and `completed_at` are written in the same transaction, even when the result is `NEEDS_FULFILLMENT`. Without them a refund can't be traced.

**Guarded transitions:** every status change is `UPDATE orders SET status = $new WHERE id = $1 AND status = $expected`. Zero rows updated means another path got there first; the caller re-reads and follows the table. Transactions use Postgres's default **READ COMMITTED** isolation; the row locks and guards above provide the safety.

**Lock order:** every path that changes keys (checkout, webhook, sweeper, compensating step) updates them `ORDER BY product_id, id`. The stock trigger then updates product rows in the same order, so two paths can't deadlock. `products.sold_count` is updated in the same transaction, in the same `product_id` order.

### The expiry sweeper

- Runs **once at startup**, then **every 60 seconds**, inside the API process. The startup run matters: the free instance sleeps after 15 idle minutes — as long as a reservation — so expired reservations are released the moment it wakes, not a minute later.
- **Only one instance sweeps:** each run starts with `pg_try_advisory_lock`; an instance that doesn't get it skips the run.
- Each run reads up to 100 candidates (`status = 'PENDING' AND expires_at < now() ORDER BY expires_at LIMIT 100`, no lock), then handles **each order on its own**:

| Step | Detail |
|:--|:--|
| 1. Ask the provider (outside any transaction) | Only if the order has a `provider_checkout_id`. Paid → run the success path. Open → expire the session at the provider. Provider unreachable → skip this order until the next run |
| 2. One short transaction per order | Lock the order, guarded update `PENDING → EXPIRED`, release its `RESERVED` keys `ORDER BY product_id, id` |
| Provider down for a long time | Once `now() > expires_at + 32 min` the provider session has expired on its own (it ends at `expires_at + 31 min`, section 2, plus 1 min of slack), so step 2 runs without step 1 |

- One transaction per order keeps the lock order intact; a batch transaction would lock keys in `expires_at` order across orders and could deadlock with checkout.
- **Housekeeping in the same loop:** delete `sessions` past `expires_at`, and `webhook_events` older than 90 days.
- **Limit and upgrade path:** if backlogs exceed 100 orders a minute or the provider calls slow it down, move the sweeper to a separate worker or a job queue.

---

## 5. Payment webhooks

`POST /api/webhooks/payment` is called by the provider, not the browser.

**Route rules:** no session auth, no CSRF/Origin check, and **not** counted by the per-IP rate limiter (all webhooks come from a few provider IPs). The HMAC signature is the only authentication.

**Signature check, in this order, before any JSON decoding or database write:**

1. Cap the body at **64 KB** (`413` above that).
2. Read the **raw bytes** — re-encoded JSON would change the signature.
3. Verify the HMAC with a constant-time compare and a **5-minute timestamp tolerance**, so a captured webhook can't be replayed later. With Stripe this is `webhook.ConstructEvent`; the mock adapter signs `timestamp.payload` the same way.

**Which events mean what** (the MVP takes card payments only, so there are no delayed payment methods):

| Provider event | Meaning | Action |
|:--|:--|:--|
| `checkout.session.completed` with `payment_status = paid` | Success | Transition table (section 4) |
| `checkout.session.expired` | Failure (final) | Transition table (section 4) |
| `payment_intent.payment_failed` | One declined card attempt — the buyer can retry on the same page | Store, ignore |
| Anything else | Not used | Store, ignore |

**Matching an event to an order** uses `client_reference_id` (our order id, set at checkout). It works even if Tx 2 never saved `provider_checkout_id`.

```mermaid
flowchart TD
    rx([Webhook received]) --> sig{HMAC valid?}
    sig -- No --> r403([403, log attempt])
    sig -- Yes --> tx[BEGIN]
    tx --> dedup{"INSERT webhook_events (provider, event_id)<br/>ON CONFLICT DO NOTHING — inserted?"}
    dedup -- No: duplicate --> ok1([COMMIT, 200])
    dedup -- Yes --> kind{Event type?}
    kind -- Other type --> ok2([COMMIT, 200 — stored, ignored])
    kind -- Success / failure --> find{Order found? lock FOR UPDATE}
    find -- No --> ok3([COMMIT, 200 — payload kept, alert 'unknown order'])
    find -- Yes --> st{Event changes this status?<br/>see table, section 4}
    st -- No --> ok5([COMMIT, 200 — ignored])
    st -- Yes --> amt{Success: amount = total_cents<br/>and currency = EUR?}
    amt -- No --> nf([Order → NEEDS_FULFILLMENT, release reserved keys,<br/>log alert, COMMIT, 200])
    amt -- Yes / failure event --> apply[Apply the transition table, section 4]
    apply --> ok4([COMMIT, 200])
    tx -. any error .-> rb([ROLLBACK, 500 — provider retries])
```

- **Dedup and fulfilment share one transaction.** If fulfilment fails, the `webhook_events` row rolls back too, so the provider's retry is processed instead of being swallowed as a duplicate.
- **Dedup key is `(provider, event_id)`** so event ids from two providers can never collide.
- **Every event's raw JSON is kept** in `webhook_events.payload` (90 days), so a lost or odd payment can be investigated and replayed by hand.
- **Unknown order** (a valid signature but no matching order, e.g. a test event from the dashboard) returns 200 — retrying wouldn't help — but raises an alert ([operations.md §6](./operations.md)) instead of only logging.
- **Cold starts:** the provider retries on `502`/timeouts ([specs.md §4.1](./specs.md)). Retries are limited, so the sweeper's provider check (section 4) is the safety net for a webhook that never arrives.

---

## 6. Returning from the payment page

The provider redirects the buyer to `/orders/:id/confirmation` for **both** success and cancel (`?cancelled=1` on cancel). The page polls `GET /api/orders/:id` every 2 seconds for up to 60 seconds.

| Order status or condition | Page shows |
|:--|:--|
| `COMPLETED` | "Payment successful" + "View your keys" |
| `PENDING`, not cancelled | "Processing your payment…" (keeps polling) |
| `PENDING`, `?cancelled=1` | "Payment cancelled. Your items are back in your cart." + "Back to cart" |
| `EXPIRED` | "Payment was not completed. Your keys have been released." |
| `NEEDS_FULFILLMENT` | "Payment received — we're preparing your keys by hand. They will appear in your orders; your order number is EM-…" (the MVP sends no emails) |
| Still `PENDING` after 60 s | "Still processing your payment" — the order will appear in your orders once the payment is confirmed |
| `404` | "Order not found" (someone else's order looks the same as a missing one) |
| No answer for 60 s | "We couldn't load your order" |

A link to `/orders` is always visible. `EXPIRED` and the cancelled view also link back to the cart.

**What happens to the cart:** it is emptied when the page sees `COMPLETED` or `NEEDS_FULFILLMENT` for the order this browser tab just checked out (its id is kept in session storage at the redirect). It is kept on cancel and on `EXPIRED`, and opening an older order's confirmation page later never empties it.

---

## 7. Revealing keys

### Keys belong to order lines

An order line (`order_items`) can have quantity > 1, so it owns several keys. Each key stores `digital_keys.order_item_id`, set when it is reserved (or re-allocated on a late payment).

### Endpoint

`POST /api/orders/:id/keys/reveal` with body `{ "orderItemId": "…" }`.

**Example response:**

```json
{
  "orderItemId": "7c1e…",
  "codes": ["ABCDE-FGHIJ-KLMNO", "PQRST-UVWXY-Z1234"],
  "activationSteps": ["Open Steam", "Games → Activate a Product", "Enter the key"]
}
```

### Rules

| Check | Failure |
|:--|:--|
| Order belongs to the caller | `404 ORDER_NOT_FOUND` (not 403 — don't confirm it exists) |
| `orderItemId` is in this order | `404 ORDER_NOT_FOUND` |
| Order is `COMPLETED` | `400 ORDER_NOT_COMPLETED` (also for `NEEDS_FULFILLMENT`; the UI explains) |

- **Every reveal decrypts** the keys with AES-256-GCM. Plaintext is **never stored or cached** anywhere — not in the database, not in memory between requests.
- `revealed_at` is set only where it is still `NULL` (first reveal). A re-reveal returns the same codes because the ciphertext hasn't changed.
- **Rate limit:** 10 reveals per minute per user ([api-conventions.md §5](./api-conventions.md)), so a stolen session can't silently pull every key at machine speed.
- **Audit line:** every reveal writes one structured log line — user id, order item id, request id, client IP — and **never** the codes.
- **No caching anywhere:** the response carries `Cache-Control: no-store`.
- **Limit and upgrade path:** decrypting a handful of keys costs microseconds, so no cache is needed. If reveal history must be queryable, add a `key_reveals` table (deferred with `audit_logs`).
