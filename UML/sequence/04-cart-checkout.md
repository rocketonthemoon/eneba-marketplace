# Sequence Diagrams — Cart & Checkout

**Why this matters:** Checkout spans the browser, our API, Postgres and the payment provider. The order of messages here is what guarantees that a retry never reserves twice and a crash never leaves keys stuck.

**Sources:** [04-cart-checkout.md](../../specification/userstories/04-cart-checkout.md) · [edge-cases.md §4–5](../../specification/edge-cases.md) · [scope.md — Checkout flow](../../specification/scope.md) · [specs.md §5](../../specification/specs.md)

---

## 1. Add to cart and review (US-4.1, US-4.2)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant SPA as React SPA (client-side cart)
    participant API as Go API
    participant DB as PostgreSQL

    Buyer->>SPA: Click "Add to Cart"
    SPA->>SPA: Merge by product_id, cap at available_count
    opt Requested more than available
        SPA-->>Buyer: "Only X left"
    end
    SPA-->>Buyer: Header cart counter updated

    Buyer->>SPA: Open /cart
    SPA->>API: Fetch current product data (price, available_count)
    API->>DB: SELECT products WHERE id = ANY($1) AND is_active = true
    DB-->>API: Rows
    API-->>SPA: 200 products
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
    participant Pay as Payment Sandbox

    Buyer->>SPA: Tick withdrawal waiver, click "Pay Now"
    SPA->>SPA: Disable button, get Idempotency-Key from sessionStorage
    SPA->>API: POST /api/orders/checkout (Idempotency-Key) { items[] }
    alt Waiver missing
        API-->>SPA: 400
    else Waiver accepted
        API->>DB: BEGIN
        API->>DB: SELECT order WHERE user_id AND idempotency_key
        alt Order already exists (double click, network retry)
            DB-->>API: Existing order
            API->>DB: COMMIT
            API-->>SPA: Existing { orderId, checkoutUrl } (same as before)
        else New order
            API->>DB: SELECT current prices
            alt Price differs from what buyer saw
                API->>DB: ROLLBACK
                API-->>SPA: 409 PRICE_CHANGED { new prices }
            else Prices OK
                API->>DB: SELECT keys AVAILABLE ORDER BY product_id, id FOR UPDATE SKIP LOCKED
                alt Not enough keys
                    API->>DB: ROLLBACK
                    API-->>SPA: 409 OUT_OF_STOCK { failing items }
                else Keys locked
                    API->>DB: UPDATE keys RESERVED, reserved_until = now + 15 min
                    API->>DB: INSERT order PENDING (total_cents from DB, waiver_accepted_at) + order_items
                    API->>Pay: Create checkout session (EUR amount, 10 s timeout)
                    alt Timeout or 5xx
                        API->>DB: ROLLBACK (keys stay AVAILABLE)
                        API-->>SPA: 503 SERVICE_UNAVAILABLE
                    else Session created
                        Pay-->>API: checkoutUrl
                        API->>DB: COMMIT
                        API-->>SPA: 201 { orderId, checkoutUrl }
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

    par Both click Pay Now at the same time
        A->>API: POST /api/orders/checkout
    and
        B->>API: POST /api/orders/checkout
    end
    API->>DB: Tx A — SELECT ... FOR UPDATE SKIP LOCKED
    DB-->>API: Tx A locks the last key
    API->>DB: Tx B — SELECT ... FOR UPDATE SKIP LOCKED
    DB-->>API: Tx B sees 0 rows (locked row skipped)
    API->>DB: Tx B ROLLBACK
    API-->>B: 409 OUT_OF_STOCK
    API->>DB: Tx A reserve key, insert order, COMMIT
    API-->>A: 201 { orderId, checkoutUrl }
```
