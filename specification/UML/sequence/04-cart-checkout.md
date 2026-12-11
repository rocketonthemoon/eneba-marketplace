# Sequence Diagrams — Cart & Checkout

**Why this matters:** Checkout spans the browser, our API, Postgres and the payment provider. The order of messages here is what guarantees that a retry never reserves twice and a crash never leaves keys stuck.

**Sources:** [04-cart-checkout.md](../../userstories/04-cart-checkout.md) · [orders.md §1–3](../../orders.md) · [edge-cases.md §4–5](../../edge-cases.md) · [api-conventions.md](../../api-conventions.md)

---

## 1. Add to cart and review (US-4.1, US-4.2)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant SPA as React SPA (client-side cart)
    participant API as Go API
    participant DB as PostgreSQL

    Buyer->>SPA: Click "Add to Cart" (signed in)
    SPA->>SPA: Merge by product_id, cap at available_count and 10
    opt Requested more than allowed
        SPA-->>Buyer: "Only X left" / "Max 10"
    end
    SPA-->>Buyer: Header cart counter updated

    Buyer->>SPA: Open /cart
    SPA->>API: GET /api/products?ids=…
    API->>DB: Read active products by id
    DB-->>API: Rows
    API-->>SPA: Current prices + available_count (missing id = no longer available)
    SPA-->>Buyer: Lines with current prices + stock warnings
```

---

## 2. Checkout — happy path and retries (US-4.3)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant SPA as React SPA
    participant API as Go API
    participant DB as PostgreSQL
    participant Pay as Stripe Test

    Buyer->>SPA: Tick withdrawal waiver, click "Pay Now"
    SPA->>SPA: Disable button, get or create Idempotency-Key (sessionStorage)
    SPA->>API: POST /api/orders/checkout (Idempotency-Key) { items[productId, quantity, unitPriceCents] }
    alt Waiver missing
        API-->>SPA: 400 WAIVER_REQUIRED
    else Waiver accepted
        API->>DB: SELECT order WHERE user_id AND idempotency_key
        alt Key already used
            DB-->>API: Existing order
            API-->>SPA: Replay (orders.md §3): 200 same checkoutUrl / 409 ORDER_ALREADY_FINALIZED / 422 IDEMPOTENCY_KEY_REUSED
        else New key
            API->>DB: Tx 1 BEGIN, SELECT current prices
            alt Price differs from unitPriceCents
                API->>DB: ROLLBACK
                API-->>SPA: 409 PRICE_CHANGED { new prices }
            else Prices OK
                API->>DB: SELECT keys AVAILABLE ORDER BY product_id, id FOR UPDATE SKIP LOCKED
                alt Not enough keys (after one retry)
                    API->>DB: ROLLBACK
                    API-->>SPA: 409 OUT_OF_STOCK { failing items }
                else Keys locked
                    API->>DB: Keys RESERVED (+15 min, order_item_id), INSERT order PENDING + order_items
                    API->>DB: COMMIT
                    API->>Pay: Create checkout session (EUR amount, 10 s timeout, idempotency key = order id)
                    alt Timeout or 5xx
                        API->>DB: Tx 2: order EXPIRED, keys AVAILABLE
                        API-->>SPA: 503 SERVICE_UNAVAILABLE
                    else Session created
                        Pay-->>API: session id + checkoutUrl
                        API->>DB: Tx 2: save provider_checkout_id, checkout_url
                        API-->>SPA: 201 { orderId, checkoutUrl }
                        SPA->>SPA: Drop the stored Idempotency-Key
                        SPA-->>Buyer: Redirect to provider page
                    end
                end
            end
        end
    end
```

---

## 3. Two buyers race for the last key (edge case 5.1)

```mermaid
sequenceDiagram
    autonumber
    participant A as Buyer A
    participant B as Buyer B
    participant API as Go API
    participant DB as PostgreSQL
    participant Pay as Stripe Test

    par Both click Pay Now at the same time
        A->>API: POST /api/orders/checkout
    and
        B->>API: POST /api/orders/checkout
    end
    API->>DB: Tx A — SELECT ... FOR UPDATE SKIP LOCKED
    DB-->>API: Tx A locks the last key
    API->>DB: Tx B — SELECT ... FOR UPDATE SKIP LOCKED
    DB-->>API: Tx B sees 0 rows (locked row skipped)
    API->>DB: Tx A reserve key, insert order, COMMIT
    API->>DB: Tx B retries the lock once — still 0 rows
    API->>DB: Tx B ROLLBACK
    API-->>B: 409 OUT_OF_STOCK
    API->>Pay: Create checkout session for A's order
    Pay-->>API: checkoutUrl
    API->>DB: Tx 2 — save checkout URL
    API-->>A: 201 { orderId, checkoutUrl }
```
