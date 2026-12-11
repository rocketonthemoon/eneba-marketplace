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
    alt Invalid HMAC
        API->>API: Log attempt
        API-->>Pay: 403
    else Valid HMAC
        API->>DB: BEGIN
        API->>DB: INSERT INTO webhook_events (provider, event_id) ON CONFLICT DO NOTHING
        alt Duplicate delivery
            API->>DB: COMMIT
            API-->>Pay: 200 (skipped)
        else Other event type
            API->>DB: COMMIT
            API-->>Pay: 200 (stored, ignored)
        else Success or failure event
            API->>DB: SELECT order ... FOR UPDATE
            alt Order not found
                Note over API: Log "unknown order", change nothing
            else Order already final for this event (success on COMPLETED / NEEDS_FULFILLMENT, failure on anything but PENDING)
                Note over API: Ignore — a failure never undoes a payment
            else Failure event and order PENDING
                API->>DB: Order → EXPIRED, RESERVED keys → AVAILABLE
            else Success on PENDING / EXPIRED, amount or currency mismatch
                API->>DB: Order → NEEDS_FULFILLMENT, RESERVED keys → AVAILABLE (log alert)
            else Success and order PENDING
                API->>DB: Reserved keys → SOLD (sold_at), order → COMPLETED
            else Success and order EXPIRED (late payment)
                API->>DB: SELECT fresh AVAILABLE keys for every line FOR UPDATE SKIP LOCKED
                alt Every line filled
                    API->>DB: Keys → SOLD, order → COMPLETED
                else Any line short
                    API->>DB: Allocate nothing, order → NEEDS_FULFILLMENT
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
    participant Sweeper as Sweeper (every 60 s)
    participant DB as PostgreSQL

    Note over Buyer,Pay: Buyer closes the tab without paying
    Note over DB: Order stays PENDING, keys RESERVED until expires_at (15 min)
    loop Every 60 seconds
        Sweeper->>DB: SELECT orders WHERE status = PENDING AND expires_at < now() LIMIT 100 FOR UPDATE SKIP LOCKED
        loop Each order, one transaction
            Sweeper->>DB: Order → EXPIRED, RESERVED keys → AVAILABLE
            DB->>DB: Trigger adjusts products.available_count
        end
    end
    Note over DB: Keys are buyable again. A late success webhook can still complete the order (diagram 1)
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
