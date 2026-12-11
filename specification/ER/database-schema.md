# Database Schema & ER Diagram

This document is the single source of truth for the database design. All tables live in `db/migrations/001_init.sql`. Money is always **integer cents** (`int64`).

---

## Why this schema?

A digital key marketplace needs to solve three hard problems at the database level:

1. **Two buyers can't get the same key.** Row-level locking (`FOR UPDATE SKIP LOCKED`) makes key reservation atomic.
2. **No one gets charged twice.** A unique constraint on `(user_id, idempotency_key)` ensures checkout retries are safe.
3. **Webhooks can replay safely.** The `webhook_events` table deduplicates payment notifications.

Everything else — users, products, wishlists, ledgers — is standard relational modeling.

---

## Full ER Diagram

```mermaid
erDiagram
    users ||--o{ oauth_accounts : "signs in via"
    users ||--o{ sessions : "has active"
    users ||--o{ orders : "places"
    users ||--o{ wishlists : "saves to"
    users ||--o{ credit_ledger : "earns/spends"
    users ||--o| merchants : "may become"

    merchants ||--o{ offers : "lists"
    merchants ||--o{ merchant_ledger : "tracks earnings"

    products ||--o{ offers : "has pricing from"
    products ||--o{ digital_keys : "contains"
    products ||--o{ wishlists : "saved in"

    offers ||--o{ digital_keys : "supplies"

    orders ||--o{ order_items : "contains"
    order_items }o--|| products : "references"
    order_items }o--|| offers : "priced by"

    digital_keys }o--o| orders : "reserved for"

    webhook_events ||..|| orders : "fulfills"

    users {
        uuid id PK
        text email UK
        text username
        text full_name
        text avatar_key
        text role "USER | MERCHANT | ADMIN"
        int session_version
        text country "Lithuania"
        text currency "EUR"
        text language "English | Lithuanian"
        bool two_factor_enabled
        bool is_banned
        timestamp created_at
    }

    oauth_accounts {
        text provider PK
        text provider_user_id PK
        uuid user_id FK
    }

    sessions {
        text id PK "hashed token"
        uuid user_id FK
        int session_version
        timestamp expires_at
        timestamp created_at
    }

    merchants {
        uuid id PK
        uuid user_id FK_UK
        text store_name
        text company_code
        text vat_code
        text payout_iban
        text kyc_status "PENDING | APPROVED | SUSPENDED"
        int commission_bps
        uuid reviewed_by FK
        timestamp created_at
    }

    products {
        uuid id PK
        text slug UK
        text title
        text product_type "game | dlc | giftcard | egift"
        text platform
        text region "Lithuania | GLOBAL"
        text cover_key
        text description
        jsonb activation_steps
        bool is_active
        uuid created_by FK
        timestamp created_at
    }

    offers {
        uuid id PK
        uuid product_id FK
        uuid merchant_id FK
        int price_cents
        int original_price_cents
        int cashback_bps
        bool is_active
        timestamp updated_at
    }

    digital_keys {
        uuid id PK
        uuid offer_id FK
        uuid product_id FK
        uuid merchant_id FK
        bytea encrypted_code
        text key_hash UK "per product"
        text status "AVAILABLE | RESERVED | SOLD | REVOKED"
        uuid reserved_order_id FK
        timestamp reserved_until
        timestamp sold_at
        timestamp revealed_at
    }

    orders {
        uuid id PK
        text order_number UK
        uuid user_id FK
        text idempotency_key "UNIQUE with user_id"
        text currency "EUR"
        int total_cents
        int credit_used_cents
        text provider_checkout_id
        text provider_transaction_id
        text status "PENDING | COMPLETED | NEEDS_FULFILLMENT | REFUNDED | EXPIRED"
        timestamp waiver_accepted_at
        timestamp created_at
    }

    order_items {
        uuid id PK
        uuid order_id FK
        uuid offer_id FK
        uuid product_id FK
        uuid merchant_id FK
        int quantity
        int unit_price_cents
        int platform_fee_cents
        int merchant_net_cents
    }

    wishlists {
        uuid user_id PK_FK
        uuid product_id PK_FK
    }

    credit_ledger {
        uuid id PK
        uuid user_id FK
        text entry_type
        int amount_cents "signed"
        uuid reference_id
        timestamp created_at
    }

    merchant_ledger {
        uuid id PK
        uuid merchant_id FK
        text entry_type "SALE_PENDING | ESCROW_CLEAR | PAYOUT | CLAWBACK"
        int amount_cents "signed"
        uuid reference_id
        timestamp clears_at
        timestamp created_at
    }

    webhook_events {
        text event_id PK
        text provider
        text event_type
        timestamp received_at
    }

    audit_logs {
        uuid id PK
        uuid actor_user_id FK
        text actor_role
        text action
        text target_type
        uuid target_id
        jsonb metadata
        timestamp created_at
    }
```

