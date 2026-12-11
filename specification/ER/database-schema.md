# Database Schema & ER Diagram

The single source of truth for the database design. The MVP builds **9 tables** (section 1). Tables for merchants and admins are designed but deferred (section 7).

**Related docs:** [orders.md](../orders.md) (order and key states) · [search.md](../search.md) (search columns and indexes) · [operations.md §2](../operations.md) (migration rules)

---

## Why this schema?

A digital key marketplace has to solve three hard problems in the database itself:

1. **Two buyers can't get the same key.** Row locks (`FOR UPDATE SKIP LOCKED`) make key reservation atomic.
2. **No one gets charged twice.** `UNIQUE (user_id, idempotency_key)` makes checkout retries safe.
3. **Webhooks can replay safely.** `webhook_events` deduplicates payment notifications.

Everything else — users, products, wishlists — is standard relational modeling.

### Type rules

| Kind of value | Postgres type | Why |
|:--|:--|:--|
| Money | `bigint` cents (`int64` in Go) | Never floats; `int` would overflow at €21 million |
| Timestamps | `timestamptz` | Stored in UTC; no time-zone bugs |
| IDs | `uuid` (`gen_random_uuid()`) | Safe to expose in URLs, not guessable |
| Status values | `text` + `CHECK (status IN (…))` | Readable in SQL; easy to extend with a migration |

---

## 1. MVP ER diagram (9 tables)

Migration files: `001_init.sql` creates these tables; `002_search.sql` adds the search columns and indexes ([search.md](../search.md)).

```mermaid
erDiagram
    users ||--o{ oauth_accounts : "signs in via"
    users ||--o{ sessions : "has"
    users ||--o{ orders : "places"
    users ||--o{ wishlists : "saves"
    products ||--o{ digital_keys : "contains"
    products ||--o{ wishlists : "saved in"
    products ||--o{ order_items : "sold as"
    orders ||--|{ order_items : "contains"
    order_items ||--o{ digital_keys : "fulfilled by"
    orders ||--o{ webhook_events : "updated by"

    users {
        uuid id PK
        text email "UNIQUE lower(email)"
        text username "nullable, UNIQUE lower(username)"
        text full_name
        text avatar_url "Google profile picture"
        text role "USER (MERCHANT, ADMIN later)"
        text language "en | lt"
        int session_version
        timestamptz banned_at "nullable, set by hand in MVP"
        timestamptz created_at
    }

    oauth_accounts {
        text provider PK "google"
        text provider_user_id PK "Google sub"
        uuid user_id FK
        timestamptz created_at
    }

    sessions {
        text id PK "SHA-256 of the cookie value"
        uuid user_id FK
        int session_version
        timestamptz expires_at "30 days, sliding"
        timestamptz created_at
    }

    products {
        uuid id PK
        text slug UK
        text title
        text product_type "game | dlc | giftcard | egift"
        text platform
        text region "LITHUANIA | GLOBAL"
        text publisher
        text developer
        date release_date
        text description
        text cover_key "R2 object key"
        bigint price_cents
        bigint original_price_cents "nullable, shows a discount"
        jsonb activation_steps
        int available_count "kept by trigger"
        int sold_count "popularity sort"
        bool is_active
        timestamptz created_at
    }

    digital_keys {
        uuid id PK
        uuid product_id FK
        bytea encrypted_code "nonce + AES-256-GCM ciphertext"
        bytea key_hash UK "HMAC-SHA256, global"
        text status "AVAILABLE | RESERVED | SOLD | REVOKED"
        uuid order_item_id FK "nullable"
        timestamptz reserved_until
        timestamptz sold_at
        timestamptz revealed_at
        timestamptz created_at
    }

    orders {
        uuid id PK
        text order_number UK "EM-YYMMDD-XXXXXX"
        uuid user_id FK
        text idempotency_key "UNIQUE with user_id"
        text request_hash "SHA-256 of the request body"
        text currency "EUR"
        bigint total_cents
        text status "PENDING | COMPLETED | EXPIRED | NEEDS_FULFILLMENT"
        text provider "stripe | mock"
        text provider_checkout_id
        text checkout_url
        text provider_payment_id
        timestamptz expires_at "created_at + 15 min"
        timestamptz waiver_accepted_at
        timestamptz created_at
        timestamptz updated_at
    }

    order_items {
        uuid id PK
        uuid order_id FK
        uuid product_id FK
        int quantity "1 to 10"
        bigint unit_price_cents
    }

    wishlists {
        uuid user_id PK
        uuid product_id PK
        timestamptz created_at
    }

    webhook_events {
        text provider PK
        text event_id PK
        text event_type
        uuid order_id FK "nullable"
        timestamptz received_at
    }
```

