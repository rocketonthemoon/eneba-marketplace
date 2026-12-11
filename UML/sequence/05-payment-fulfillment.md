# Sequence Diagrams — Payment, Fulfillment & Reservation Expiry

**Why this matters:** Shows the asynchronous half of a purchase — what happens after the buyer leaves our site — and how the webhook, the sweeper and the confirmation page interact.

**Sources:** [04-cart-checkout.md](../../specification/userstories/04-cart-checkout.md) (US-4.4 – US-4.6) · [edge-cases.md §5](../../specification/edge-cases.md) · [event-sourcing.md §4](../../specification/event-sourcing.md)

---

## 1. Payment webhook (US-4.4, US-4.5)

```mermaid
sequenceDiagram
    autonumber
    participant Pay as Payment Sandbox
    participant API as Go API
    participant DB as PostgreSQL

    Pay->>API: POST /api/webhooks/payment (HMAC-signed)
    alt Invalid HMAC
        API->>API: Log attempt
        API-->>Pay: 403
    else Valid HMAC
        API->>DB: BEGIN
        API->>DB: INSERT INTO webhook_events (event_id) ON CONFLICT DO NOTHING
        alt Duplicate delivery
            API->>DB: ROLLBACK
            API-->>Pay: 200 (skipped)
        else First delivery
            alt Payment failed or cancelled
                API->>DB: UPDATE order SET status = EXPIRED
                API->>DB: UPDATE keys RESERVED → AVAILABLE
            else Payment succeeded, keys still reserved
                API->>DB: UPDATE keys RESERVED → SOLD (sold_at)
                API->>DB: UPDATE order SET status = COMPLETED
            else Payment succeeded, reservation already expired
                API->>DB: SELECT replacement keys AVAILABLE FOR UPDATE SKIP LOCKED
                alt Enough replacements
                    API->>DB: UPDATE keys → SOLD, order → COMPLETED
                else None left
                    API->>DB: UPDATE order SET status = NEEDS_FULFILLMENT
                end
            end
            API->>DB: COMMIT
            API-->>Pay: 200 OK
        end
    end
```

---

## 2. Buyer abandons — sweeper releases keys (US-4.5, edge case 5.3)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant Pay as Payment Sandbox
    participant Sweeper as Sweeper (every 60 s)
    participant DB as PostgreSQL

    Buyer->>Pay: Closes the tab without paying
    Note over DB: Keys stay RESERVED until reserved_until (15 min)
    loop Every 60 seconds
        Sweeper->>DB: UPDATE digital_keys SET status = AVAILABLE WHERE status = RESERVED AND reserved_until < NOW()
        DB->>DB: Trigger refreshes products.available_count
    end
    Note over DB: Keys are buyable again. How the order itself becomes EXPIRED is not specified (README gap 3)
```

---

## 3. Return to the app (US-4.6, edge cases 5.4, 5.8)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant Pay as Payment Sandbox
    participant SPA as React SPA
    participant API as Go API
    participant DB as PostgreSQL

    Buyer->>Pay: Completes payment
    par Webhook (may arrive before or after the redirect)
        Pay->>API: POST /api/webhooks/payment
        API->>DB: Fulfill order (see diagram 1)
    and Browser redirect
        Pay-->>SPA: Redirect to /orders/:id/confirmation
    end
    loop Until status is not PENDING
        SPA->>API: Check order status
        API->>DB: SELECT order WHERE id AND user_id
        DB-->>API: status
        API-->>SPA: status
        alt COMPLETED
            SPA-->>Buyer: Success + "View Your Keys"
        else PENDING
            SPA-->>Buyer: "Processing your payment…" (auto-refresh)
        else EXPIRED
            SPA-->>Buyer: "Payment was not completed. Your keys have been released."
        end
    end
    Note over Buyer,SPA: A link to /orders is always visible — if the network drops, the order is still there
```
