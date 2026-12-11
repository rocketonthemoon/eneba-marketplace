# Sequence Diagrams — Orders & Key Reveal

**Why this matters:** Shows where ownership and status are checked relative to decryption — both checks happen **before** the key is ever decrypted.

**Sources:** [05-key-reveal.md](../../specification/userstories/05-key-reveal.md) · [edge-cases.md §6](../../specification/edge-cases.md)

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

    Buyer->>SPA: Click "Reveal Key"
    SPA->>API: POST /api/orders/:id/keys/reveal { order_item_id }
    API->>DB: SELECT order WHERE id = $1
    alt Not found or order.user_id differs (IDOR)
        API-->>SPA: 404
    else Not COMPLETED
        API-->>SPA: 400 ORDER_NOT_COMPLETED
    else Owner + COMPLETED
        API->>DB: SELECT digital_key for the order item (link not in schema, README gap 7)
        DB-->>API: encrypted_code, revealed_at
        alt First reveal (revealed_at is null)
            API->>API: AES-256-GCM decrypt with KEY_ENCRYPTION_SECRET
            API->>DB: UPDATE digital_keys SET revealed_at = NOW()
        else Re-reveal
            API->>API: Return the same value, no re-computation (edge 6.2)
        end
        API-->>SPA: 200 { code, activation_steps }
        SPA-->>Buyer: Key in monospace + activation steps
        Buyer->>SPA: Click "Copy"
        SPA->>SPA: Write raw key to clipboard
        SPA-->>Buyer: "Copied!" for 2 s
    end
```