### Column notes

- **`users.username`** starts `NULL` and is set by the buyer in Settings. Country and currency are fixed platform-wide (Lithuania, EUR), so they are not stored per user.
- **`users.banned_at`**: no ban endpoint exists in the MVP; it is set with SQL. A banned user can't sign in, and their sessions are deleted.
- **`products.sold_count`** goes up by the line quantity when an order becomes `COMPLETED`. It drives `sort=popular`.
- **`digital_keys.encrypted_code`** stores the 12-byte GCM nonce followed by the ciphertext, so each key has its own nonce.
- **`digital_keys.key_hash`** is unique across the whole table, so the same key can't be uploaded twice for any product.
- **`orders.order_number`** is generated by the API: date + 6 random base32 characters (for example `EM-261211-K7Q2XM`). It is shown to buyers; `id` stays internal.

---

## 2. Constraints

| Constraint | Table | Why it exists |
|:--|:--|:--|
| `UNIQUE (user_id, idempotency_key)` | `orders` | Prevents double-charging on checkout retries |
| `UNIQUE (lower(email))` | `users` | One account per email, case-insensitive |
| `UNIQUE (lower(username)) WHERE username IS NOT NULL` | `users` | Usernames are unique, case-insensitive; the constraint, not a pre-check, decides ([US-6.2](../userstories/06-account.md)) |
| `UNIQUE (slug)` | `products` | Clean URLs |
| `UNIQUE (key_hash)` | `digital_keys` | Blocks duplicate key uploads |
| `UNIQUE (order_id, product_id)` | `order_items` | One line per product per order |
| `PK (provider, provider_user_id)` | `oauth_accounts` | One link per external account |
| `PK (user_id, product_id)` | `wishlists` | No duplicate wishlist entries |
| `PK (provider, event_id)` | `webhook_events` | Event ids from different providers can't collide |
| `CHECK (quantity BETWEEN 1 AND 10)` | `order_items` | Matches the cart limit ([US-4.1](../userstories/04-cart-checkout.md)) |
| `CHECK (price_cents >= 0)`, `CHECK (total_cents >= 0)` | `products`, `orders` | No negative money |

---

## 3. What happens on delete

Buyers and products are never hard-deleted in the MVP: products are hidden with `is_active = false`. The rules below protect money records if a delete ever happens.

| Foreign key | On delete | Why |
|:--|:--|:--|
| `oauth_accounts.user_id`, `sessions.user_id`, `wishlists.user_id` | `CASCADE` | Belong entirely to the user |
| `wishlists.product_id` | `CASCADE` | A wishlist entry for a deleted product is meaningless |
| `orders.user_id` | `RESTRICT` | Purchase records must survive |
| `order_items.order_id` | `CASCADE` | Lines belong to their order |
| `order_items.product_id`, `digital_keys.product_id` | `RESTRICT` | Can't delete a product that has keys or sales |
| `digital_keys.order_item_id` | `RESTRICT` | A sold key must keep its owner |
| `webhook_events.order_id` | `SET NULL` | Keep the dedup record even if an order is removed |

