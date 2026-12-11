# Eneba Marketplace — Technical Specification

> A digital-goods marketplace where **Buyers** purchase game keys, **Merchants** sell them, and **Admins** keep the platform safe.
>
> - **Region:** Lithuania only
> - **Currency:** EUR (stored as integer cents — never floats)
> - **Languages:** English, Lithuanian
>
> Related docs: [General.md](./General.md) · [Payment-provider.md](./Payment-provider.md) · [event-sourcing.md](./event-sourcing.md) · [scope.md](./scope.md)

---

## 1. How the System Fits Together

Every request flows through four layers: the browser, the API, the database, and external services (file storage + payments).

```mermaid
flowchart LR
    Browser["Buyer's Browser"] -->|static files| SPA["React SPA on Render"]
    Browser -->|JSON API calls| API["Go API on Render"]
    Browser -->|direct upload/download| R2["Cloudflare R2"]
    API -->|SQL over TLS| DB["PostgreSQL on Render"]
    API -->|checkout + webhooks| Pay["Payment Provider"]
    Pay -->|signed webhook| API
```

### Where code lives in the repo

Code is grouped **by feature, not by layer** — everything for one feature sits in one folder. Full layout and rules: [project-structure.md](./project-structure.md).

| Folder | What it does |
| :--- | :--- |
| `frontend/src/features/` | One folder per feature (auth, catalog, wishlist, cart, checkout, orders, account) |
| `frontend/src/shared/` | API client, UI kit, layout, i18n — used by 2+ features |
| `backend/cmd/api/` | Server startup: load config, wire features, graceful shutdown |
| `backend/cmd/seed/` | Seed CLI (US-7.3) |
| `backend/internal/<feature>/` | One package per feature: `handler.go`, `service.go`, `store.go`, `queries.sql` |
| `backend/internal/payment/` | `PaymentProvider` interface, sandbox adapters, webhook endpoint |
| `backend/internal/keyvault/` | AES-256-GCM key encryption, HMAC-SHA256 key hashing |
| `backend/internal/platform/` | Config, database pool, HTTP middleware (CORS, rate limit, request IDs), health, R2 |
| `db/migrations/` | SQL migration files |
| `db/seeds/` | Controlled data for initial setup (admin accounts, etc.) |

---

## 2. Who Can Do What (Roles)

Everyone starts as a **User**. There is no public API to promote yourself — Merchant status requires Admin approval, and Admin accounts are created through database seeds only.

| Action | User (Buyer) | Merchant (Seller) | Admin |
| :--- | :--- | :--- | :--- |
| Browse catalog & wishlist | Yes | Yes | Yes + can unpublish items |
| Buy keys & reveal codes | Yes | Cannot buy own offers | Can audit disputes |
| Manage own account | Yes | Yes + merchant dashboard | Yes + manage all users |
| List offers & upload keys | No | Yes (after KYC approval) | Can freeze fraudulent batches |
| Upload images to R2 | Avatar only (512 KB) | Product covers (2 MB) | Platform banners |
| Financials | View store credit | View pending/cleared balance, request payout | Approve payouts, issue refunds |

### Security rules

- **No self-dealing.** If a Merchant tries to buy their own offer, the checkout is rejected.
- **No buyer data leaks.** Merchants see only order reference, quantity, payout amount, and timestamp — never buyer emails, IPs, or revealed keys.
- **Instant suspension.** When an Admin suspends a Merchant, one database transaction deletes their sessions, bumps their session version (invalidating all tokens), and deactivates all their offers.

---

## 3. Hosting Stack & Free-Tier Limits

We're building on free tiers to keep costs at zero during development. Here's what each service gives us and where the limits bite:

| Layer | Service | Key limits | Watch out for |
| :--- | :--- | :--- | :--- |
| **Frontend** | Render Static Site | 100 GB bandwidth/mo, no spin-down | Need `/* → /index.html` rewrite for client-side routing |
| **Backend** | Render Web Service | 512 MB RAM, **sleeps after 15 min idle** | Cold starts take 10–50 seconds (see §4.1) |
| **Database** | Render PostgreSQL | 1 GB storage, **deleted after 30 days** | Must back up and migrate before expiry (see §4.2) |
| **Storage** | Cloudflare R2 | 10 GB, 1M writes/mo, zero egress fees | Upload directly via presigned URLs to avoid loading the backend |
| **Payments** | Payment provider | Per-transaction fees | Most providers ban gray-market key reselling (see [Payment-provider.md](./Payment-provider.md)) |
| **Caching** | Deferred | N/A | Use indexed Postgres queries + CDN headers for now |