---

## Table Groups

### Core (identity & access)

| Table | Rows grow with | Purpose |
|:------|:---------------|:--------|
| `users` | Sign-ups | Every person on the platform |
| `oauth_accounts` | Sign-ups | Maps Google accounts to users (composite PK) |
| `sessions` | Logins | Postgres-backed sessions — no in-memory state |
| `merchants` | Seller applications | KYC status, payout info, commission rate |

### Catalog & inventory

| Table | Rows grow with | Purpose |
|:------|:---------------|:--------|
| `products` | Admin catalog additions | Canonical items (games, DLCs, gift cards) |
| `offers` | Merchant listings | A merchant's price on a product (unique per merchant+product) |
| `digital_keys` | Key uploads | Encrypted keys with lifecycle: AVAILABLE → RESERVED → SOLD |
| `wishlists` | Buyer saves | Simple join table |

### Orders & money

| Table | Rows grow with | Purpose |
|:------|:---------------|:--------|
| `orders` | Purchases | Idempotent checkout records |
| `order_items` | Purchases | Line items with fee breakdown |
| `credit_ledger` | Cashback / gift cards | Buyer store credit (append-only, signed amounts) |
| `merchant_ledger` | Sales / payouts | Seller earnings with 14-day escrow (append-only) |
| `webhook_events` | Payment callbacks | Deduplicates provider webhooks |
| `audit_logs` | Admin actions | Immutable record of every admin operation |

---

## Key Constraints

| Constraint | Column(s) | Why it exists |
|:-----------|:----------|:-------------|
| `UNIQUE (user_id, idempotency_key)` | `orders` | Prevents double-charging on checkout retries |
| `UNIQUE (product_id, merchant_id)` | `offers` | One price per merchant per product |
| `UNIQUE key_hash per product` | `digital_keys` | Blocks duplicate key uploads across all sellers |
| `UNIQUE email` | `users` | One account per email |
| `UNIQUE slug` | `products` | Clean URLs for catalog items |
| `PK (provider, provider_user_id)` | `oauth_accounts` | One link per OAuth provider per external account |
| `PK (user_id, product_id)` | `wishlists` | No duplicate wishlist entries |

---

## Key Lifecycle

A digital key moves through four states:

```mermaid
stateDiagram-v2
    [*] --> AVAILABLE : Key uploaded & encrypted
    AVAILABLE --> RESERVED : Buyer starts checkout (locked 15 min)
    RESERVED --> SOLD : Payment confirmed via webhook
    RESERVED --> AVAILABLE : Reservation expired (60s sweeper)
    AVAILABLE --> REVOKED : Merchant withdraws or Admin flags fraud
    SOLD --> [*] : Buyer reveals key
```

---

## MVP Subset (9 tables)

For the internship MVP (buyer flow only — see [scope.md](../scope.md)), only these tables are needed:

`users`, `oauth_accounts`, `sessions`, `products`, `digital_keys`, `orders`, `order_items`, `wishlists`, `webhook_events`

The remaining tables (`merchants`, `offers`, `credit_ledger`, `merchant_ledger`, `audit_logs`) are added when the merchant and admin flows are built.
