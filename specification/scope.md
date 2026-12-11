# MVP Scope — Complete Buying Flow

## Why narrow the scope?

This is an internship project with a fixed timeline. Building the full marketplace (sellers, admin console, payouts, disputes) in one pass would spread effort too thin and leave nothing shippable. Instead, we deliver **one complete user journey end-to-end**: sign in → browse → buy → reveal key. Everything else is deferred, not deleted.

---

## Stack (locked for MVP)

| Layer | Choice | Notes |
|:------|:-------|:------|
| Frontend | React + TypeScript SPA | Render Free Static Site |
| Backend | Go (`net/http` / `chi`, `pgx/v5`, `goth`) | Render Free Web Service |
| Database | PostgreSQL | Render Free Tier (+ automated backups) |
| Storage | Cloudflare R2 Free | Product covers, avatars |
| Cache | None | Direct indexed Postgres queries are enough for MVP traffic |
| Payments | Sandbox adapter (Stripe Test or Paysera Sandbox) | Real redirect + webhook flow, no production underwriting needed |
| Locale | Region: `Lithuania`, Currency: `EUR` (int64 cents), Languages: `English` / `Lithuanian` |

---

## What's in vs. what's out

| Area | In scope (build completely) | Out of scope (deferred) |
|:-----|:---------------------------|:-----------------------|
| **Auth** | Google OAuth via `goth`, Postgres sessions, guarded routes | MFA/TOTP, multi-provider linking, login history |
| **Catalog** | Browse/search/filter games, DLCs, gift cards, e-gifts; live stock count; R2 cover images | Merchant-submitted offers, competing multi-seller pricing |
| **Wishlist** | Persistent wishlist synced to Postgres | Price-drop alerts, notification emails |
| **Cart & Checkout** | Cart → atomic checkout with idempotency key, EU withdrawal waiver, key reservation (15 min TTL) | Store credit / wallet top-ups, cashback, Enebium points |
| **Key Vault** | AES-256-GCM encrypted keys, authenticated reveal with `revealed_at` stamp | Dispute flow, support tickets |
| **Buyer Account** | Profile edit (name, username), language preference | Wallet, payout history, security settings |
| **Merchant Portal** | — | Onboarding, KYC, offer management, key uploads, ledger, payouts |
| **Admin Console** | — | KYC approvals, dispute resolution, batch revocation |
| **CI/CD** | GitHub Actions: build + race tests, `AGENTS.md` | Nightly DB backup to R2 (nice-to-have stretch goal) |

---

## Checkout flow

This is the core transaction the MVP must get right.

```mermaid
sequenceDiagram
    participant Browser
    participant API as Go API
    participant DB as PostgreSQL
    participant Pay as Payment Sandbox

    Browser->>API: POST /api/orders/checkout (Idempotency-Key)
    API->>DB: BEGIN — check for existing order by (user_id, idempotency_key)
    alt Already exists
        DB-->>API: Return existing checkout URL
    else New order
        API->>DB: SELECT keys FOR UPDATE SKIP LOCKED (status = AVAILABLE)
        alt Not enough keys
            DB-->>API: ROLLBACK → 409 OUT_OF_STOCK
        else Keys locked
            API->>DB: Mark keys RESERVED (expires +15 min), insert order PENDING
            API->>Pay: Create checkout session
            Pay-->>API: checkout URL
            API-->>Browser: 201 { orderId, checkoutUrl }
        end
    end

    Note over Pay,API: Later, async webhook
    Pay->>API: payment.succeeded (HMAC-signed)
    API->>DB: Deduplicate via webhook_events, promote keys RESERVED→SOLD, order→COMPLETED
```

**Key safety rules:**
- Idempotency: `UNIQUE (user_id, idempotency_key)` — retries return the same session, never double-reserve.
- Deadlock prevention: always lock keys sorted by `product_id ASC`, then `id ASC`.
- Expiry sweeper: runs every 60 s, releases unclaimed RESERVED keys back to AVAILABLE.
- Late webhook: if payment arrives after expiry and the key was taken, try allocating another; if none left, mark order `NEEDS_FULFILLMENT` (never silently lose money).

---

## MVP database schema (9 tables)

```mermaid
erDiagram
    users ||--o{ sessions : has
    users ||--o{ oauth_accounts : links
    users ||--o{ orders : places
    users ||--o{ wishlists : saves

    products ||--o{ digital_keys : contains
    products ||--o{ wishlists : listed_in

    orders ||--o{ order_items : contains
    order_items }o--|| products : references

    webhook_events ||..|| orders : deduplicates

    users {
        uuid id PK
        text email UK
        text username
        text full_name
        text avatar_url
        text language
        timestamp created_at
    }

    products {
        uuid id PK
        text slug UK
        text title
        text product_type
        text platform
        text region
        text cover_key
        int price_cents
        int original_price_cents
        jsonb activation_steps
        bool is_active
    }

    digital_keys {
        uuid id PK
        uuid product_id FK
        bytea encrypted_code
        text key_hash UK
        text status
        uuid reserved_order_id
        timestamp reserved_until
        timestamp revealed_at
    }

    orders {
        uuid id PK
        text order_number UK
        uuid user_id FK
        text idempotency_key
        int total_cents
        text status
        timestamp waiver_accepted_at
        timestamp created_at
    }
```

The full column list lives in `db/migrations/001_init.sql`. The diagram above shows relationships and the most important columns.

---

## Milestones

### 1. Foundation
> DB migrations, seed CLI, CI pipeline

- Create `001_init.sql` with the 9 tables above
- Build `backend/cmd/seed/` — seeds products, covers (R2), and AES-256-GCM encrypted test keys
- Set up `ci.yml`: `npm run build` + `go test -race ./...`
- Write `AGENTS.md`

### 2. Auth + Catalog + Wishlist
> Users can sign in and browse

- `goth` Google OAuth → Postgres sessions → auth middleware
- `GET /api/products`, `GET /api/products/:slug` with search/filter/sort
- `GET/POST/DELETE /api/wishlist`
- Wire React pages: Home, Store, Product Detail, Wishlist (with skeleton loaders)

### 3. Checkout + Payment Webhook
> Users can buy

- `POST /api/orders/checkout` — full atomic flow (see diagram above)
- Sandbox payment adapter (Stripe Test or Paysera Sandbox)
- `POST /api/webhooks/payment` — HMAC verify, deduplicate, fulfill
- 60 s reservation expiry sweeper
- Wire React: Cart, Checkout pages

### 4. Key Reveal + Account + Deploy
> Users can access purchases and manage their profile

- `GET /api/orders` — buyer's order history
- `POST /api/orders/:id/keys/reveal` — ownership check, decrypt, stamp `revealed_at`
- `/api/account` — profile and language endpoints
- Wire React: Key Reveal, Orders, Account, Settings pages
- Race-condition test: 2 concurrent buyers, 1 remaining key
- Deploy to Render Free Tier
