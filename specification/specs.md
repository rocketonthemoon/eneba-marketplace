# Eneba Marketplace — Technical Specification

> A digital-goods marketplace where **Buyers** purchase game keys, **Merchants** sell them, and **Admins** keep the platform safe.
>
> - **Region:** Lithuania only
> - **Currency:** EUR (stored as integer cents — never floats)
> - **Languages:** English, Lithuanian
>
> Related docs: [General.md](./General.md) · [scope.md](./scope.md) · [orders.md](./orders.md) · [api-conventions.md](./api-conventions.md) · [api-contracts.md](./api-contracts.md) · [operations.md](./operations.md) · [Payment-provider.md](./Payment-provider.md) · [event-sourcing.md](./event-sourcing.md) · [implementation.md](./implementation.md) · [system-design review](./reviews/system-design-review.md)
>
> **MVP vs. later:** this document describes the full marketplace. The MVP builds only the buyer journey ([scope.md](./scope.md)). Anything marked **(deferred)** below is designed but not built yet.

---

## 1. How the System Fits Together

Every request flows through four layers: the browser, the API, the database, and external services (file storage + payments).

```mermaid
flowchart LR
    Browser["Buyer's Browser"] -->|static files| SPA["React SPA on Render"]
    Browser -->|JSON API calls| API["Go API on Render"]
    Browser -->|cover images| R2["Cloudflare R2"]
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
| `backend/internal/platform/` | Config, database pool, HTTP middleware (Origin check, rate limit, request IDs), health, R2 |
| `db/migrations/` | SQL migration files |
| `db/seeds/` | Controlled data for initial setup (admin accounts, etc.) |

---

## 2. Who Can Do What (Roles)

Everyone starts as a **User**. There is no public API to promote yourself — Merchant status requires Admin approval, and Admin accounts are created through database seeds only.

**In the MVP only the User (Buyer) column is built.** Merchant and Admin features are deferred ([scope.md](./scope.md)); the table shows where they are headed.

| Action | User (Buyer) — MVP | Merchant (Seller) — deferred | Admin — deferred |
| :--- | :--- | :--- | :--- |
| Browse catalog & wishlist | Yes | Yes | Yes + can unpublish items |
| Buy keys & reveal codes | Yes | Cannot buy own offers | Can audit disputes |
| Manage own account | Yes | Yes + merchant dashboard | Yes + manage all users |
| List offers & upload keys | No | Yes (after KYC approval) | Can freeze fraudulent batches |
| Upload images to R2 | None in MVP (Google avatar is shown) | Product covers (2 MB) | Platform banners |
| Financials | View store credit | View pending/cleared balance, request payout | Approve payouts, issue refunds |

### Security rules (deferred with the merchant portal)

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
| **Storage** | Cloudflare R2 | 10 GB, 1M writes/mo, zero egress fees | MVP stores seeded cover images only; browser uploads come later (§4.4) |
| **Payments** | Payment provider | Per-transaction fees | Most providers ban gray-market key reselling (see [Payment-provider.md](./Payment-provider.md)) |
| **Caching** | Deferred | N/A | Use indexed Postgres queries + CDN headers for now |

---

## 4. Known Risks & How We Handle Them

### 4.1 Backend cold starts (Render sleeps after 15 min)

**The problem:** A buyer visits the site after 15 minutes of inactivity. The API takes 10–50 seconds to wake up. The page looks broken.

**The fix:**
- The frontend shows skeleton loaders immediately — the page shell loads from CDN with zero delay.
- After 5 seconds a "Retrying…" banner appears; at 20 seconds it adds a "Retry Connection" button. Full timing: [api-conventions.md §7](./api-conventions.md).
- Payment webhooks retry automatically on 502, so no orders are lost during cold starts.

### 4.2 Database expires after 30 days

**The problem:** Render's free Postgres is deleted after 30 days (plus 14 days grace). All data is permanently lost.

**The fix:**
- **MVP (stretch goal):** a nightly GitHub Actions job runs `pg_dump`, compresses the output, and uploads it to Cloudflare R2. Until then the database is rebuilt from migrations + seed ([operations.md §4](./operations.md)).
- Before real buyers: backups become required, and we move to a paid Postgres plan or Neon.

### 4.3 Cookies don't work across Render subdomains

**The problem:** The SPA lives at `app.onrender.com` and the API at `api.onrender.com`. Browsers treat `onrender.com` as a public suffix, so they block shared cookies. Safari blocks third-party cookies entirely.

**The fix (MVP):** a Render rewrite rule on the static site sends `/api/*` to the backend, so the browser sees one origin and the session cookie is first-party. **Upgrade path:** a custom domain (`enebamarketplace.lt`). No Bearer tokens — they would have to live in `localStorage`, where XSS can steal them. Full rules: [api-conventions.md §3](./api-conventions.md).

Never store OAuth profile data in cookies (they're limited to 4 KB). Store only the random session ID; keep user data in Postgres.

### 4.4 File uploads could crash the backend (deferred — no uploads in the MVP)

**The problem:** If images are uploaded through the Go API, each upload eats into the 512 MB RAM limit. Several concurrent uploads could kill the process.

**The fix:** The backend never touches the file. It issues a **60-second presigned PUT URL** (restricted to images, max 2 MB). The browser uploads directly to R2.

### 4.5 Payment provider legal risks

**The problem:** Most Merchant-of-Record providers ban third-party key reselling and multi-vendor marketplaces. Lemon Squeezy is shutting down March 2027.

**The fix:** See [Payment-provider.md](./Payment-provider.md) for the full analysis. The MVP uses **Stripe Test mode** only. Before a real launch (deferred):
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

The full design — both transactions, idempotency rules, order states, the sweeper, webhooks and reveal — is in **[orders.md](./orders.md)**. This section is the summary.

```mermaid
sequenceDiagram
    participant Browser
    participant API
    participant DB
    participant PaymentProvider

    Browser->>API: POST /api/orders/checkout (with Idempotency-Key)
    API->>DB: Tx 1: lock keys (FOR UPDATE SKIP LOCKED), mark RESERVED, create PENDING order, COMMIT
    API->>PaymentProvider: Create checkout session (10 s timeout)
    alt Provider OK
        API->>DB: Tx 2: save checkout URL
        API-->>Browser: 201 { orderId, checkoutUrl }
    else Provider down
        API->>DB: Tx 2: order EXPIRED, keys AVAILABLE
        API-->>Browser: 503 SERVICE_UNAVAILABLE
    end

    Note over PaymentProvider,API: Later, after payment...

    PaymentProvider-->>API: Webhook: payment succeeded (HMAC-signed)
    API->>DB: One transaction: record webhook event (skip if duplicate), check amount, keys SOLD, order COMPLETED
```

### How each guarantee works

| Guarantee | Mechanism | Example |
| :--- | :--- | :--- |
| No double charges | `UNIQUE (user_id, idempotency_key)` on orders + stored request hash | Buyer's browser retries after a timeout → gets the same checkout URL back |
| No duplicate keys | `FOR UPDATE SKIP LOCKED` sorted by `product_id ASC, id ASC` | Two buyers race for the last key → one gets it, the other gets "out of stock" |
| No lost money | `webhook_events` keyed by `(provider, event_id)`, inserted in the same transaction as fulfilment | Payment provider sends the same webhook twice → second one is ignored |

### What happens when things go wrong

- **Buyer abandons checkout:** a background job runs at startup and every 60 seconds. For each `PENDING` order past its 15 minutes it asks the payment provider first — a paid session is fulfilled (the webhook got lost), an open one is expired so nobody can pay it — then expires the order and releases its keys.
- **Payment arrives after the order expired** (a rare race): the system tries to allocate fresh keys. If any line can't be filled, the order becomes `NEEDS_FULFILLMENT`, an alert fires and a person fixes it — the buyer's money is never silently lost.
- **Keys at rest:** all digital keys are encrypted with AES-256-GCM. They are decrypted on every reveal of a completed order and never stored in plaintext.

---

## 6. Database Tables

Money is always stored as **integer cents** (`bigint` in Postgres, `int64` in Go). The **MVP builds 9 tables** (marked ✅). The rest are deferred with the merchant and admin features. Columns: [ER/database-schema.md](./ER/database-schema.md).

### Core tables

| Table | MVP | Purpose | Key columns |
| :--- | :--- | :--- | :--- |
| `users` | ✅ | Every person on the platform | `email` (unique), `username` (unique), `role` (USER/MERCHANT/ADMIN), `session_version`, `language`, `banned_at` |
| `oauth_accounts` | ✅ | Links Google accounts to users | PK: `(provider, provider_user_id)` |
| `sessions` | ✅ | Login sessions stored in Postgres (not in-memory) | `id` (hashed token), `user_id`, `session_version`, `expires_at` |
| `merchants` | Deferred | Seller details for approved merchants | `user_id` (unique), `kyc_status` (PENDING/APPROVED/SUSPENDED), `payout_iban` |

### Catalog & inventory

| Table | MVP | Purpose | Key columns |
| :--- | :--- | :--- | :--- |
| `products` | ✅ | Catalog items. **In the MVP the price lives here** | `slug` (unique), `product_type`, `platform`, `region`, `cover_key`, `price_cents` |
| `offers` | Deferred | A merchant's listing on a product with their price (replaces `products.price_cents` when sellers arrive) | `product_id` + `merchant_id` (unique together), `price_cents` |
| `digital_keys` | ✅ | Encrypted game keys with lifecycle tracking | `encrypted_code`, `key_hash` (unique), `status` (AVAILABLE/RESERVED/SOLD/REVOKED), `order_item_id`, `reserved_until` |
| `wishlists` | ✅ | Buyer wishlists | PK: `(user_id, product_id)`, `created_at` |

### Orders & money

| Table | MVP | Purpose | Key columns |
| :--- | :--- | :--- | :--- |
| `orders` | ✅ | Purchase records with idempotency | `idempotency_key` + `user_id` (unique together), `request_hash`, `status`, `total_cents`, `expires_at`, `waiver_accepted_at` |
| `order_items` | ✅ | Line items in an order | `order_id`, `product_id`, `quantity`, `unit_price_cents` |
| `credit_ledger` | Deferred | Buyer store credit (append-only) | `user_id`, `entry_type`, `amount_cents` (signed) |
| `merchant_ledger` | Deferred | Seller escrow & payouts (append-only) | `merchant_id`, `entry_type` (SALE_PENDING/ESCROW_CLEAR/PAYOUT/CLAWBACK), `clears_at` |
| `webhook_events` | ✅ | Deduplicates payment webhooks | PK: `(provider, event_id)` |
| `audit_logs` | Deferred | Immutable record of admin actions | `actor_user_id`, `action`, `target_type`, `metadata` (jsonb) |

---

## 7. CI/CD Pipeline

Full detail — what runs now, what comes later, and why — is in [ci.md](./ci.md).

### On every PR and push to `main` (`ci.yml`)

- **Frontend:** Install dependencies → lint → build → dependency audit
- **E2E:** Playwright runs the buyer journey (sign in → browse → checkout with the mock payment → reveal key) against a Testcontainers Postgres ([ci.md §2.6b](./ci.md))
- **Backend:** Lint (`golangci-lint`) → vet → `go test -race`; integration tests start an ephemeral Postgres container with Testcontainers (tests include concurrent key-locking races and duplicate webhook handling)
- **Migrations:** Apply all SQL migrations to a fresh Postgres to verify they're clean
- **Security:** Gitleaks over the full history, Trivy filesystem scan, and a container job that builds and Trivy-scans any Dockerfile; CodeQL runs in its own workflow

### On green `main` (`deploy.yml`)

- Runs after `ci.yml` succeeds for a push to `main`: calls the backend's Render deploy hook, waits for `/readyz` to return 200, then calls the static site's hook ([operations.md §3](./operations.md))
- Skips with a notice until the hook secrets exist (roadmap PR 19b)

### Nightly (`backup.yml`) — stretch goal

- Dump Postgres, compress with gzip, upload to Cloudflare R2 (`backups/pg-YYYY-MM-DD.sql.gz`)

---

## 8. Build Phases

The MVP phases match the milestones in [scope.md](./scope.md) and build only the buyer journey.

The PR-by-PR breakdown of these phases is in [implementation.md](./implementation.md).

### Phase 1 — Foundation

Database schema (9 MVP tables), migration runner, seed CLI, health check endpoints, config loader, rate-limiting middleware, and CI pipeline.

### Phase 2 — Auth, catalog & wishlist

Google OAuth via `golang.org/x/oauth2`, cookie sessions in Postgres, auth middleware, product listing/detail/search endpoints, wishlist sync. Connect the React frontend to real API data.

### Phase 3 — Checkout & payments

The two-transaction checkout ([orders.md](./orders.md)), Stripe Test adapter (plus a mock adapter for tests), payment webhook handling, and the order expiry sweeper.

### Phase 4 — Key reveal, account & deploy

Order history, key reveal, account and language settings. Deploy to Render, run end-to-end Playwright tests (login → browse → checkout → key reveal), and verify the concurrent last-key race test passes.

### Post-MVP (deferred)

Merchant onboarding with KYC, offers and bulk key uploads, presigned R2 uploads, merchant ledger with 14-day escrow, admin dispute/payout tools with `audit_logs`, store credit, and required nightly backups.