---

## 4. Indexes

Each index exists for a query in the specs. Search indexes are listed in [search.md](../search.md).

| Index | Used by |
|:--|:--|
| `digital_keys (product_id, id) WHERE status = 'AVAILABLE'` | Checkout key locking, in lock order ([orders.md §1](../orders.md)) |
| `digital_keys (order_item_id)` | Reveal; releasing keys of an expired order |
| `orders (status, expires_at) WHERE status = 'PENDING'` | Expiry sweeper ([orders.md §4](../orders.md)) |
| `orders (user_id, created_at DESC)` | Order history, newest first (US-5.1) |
| `orders (provider, provider_checkout_id)` | Matching a webhook to its order |
| `sessions (user_id)` | Logging a user out everywhere |
| `sessions (expires_at)` | Hourly cleanup of expired sessions by the background sweeper ([api-conventions.md §3](../api-conventions.md)) |
| `wishlists (user_id, created_at DESC)` | Wishlist page (US-3.3) |

---

## 5. Key lifecycle

`revealed_at` is a timestamp, not a state: a revealed key stays `SOLD`.

```mermaid
stateDiagram-v2
    [*] --> AVAILABLE : Key seeded and encrypted
    AVAILABLE --> RESERVED : Checkout Tx 1 (reserved_until = +15 min)
    RESERVED --> SOLD : Success webhook
    RESERVED --> AVAILABLE : Order expired (sweeper, failure webhook, provider error)
    AVAILABLE --> SOLD : Late payment re-allocation
    AVAILABLE --> REVOKED : Fraud flag (deferred, admin)
    SOLD --> [*]
    REVOKED --> [*]
```

`order_item_id` is set when a key becomes `RESERVED` (or `SOLD` on late payment) and cleared when it returns to `AVAILABLE`.

Order states and transitions: [orders.md §4](../orders.md).

---

## 6. Which feature owns which table

Each Go feature package ([project-structure.md](../project-structure.md)) writes only to its own tables. Other features read through that package's service, never with their own SQL.

| Package | Owns |
|:--|:--|
| `auth` | `users` (sign-in fields), `oauth_accounts`, `sessions` |
| `account` | `users` (profile fields, language) — through `auth`'s store |
| `catalog` | `products` |
| `wishlist` | `wishlists` (checks a product is active through `catalog`) |
| `orders` | `orders`, `order_items`, `digital_keys` (reserve, sell, release, reveal) |
| `payment` | `webhook_events`; calls `orders` to apply a payment result |
| `keyvault` | No tables — encrypts, decrypts and hashes |

---

## 7. Deferred tables (full marketplace)

Added when the merchant and admin features are built ([scope.md](../scope.md)).

| Table | Purpose | What changes when it arrives |
|:--|:--|:--|
| `merchants` | Seller profile, KYC status, payout IBAN, commission | `users.role` gains `MERCHANT` |
| `offers` | A merchant's price for a product, `UNIQUE (product_id, merchant_id)` | Price moves from `products` to `offers`; `digital_keys` and `order_items` gain `offer_id` and `merchant_id` |
| `credit_ledger` | Buyer store credit, append-only signed amounts | `orders` gains `credit_used_cents` |
| `merchant_ledger` | Seller earnings with 14-day escrow (`SALE_PENDING`, `ESCROW_CLEAR`, `PAYOUT`, `CLAWBACK`) | `order_items` gains `platform_fee_cents`, `merchant_net_cents` |
| `audit_logs` | Immutable record of admin actions | Every admin write also inserts here |

The deferred `REFUNDED` order status and `users.two_factor_enabled` arrive with the admin console and MFA.

**Upgrade path for the stock counter:** `products.available_count` is updated by a trigger inside the checkout transaction, so concurrent checkouts of one product briefly queue on that row. If that becomes a bottleneck, move the counter to its own `product_stock` table ([search.md](../search.md)).