---

## 4. Known Risks & How We Handle Them

### 4.1 Backend cold starts (Render sleeps after 15 min)

**The problem:** A buyer visits the site after 15 minutes of inactivity. The API takes 10–50 seconds to wake up. The page looks broken.

**The fix:**
- The frontend shows skeleton loaders and a spinner immediately — the page shell loads from CDN with zero delay.
- API calls use a 20-second timeout with a "Retry Connection" fallback UI.
- Payment webhooks retry automatically on 502, so no orders are lost during cold starts.

### 4.2 Database expires after 30 days

**The problem:** Render's free Postgres is deleted after 30 days (plus 14 days grace). All data is permanently lost.

**The fix:**
- A nightly GitHub Actions job runs `pg_dump`, compresses the output, and uploads it to Cloudflare R2 (free egress).
- Before going live, migrate to a paid Postgres plan or Neon.

### 4.3 Cookies don't work across Render subdomains

**The problem:** The SPA lives at `app.onrender.com` and the API at `api.onrender.com`. Browsers treat `onrender.com` as a public suffix, so they block shared cookies. Safari blocks third-party cookies entirely.

**The fix (pick one):**
1. **Custom domain (recommended):** Put both under one domain (`enebamarketplace.lt`) so cookies are first-party.
2. **Token fallback:** After Google login, store the session in Postgres and issue a Bearer token instead of a cookie.

