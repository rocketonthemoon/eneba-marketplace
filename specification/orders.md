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
        API->>DB: Read current prices, lock keys FOR UPDATE SKIP LOCKED
        alt Not enough keys / price changed
            API->>DB: ROLLBACK
            API-->>B: 409 OUT_OF_STOCK or 409 PRICE_CHANGED
        else Keys locked
            API->>DB: Keys → RESERVED (reserved_until = now + 15 min)<br/>Insert order PENDING (expires_at = now + 15 min)
            API->>DB: COMMIT
            API->>Pay: Create checkout session (10 s timeout, provider idempotency key = order id)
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

**If the server crashes between Tx 1 and Tx 2**, the order is PENDING with no checkout URL. Nothing is lost: the sweeper (section 4) expires it and frees the keys after 15 minutes. A retry with the same Idempotency-Key in the meantime resumes it (section 3).

**Deadlock rule:** always lock keys sorted by `product_id ASC, id ASC`.

**False "out of stock" under contention:** `SKIP LOCKED` skips keys another checkout is holding. If those are released a moment later, a buyer could see `OUT_OF_STOCK` while stock exists. The API retries the lock once before answering 409.

---

## 2. Payment session lifetime

Our reservation lasts **15 minutes**. Hosted checkout pages can live longer (Stripe Checkout's minimum is 30 minutes). We set the provider session to expire at the **provider's minimum**. A payment that arrives after our 15 minutes takes the "late payment" path (section 5). That path is expected, not exotic, so it is fully tested.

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
| `PENDING` with a checkout URL | Same | `200 { orderId, checkoutUrl }` (same as before) |
| `PENDING` without a checkout URL (provider call failed or crashed) | Same | Call the provider again (same provider idempotency key), then `200` or `503` |
| `COMPLETED`, `NEEDS_FULFILLMENT` or `EXPIRED` | Same | `409 ORDER_ALREADY_FINALIZED { orderId, status }` — frontend opens the order, or starts over with a new key if `EXPIRED` |

---

## 4. Order status

### States

| Status | Meaning | Final in the MVP? |
|:--|:--|:--|
| `PENDING` | Keys reserved, waiting for payment | No |
| `COMPLETED` | Paid; keys are `SOLD` and can be revealed | Yes |
| `EXPIRED` | Not paid in time, payment failed, or provider unreachable. Keys released | Yes, except a late success webhook (below) |
| `NEEDS_FULFILLMENT` | Paid, but we could not hand out all keys, or the paid amount didn't match. A human fixes it with SQL in the MVP | Yes |

`REFUNDED` is **deferred** with the admin console ([scope.md](./scope.md)). It is not used in the MVP.

### Transitions

```mermaid
stateDiagram-v2
    [*] --> PENDING: checkout Tx 1
    PENDING --> COMPLETED: success webhook, keys still reserved
    PENDING --> NEEDS_FULFILLMENT: success webhook, amount mismatch
    PENDING --> EXPIRED: failure webhook / sweeper / provider error
    EXPIRED --> COMPLETED: late success webhook, replacement keys found
    EXPIRED --> NEEDS_FULFILLMENT: late success webhook, no replacement keys
    COMPLETED --> [*]
    NEEDS_FULFILLMENT --> [*]
```

| Event | Order is… | Result |
|:--|:--|:--|
| Success webhook | `PENDING` | Reserved keys → `SOLD`, order → `COMPLETED`. Keys and order share one expiry, so a `PENDING` order always still holds its keys |
| Success webhook | `EXPIRED` | **Late payment:** allocate fresh `AVAILABLE` keys for **every** line → `COMPLETED`. If any line can't be filled, allocate nothing → `NEEDS_FULFILLMENT` (all-or-nothing keeps the manual fix simple) |
| Success webhook | `COMPLETED` or `NEEDS_FULFILLMENT` | Ignore, return 200 |
| Failure / cancel / expired webhook | `PENDING` | Order → `EXPIRED`, keys → `AVAILABLE` |
| Failure / cancel / expired webhook | Anything else | Ignore, return 200 (a failure never undoes a payment) |
| Sweeper finds `expires_at < now()` | `PENDING` | Order → `EXPIRED`, keys → `AVAILABLE` |
| Success webhook with wrong amount or currency | `PENDING` or `EXPIRED` | Order → `NEEDS_FULFILLMENT`; any `RESERVED` keys → `AVAILABLE` so they never stay stuck. A person allocates keys by hand after checking the payment |

**Lock order:** every path that changes keys (checkout, webhook, sweeper, compensating step) updates them `ORDER BY product_id, id`. The stock trigger then updates product rows in the same order, so two paths can't deadlock.

### The expiry sweeper

- Runs **every 60 seconds** inside the API process.
- Each run: `SELECT … FROM orders WHERE status = 'PENDING' AND expires_at < now() ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED`. For each order, in **one transaction**: order → `EXPIRED`, its `RESERVED` keys → `AVAILABLE`.
- **Limit and upgrade path:** one API instance runs it. With several instances, `SKIP LOCKED` already keeps them from clashing. If backlogs exceed 100 orders a minute, raise the batch size or move to a job queue.

---

## 5. Payment webhooks

`POST /api/webhooks/payment` is called by the provider, not the browser.

**Route rules:** no session auth, no CSRF/Origin check, and **not** counted by the per-IP rate limiter (all webhooks come from a few provider IPs). The HMAC signature is the only authentication.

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
    find -- No --> ok3([COMMIT, 200 — log 'unknown order'])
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
- **Cold starts:** the provider retries on `502`/timeouts, so a sleeping backend loses nothing ([specs.md §4.1](./specs.md)).

---

## 6. Returning from the payment page

The provider redirects the buyer to `/orders/:id/confirmation` for **both** success and cancel (`?cancelled=1` on cancel). The page polls `GET /api/orders/:id` every 2 seconds for up to 60 seconds.

| Order status | Page shows |
|:--|:--|
| `COMPLETED` | "Payment successful" + "View your keys" |
| `PENDING`, not cancelled | "Processing your payment…" (keeps polling) |
| `PENDING`, `?cancelled=1` | "Payment cancelled. Your items are back in your cart." + "Back to cart" |
| `EXPIRED` | "Payment was not completed. Your keys have been released." |
| `NEEDS_FULFILLMENT` | "Payment received — we're preparing your keys. We'll email you within 24 hours." |

A link to `/orders` is always visible.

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
- **Limit and upgrade path:** decrypting a handful of keys costs microseconds, so no cache is needed. If reveal traffic ever matters, rate-limit the endpoint per user — still without caching plaintext.
