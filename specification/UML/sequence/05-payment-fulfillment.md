# Sequence Diagrams — Payment, Fulfillment & Reservation Expiry

**Why this matters:** Shows the asynchronous half of a purchase — what happens after the buyer leaves our site — and how the webhook, the sweeper and the confirmation page interact.

**Sources:** [04-cart-checkout.md](../../userstories/04-cart-checkout.md) (US-4.4 – US-4.6) · [edge-cases.md §5](../../edge-cases.md) · [orders.md §4–6](../../orders.md)

---

## 1. Payment webhook (US-4.4, US-4.5)

```mermaid
sequenceDiagram
    autonumber
    participant Pay as Stripe Test
    participant API as Go API
    participant DB as PostgreSQL

    Pay->>API: POST /api/webhooks/payment (HMAC-signed, no session, no rate limit)
    Note over API: Body ≤ 64 KB, verify HMAC on the raw bytes,<br/>timestamp within 5 min — before any JSON decoding
    alt Invalid HMAC or stale timestamp
        API->>API: Log attempt
        API-->>Pay: 403
    else Valid HMAC
        API->>DB: BEGIN
        API->>DB: INSERT INTO webhook_events (provider, event_id, payload) ON CONFLICT DO NOTHING
        alt Duplicate delivery
            API->>DB: COMMIT
            API-->>Pay: 200 (skipped)
        else Other event type (incl. payment_intent.payment_failed)
            API->>DB: COMMIT
            API-->>Pay: 200 (stored, ignored)
        else checkout.session.completed (paid) or checkout.session.expired
            API->>DB: SELECT order WHERE id = client_reference_id FOR UPDATE
            alt Order not found
                Note over API: Payload kept, alert "unknown order", change nothing
            else Order already final for this event (success on COMPLETED / NEEDS_FULFILLMENT, failure on anything but PENDING)
                Note over API: Ignore — a failure never undoes a payment
            else Failure event and order PENDING
                API->>DB: Order → EXPIRED, RESERVED keys → AVAILABLE
            else Success on PENDING / EXPIRED, amount or currency mismatch
                API->>DB: Order → NEEDS_FULFILLMENT, RESERVED keys → AVAILABLE (log alert)
            else Success and order PENDING
                API->>DB: Reserved keys → SOLD (sold_at), count must equal quantity
                API->>DB: Guarded update order → COMPLETED, save paid_* and provider_payment_id
            else Success and order EXPIRED (late payment)
                API->>DB: SELECT fresh AVAILABLE keys for every line FOR UPDATE SKIP LOCKED
                alt Every line filled (retry up to 3 times if short)
                    API->>DB: Keys → SOLD, order → COMPLETED
                else Still short
                    API->>DB: Allocate nothing, order → NEEDS_FULFILLMENT (NO_KEYS), alert
                end
            end
            API->>DB: COMMIT
            API-->>Pay: 200 OK
        end
    end
    Note over API,DB: Any error → ROLLBACK (dedup row too) → 500, provider retries
```

---

## 2. Buyer abandons — sweeper expires the order (US-4.5, edge case 5.3)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant Pay as Stripe Test
    participant Sweeper as Sweeper (at startup, then every 60 s)
    participant DB as PostgreSQL

    Note over Buyer,Pay: Buyer closes the tab without paying
    Note over DB: Order stays PENDING, keys RESERVED until expires_at (15 min)
    loop At startup, then every 60 seconds
        Sweeper->>DB: pg_try_advisory_lock (only one instance sweeps)
        Sweeper->>DB: SELECT candidates WHERE status = PENDING AND expires_at < now() LIMIT 100
        loop Each order on its own
            Sweeper->>Pay: Get checkout session (outside any transaction)
            alt Session paid (webhook lost or late)
                Sweeper->>DB: Run the success path (diagram 1)
            else Session open
                Sweeper->>Pay: Expire session — buyer can no longer pay
                Sweeper->>DB: Tx: guarded update PENDING → EXPIRED,<br/>RESERVED keys → AVAILABLE (product_id, id order)
                DB->>DB: Trigger adjusts products.available_count
            else Provider unreachable
                Note over Sweeper: Skip until next run. After expires_at + 32 min<br/>the session is dead anyway, so expire locally
            end
        end
        Sweeper->>DB: Delete expired sessions, webhook_events older than 90 days
    end
    Note over DB: Keys are buyable again. A payment racing the expiry still takes the late-payment path (diagram 1)
```

---

## 3. Return to the app (US-4.6, edge cases 5.4, 5.8)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant Pay as Stripe Test
    participant SPA as React SPA
    participant API as Go API
    participant DB as PostgreSQL

    Buyer->>Pay: Completes or cancels payment
    par Webhook (may arrive before or after the redirect)
        Pay->>API: POST /api/webhooks/payment
        API->>DB: Fulfil order (see diagram 1)
    and Browser redirect
        Pay-->>SPA: Redirect to /orders/:id/confirmation (?cancelled=1 on cancel)
    end
    loop Every 2 s, up to 60 s, while PENDING
        SPA->>API: GET /api/orders/:id
        API->>DB: SELECT order WHERE id AND user_id
        DB-->>API: status
        API-->>SPA: status
        alt COMPLETED
            SPA-->>Buyer: "Payment successful" + "View your keys"
        else PENDING and cancelled=1
            SPA-->>Buyer: "Payment cancelled. Your items are back in your cart."
        else PENDING
            SPA-->>Buyer: "Processing your payment…"
        else EXPIRED
            SPA-->>Buyer: "Payment was not completed. Your keys have been released."
        else NEEDS_FULFILLMENT
            SPA-->>Buyer: "Payment received — we're preparing your keys."
        end
    end
    Note over Buyer,SPA: A link to /orders is always visible — if the network drops, the order is still there
```
