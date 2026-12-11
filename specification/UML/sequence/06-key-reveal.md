# Sequence Diagrams — Orders & Key Reveal

**Why this matters:** Shows where ownership and status are checked relative to decryption — both checks happen **before** the key is ever decrypted.

**Sources:** [05-key-reveal.md](../../userstories/05-key-reveal.md) · [orders.md §7](../../orders.md) · [edge-cases.md §6](../../edge-cases.md)

---

## 1. View orders (US-5.1)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant SPA as React SPA
    participant API as Go API
    participant DB as PostgreSQL

    Buyer->>SPA: Open /orders
    SPA->>API: GET /api/orders
    API->>DB: SELECT orders + order_items WHERE user_id = $auth_user_id ORDER BY created_at DESC
    DB-->>API: Rows
    API-->>SPA: 200 orders[]
    SPA-->>Buyer: List with colored status badges
```

---

## 2. Reveal and copy a key (US-5.2, US-5.3)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant SPA as React SPA
    participant API as Go API
    participant DB as PostgreSQL

    Buyer->>SPA: Click "Reveal Key" on an order line
    SPA->>API: POST /api/orders/:id/keys/reveal { orderItemId }
    API->>DB: SELECT order WHERE id = $1 AND user_id = $auth_user_id
    alt Not found, or someone else's order (IDOR)
        API-->>SPA: 404 ORDER_NOT_FOUND
    else orderItemId is not in this order
        API-->>SPA: 404 ORDER_NOT_FOUND
    else Not COMPLETED (PENDING / EXPIRED / NEEDS_FULFILLMENT)
        API-->>SPA: 400 ORDER_NOT_COMPLETED
    else Owner + COMPLETED
        API->>DB: SELECT encrypted_code FROM digital_keys WHERE order_item_id = $2
        DB-->>API: Ciphertexts
        API->>API: AES-256-GCM decrypt each key (every reveal, nothing cached)
        API->>DB: UPDATE digital_keys SET revealed_at = now() WHERE order_item_id = $2 AND revealed_at IS NULL
        API-->>SPA: 200 { orderItemId, codes[], activationSteps }
        SPA-->>Buyer: Codes in monospace + activation steps
        Buyer->>SPA: Click "Copy"
        SPA->>SPA: Write raw key to clipboard
        SPA-->>Buyer: "Copied!" for 2 s
    end
```