Either way: never store OAuth profile data in cookies (they're limited to 4 KB). Store only a short-lived session ID; keep user data in Postgres.

### 4.4 File uploads could crash the backend

**The problem:** If images are uploaded through the Go API, each upload eats into the 512 MB RAM limit. Several concurrent uploads could kill the process.

**The fix:** The backend never touches the file. It issues a **60-second presigned PUT URL** (restricted to images, max 2 MB). The browser uploads directly to R2.

### 4.5 Payment provider legal risks

**The problem:** Most Merchant-of-Record providers ban third-party key reselling and multi-vendor marketplaces. Lemon Squeezy is shutting down March 2027.

**The fix:** See [Payment-provider.md](./Payment-provider.md) for the full analysis. Summary:
- Require Admin-verified KYC before any Merchant can sell.
- Hash every uploaded key (`HMAC-SHA256`) to block duplicates across sellers.
- Hold Merchant payouts for 14 days to absorb disputes.
- Keep buyer store credit non-withdrawable (avoids e-money regulations).

---

## 5. Checkout: How a Purchase Works

The checkout must guarantee three things:
1. **No double charges** — retrying a checkout returns the same order, not a new one.
2. **No duplicate keys** — two buyers clicking "Buy" at the same time cannot receive the same key.
3. **No lost money** — even if a webhook arrives late or is replayed, the outcome is the same.

### Step-by-step flow

```mermaid
sequenceDiagram
    participant Browser
    participant API
    participant DB
    participant PaymentProvider

    Browser->>API: POST /api/orders/checkout (with Idempotency-Key)
    API->>DB: Check if this order already exists
    alt Order already exists
        DB-->>API: Return the existing checkout URL
    else New order
        API->>DB: Lock available keys (FOR UPDATE SKIP LOCKED)
        alt Not enough keys in stock
            DB-->>API: Rollback → 409 Out of Stock
        else Keys reserved
            API->>DB: Mark keys RESERVED (15 min expiry), create PENDING order
            API->>PaymentProvider: Create checkout session
            PaymentProvider-->>API: Return checkout URL
            API-->>Browser: 201 { orderId, checkoutUrl }
        end
    end

    Note over PaymentProvider,API: Later, after payment...

    PaymentProvider-->>API: Webhook: payment succeeded (HMAC-signed)
    API->>DB: Record webhook event (skip if duplicate)
    API->>DB: Mark keys SOLD, order COMPLETED
```

### How each guarantee works

| Guarantee | Mechanism | Example |
| :--- | :--- | :--- |
| No double charges | `UNIQUE (user_id, idempotency_key)` on orders table | Buyer's browser retries after a timeout → gets the same checkout URL back |
| No duplicate keys | `FOR UPDATE SKIP LOCKED` sorted by `product_id ASC, id ASC` | Two buyers race for the last key → one gets it, the other gets "out of stock" |
| No lost money | `webhook_events` table with `ON CONFLICT DO NOTHING` | Payment provider sends the same webhook twice → second one is ignored |

### What happens when things go wrong

- **Buyer abandons checkout:** A background job runs every 60 seconds and releases any keys whose 15-minute reservation has expired.
- **Payment arrives after reservation expired:** The system tries to allocate a different available key. If none remain, the order is marked `NEEDS_FULFILLMENT` and an admin is alerted — the buyer's money is never silently lost.
- **Keys at rest:** All digital keys are encrypted with AES-256-GCM. They're only decrypted when the buyer clicks "Reveal" on a completed order.

---

## 6. Database Tables

All tables live in `db/migrations/001_init.sql`. Money is always stored as **integer cents** (`int64`).

### Core tables

| Table | Purpose | Key columns |
| :--- | :--- | :--- |
| `users` | Every person on the platform | `email` (unique), `role` (USER/MERCHANT/ADMIN), `session_version`, `language`, `is_banned` |
| `oauth_accounts` | Links Google accounts to users | PK: `(provider, provider_user_id)` |
| `sessions` | Login sessions stored in Postgres (not in-memory) | `id` (hashed token), `user_id`, `session_version`, `expires_at` |
| `merchants` | Seller details for approved merchants | `user_id` (unique), `kyc_status` (PENDING/APPROVED/SUSPENDED), `payout_iban` |

### Catalog & inventory

| Table | Purpose | Key columns |
| :--- | :--- | :--- |
| `products` | Canonical catalog items | `slug` (unique), `product_type`, `platform`, `region`, `cover_key` |
| `offers` | A merchant's listing on a product with their price | `product_id` + `merchant_id` (unique together), `price_cents` |
| `digital_keys` | Encrypted game keys with lifecycle tracking | `encrypted_code`, `key_hash` (unique per product), `status` (AVAILABLE/RESERVED/SOLD/REVOKED), `reserved_until` |
| `wishlists` | Buyer wishlists | PK: `(user_id, product_id)` |

### Orders & money

| Table | Purpose | Key columns |
| :--- | :--- | :--- |
| `orders` | Purchase records with idempotency | `idempotency_key` + `user_id` (unique together), `status`, `total_cents`, `waiver_accepted_at` |
| `order_items` | Line items in an order | `order_id`, `product_id`, `unit_price_cents` |
| `credit_ledger` | Buyer store credit (append-only) | `user_id`, `entry_type`, `amount_cents` (signed) |
| `merchant_ledger` | Seller escrow & payouts (append-only) | `merchant_id`, `entry_type` (SALE_PENDING/ESCROW_CLEAR/PAYOUT/CLAWBACK), `clears_at` |
| `webhook_events` | Deduplicates payment webhooks | PK: `event_id` |
| `audit_logs` | Immutable record of admin actions | `actor_user_id`, `action`, `target_type`, `metadata` (jsonb) |

---

## 7. CI/CD Pipeline

Full detail — what runs now, what comes later, and why — is in [ci.md](./ci.md).

### On every PR and push to `main` (`ci.yml`)

- **Frontend:** Install dependencies → lint → build → dependency audit; Playwright smoke test added once the checkout flow runs end to end ([ci.md §3](./ci.md))
- **Backend:** Lint (`golangci-lint`) → vet → `go test -race`; integration tests start an ephemeral Postgres container with Testcontainers (tests include concurrent key-locking races and duplicate webhook handling)
- **Migrations:** Apply all SQL migrations to a fresh Postgres to verify they're clean

### On green `main` (`deploy.yml`)

- Trigger Render deploy hooks for both the frontend static site and the backend web service

### Nightly (`backup.yml`)

- Dump Postgres, compress with gzip, upload to Cloudflare R2 (`backups/pg-YYYY-MM-DD.sql.gz`)

---

## 8. Build Phases

### Phase 1 — Foundation

Set up the database schema, seed data, health check endpoints, config loader, rate-limiting middleware, and CI pipeline.

### Phase 2 — Auth & file uploads

Wire up Google OAuth via `goth`, session management in Postgres, role-based access middleware, Merchant KYC application endpoint, and R2 presigned upload endpoints.

### Phase 3 — Catalog & wishlists

Build product listing/detail endpoints, search and filtering, Merchant offer management, bulk key uploads (encrypted + deduplicated), and wishlist sync. Connect the React frontend to real API data.

### Phase 4 — Checkout & payments

Implement the atomic checkout flow (§5), payment webhook handling, key reservation sweeper, Merchant ledger crediting with 14-day escrow, and Admin dispute/payout tools. All writes go to `audit_logs`.

### Phase 5 — Production hardening

Deploy to Render, run end-to-end Playwright tests (login → browse → checkout → key reveal), verify the concurrent last-key race test passes, and confirm the nightly backup job works.
