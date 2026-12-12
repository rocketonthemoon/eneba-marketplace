# Sequence Diagrams — Wishlist

**Why this matters:** Shows the optimistic UI update happening *before* the server answers, and the idempotent insert that makes retries safe.

**Sources:** [03-wishlist.md](../../userstories/03-wishlist.md) · [edge-cases.md §3](../../edge-cases.md)

---

## 1. Add and remove (US-3.1, US-3.2)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant SPA as React SPA
    participant API as Go API
    participant DB as PostgreSQL

    Buyer->>SPA: Click empty heart
    alt Not signed in
        SPA-->>Buyer: "Sign in to save your wishlist"
    else Signed in
        SPA-->>Buyer: Fill heart (optimistic)
        SPA->>API: POST /api/wishlist { productId }
        API->>DB: Catalog checks the product is active
        alt Unknown or inactive
            API-->>SPA: 404 PRODUCT_NOT_FOUND (SPA unfills the heart)
        else Active
            API->>DB: Per-user lock, count, INSERT INTO wishlists ON CONFLICT DO NOTHING
            alt 100 already saved
                API-->>SPA: 400 VALIDATION_FAILED (details.limit = 100)
            else Saved now or before
                API-->>SPA: 200 (new or duplicate)
            end
        end
    end

    Buyer->>SPA: Click filled heart
    SPA-->>Buyer: Unfill heart (optimistic)
    SPA->>API: DELETE /api/wishlist/:product_id
    API->>DB: DELETE FROM wishlists WHERE user_id AND product_id
    API-->>SPA: 204 (also when it was not there)
```

---

## 2. View wishlist (US-3.3)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant SPA as React SPA
    participant API as Go API
    participant DB as PostgreSQL

    Buyer->>SPA: Open /wishlist
    SPA->>API: GET /api/wishlist
    API->>DB: SELECT product_id, created_at FROM wishlists WHERE user_id = $1 (newest first)
    API->>DB: Catalog reads those products WHERE is_active = true
    DB-->>API: Active products with price + available_count
    API-->>SPA: 200 items[]
    alt Empty
        SPA-->>Buyer: "Your wishlist is empty" + store link
    else Has items
        SPA-->>Buyer: Cards (Out of stock shown, not hidden)
    end
```
