# Eneba Marketplace — Technical Specification, Feasibility Analysis & Implementation Plan

> **Scope:** Target production/staging specification aligning `frontend/` (React + TypeScript), `backend/` (Go + `goth`), `db/` (PostgreSQL), Cloudflare R2, and Merchant-of-Record (MoR) payments under the exact constraints defined in [`General.md`](./General.md). Caching (`go-redis`) is intentionally deferred until traffic requires it.
> **Preliminary App Roles:** `User` (Buyer), `Merchant` (Seller), `Admin` (Platform Operator).
> **Current Marketplace Rules:** Single Region (`Lithuania`), Single Currency (`EUR`), Dual Interface Languages (`English`, `Lithuanian`).

---

## 1. Architecture Overview

```mermaid
flowchart LR
    U["Buyer Browser (SPA)"] -->|"HTTPS Static Assets"| RSPA["Render Static Site (React + TS)"]
    U -->|"HTTPS JSON API + Cookie/JWT"| RAPI["Render Web Service (Go API + goth)"]
    U -->|"Direct Presigned PUT/GET"| R2["Cloudflare R2 (Free Tier 10GB)"]
    RAPI -->|"pgxpool (TLS)"| PG["Render PostgreSQL (Free Tier)"]
    RAPI -->|"Checkout Session + Webhooks"| MOR["MoR Payment Provider (Paddle / Creem / Stripe Managed)"]
    MOR -->|"Signed Webhook (HMAC)"| RAPI
```

### Alignment with Existing Repository Structure
- **`frontend/`**: Vite + React 18 + TypeScript SPA (`HashRouter` / `BrowserRouter`), clean Weft-aligned UI ready for real API wiring.
- **`backend/`**:
  - `cmd/api/`: Server entrypoint, graceful shutdown, healthchecks (`/healthz`, `/readyz`).
  - `internal/config/`: Env validation (fails fast on missing R2/Postgres/OAuth/MoR secrets).
  - `internal/database/` & `sqlc/`: Typed Postgres queries (`pgx/v5`) + transactional key reservation.
  - `internal/middleware/`: CORS, in-process per-IP rate limiting, Postgres-backed auth session middleware, request ID & idempotency guard.
  - `internal/integration/`: `goth` OAuth provider setup, Cloudflare R2 S3-v2 presigner, MoR client & webhook verifier.
  - `internal/service/` & `internal/handler/`: Clean separation of HTTP parsing vs business logic/transactions.
- **`db/`**: SQL migrations (`db/migrations/`) and controlled admin seeds (`db/seeds/`).

---

## 1.5 Preliminary App Roles & RBAC Matrix

| Capability | `User` (Buyer) | `Merchant` (Approved Seller) | `Admin` (Operator) |
| :--- | :--- | :--- | :--- |
| **Catalog Browse, Search, Wishlist** | Read / Own Wishlist | Read / Own Wishlist | Full Read + Moderate/Unpublish |
| **Checkout & Key Reveal** | Purchase & reveal **own** bought keys | Cannot buy/self-deal own offers | Audit disputes (masked + audited) |
| **Account Portal (`/account`, `/orders`, `/wallet`, `/settings`)** | Manage own profile, credit, orders | Same + Merchant tab access | Manage system & user flags |
| **Offers & Digital Key Inventory** | None | Create/price **own** offers, upload encrypted keys (`APPROVED` KYC only) | Approve/suspend merchants, freeze fraudulent key batches |
| **Media Upload (R2 Presigned PUT)** | Own avatar (`<= 512 KB`) | Product covers (`<= 2 MB`, scoped prefix) | Platform banners, product assets |
| **Financials & Payouts** | Store credit ledger & invoices | View own `merchant_ledger` (pending vs clear balance), request SEPA payout | Approve payouts, issue refunds, process chargeback clawbacks |

### RBAC Edge Cases & Safeguards
1. **Strict Elevation Prevention:** All new `goth` Google sign-ins default strictly to `role = 'USER'`. Becoming a `Merchant` requires submitting an onboarding application (`merchants.kyc_status = 'PENDING'`) and explicit **`Admin` approval** (`APPROVED`). `Admin` promotion is seeded/managed via controlled CLI/migration (`db/seeds/`) — never via public API.
2. **Row-Level IDOR & Self-Dealing Block:** Go handlers enforce `offer.merchant_id == actor.merchant_id` on every edit/key upload and block `User` checkout if `item.merchant_id == user.merchant_id` (preventing cashback/promo wash trading).
3. **Zero Buyer PII Leak to Merchants:** `Merchant` APIs only expose anonymized fulfillment stats (order reference, quantity, net payout cents, timestamp) — **never** buyer emails, IPs, or post-sale revealed CD keys.
4. **Instant Suspension Enforcement:** When an `Admin` suspends a `Merchant` or demotes a role, delete active rows in Postgres `sessions`, increment `users.session_version += 1`, and set `offers.is_active = false` in a single transaction so subsequent API calls fail auth immediately.

---

## 2. Stack Feasibility & Free-Tier Constraint Matrix

| Layer | Choice | Free-Tier Limits | Verdict | Critical Constraint / Action |
| :--- | :--- | :--- | :--- | :--- |
| **Frontend** | React + TS SPA on **Render Free** | Static Site: 100 GB bandwidth/mo, zero spin-down, global CDN | **High Feasibility** | Add `/* -> /index.html (200)` rewrite if moving from `HashRouter` to `BrowserRouter`. |
| **Backend** | Go + **`markbates/goth`** on **Render Free** | 512 MB RAM, shared CPU, **15-min idle spin-down**, 750 hrs/mo, **no local disk** | **Feasible (with safeguards)** | Cold starts take 10–50s. Keep binary lean (<30MB RAM idle), use Postgres-backed sessions (not memory), tune timeouts. |
| **Database** | PostgreSQL on **Render Free** | **1 GB storage**, **strictly expires 30 days after creation** (+14d grace -> deleted) | **Critical Blocker for Prod** | Valid ONLY for short dev/MVP sprints. Automate daily `pg_dump` to Cloudflare R2; migrate to paid Postgres / Neon before Day 30. |
| **Caching** | **Deferred** (Postgres + CDN) | N/A (Add `go-redis` later if needed) | **Deferred (Post-MVP)** | Query indexed PostgreSQL directly for dynamic catalog/stock and rely on Cloudflare CDN (`Cache-Control`) for static SPA and R2 media assets. Keeps Render RAM/ops simpler for MVP. |
| **Storage** | **Cloudflare R2 Free** | **10 GB/mo** storage, **1M Class A** ops/mo, **10M Class B** ops/mo, **$0 egress** | **High Feasibility** | Use Presigned PUT URLs so uploads bypass Render's 512 MB RAM; put Cloudflare CDN in front of public reads. |
| **Payments** | **MoR Provider** | Fees per txn (~5% + €0.50); strict merchant vetting | **High Legal Risk** | Open multi-vendor gray-market CD-key reselling & fiat wallet top-ups violate most MoR ToS. **Lemon Squeezy is shutting down by March 31, 2027** — do not use it. |

---

## 3. Edge Cases & Mitigations

### 3.1 Render Free Tier Cold Starts & Spin-Down
- **Edge Case:** After 15 minutes of inactivity, Render shuts down the Go API container. The next user action (`Login`, `Store`, `Checkout`) stalls for 10–50 seconds, triggering browser timeouts or impatient double-clicks.
- **Mitigation:**
  1. Frontend `apiClient` sets a `20s` timeout on reads and surfaces the existing **Network & Loading States** (`.eneba-skeleton-card`, header spinner, `Retry Connection` fallback).
  2. Non-blocking initial page paint: Homepage shell, categories, hero banners, and localization load immediately on CDN while `/api/products` hydrates asynchronously.
  3. Webhook endpoints from MoR providers retry automatically on 502/timeout — still expose a lightweight `/healthz` ping (if permitted within 750 free hours/month for 1 single service) or handle MoR async webhooks cleanly via idempotent handlers.

### 3.2 Render Free PostgreSQL 30-Day Expiration
- **Edge Case:** Leaving production or QA data solely on a Render Free Postgres instance guarantees **permanent data loss after 30 days (+14 days grace)**.
- **Mitigation:**
  1. Treat Render Free Postgres strictly as an ephemeral MVP/dev database (`<= 25 days`).
  2. Add a scheduled GitHub Actions workflow (`nightly-backup.yml`) running `pg_dump` compressed (`gzip`) and uploading directly to a private `backups/` prefix in **Cloudflare R2** (`0` egress cost, 10 GB free).
  3. Before public launch, either upgrade to Render Postgres Starter or point `DATABASE_URL` to a non-expiring managed Postgres tier.

### 3.3 `goth` OAuth Sessions Across Split Origins & Cookies
- **Edge Case 1 (Cross-Origin Cookies):** Static SPA (`app.onrender.com`) calling API (`api.onrender.com`) treats `onrender.com` as a Public Suffix — browsers block `Domain=.onrender.com` cookies and require `SameSite=None; Secure` (blocked on Safari/ITP for third-party cookies).
- **Edge Case 2 (4 KB Cookie Overflow):** `goth`'s default `CookieStore` serializes OAuth profile/tokens into browser cookies; adding extra fields easily breaks Chrome's `4096-byte` cookie cap silently.
- **Mitigation:**
  1. **Custom Domain Routing (Best):** Attach a custom domain (`enebamarketplace.lt` -> SPA, `api.enebamarketplace.lt` -> Go API) so `SameSite=Lax; Secure; HttpOnly` first-party cookies work across all browsers.
  2. **Token Exchange Fallback (For `*.onrender.com`):** On `/auth/google/callback`, store an opaque `session_id` in PostgreSQL (`sessions` table) and issue short-lived `Authorization: Bearer` JWT access tokens + rotated refresh token, eliminating cross-site cookie dependency.
  3. Never store full OAuth claims inside cookies — store a short-lived HMAC-signed `state` nonce + PKCE verifier in an `HttpOnly` cookie (TTL `5 min`) and persist user identity in PostgreSQL (`users`, `oauth_accounts`).

### 3.4 Cloudflare R2 Upload Abuse & Bandwidth
- **Edge Case:** Uploading product cover images through the Go API buffers files in Render's 512 MB RAM (risking OOM kills under concurrent uploads) and burns Class A operations unnecessarily.
- **Mitigation:**
  1. Backend issues **60-second Presigned PUT URLs** restricted to `image/webp`, `image/png`, `image/jpeg` and `MaxContentLength = 2 MB`.
  2. Store R2 object keys in Postgres (`products.cover_key`) and serve public reads via Cloudflare Custom Domain (`cdn.<domain>`) with immutable `Cache-Control: public, max-age=31536000` so edge hits bypass R2 Class B quotas.

### 3.5 MoR (Merchant of Record) Payment & Marketplace Policy Risks
- **Critical Legal/Platform Edge Cases:**
  1. **Lemon Squeezy Shutdown:** Lemon Squeezy halted new store onboarding and sunsets processing by **March 31, 2027**. Do **not** build on Lemon Squeezy. Evaluate **Paddle**, **Creem**, or **Stripe Managed Payments / Stripe Connect**.
  2. **Gray-Market Key Reselling Ban:** Standard MoRs are the legal reseller of record and reject platforms selling unauthorized third-party CD keys (Steam/PSN/Xbox arbitrage) or unverified peer-to-peer vendor listings.
  3. **Fiat Wallet Top-Up & Merchant Payout Compliance:** Allowing open fiat deposits + direct multi-vendor splits triggers e-money / money transmitter regulations. Under a standard single MoR (Paddle/Creem), the platform acts legally as the **reseller of record**, collects 100% EUR checkout, credits `merchant_ledger` minus platform commission, and enforces a **`14-day` clearing holdback** before settled SEPA payout invoices — OR use **Stripe Connect** if direct sub-merchant automated split payouts are needed.
  4. **Region/Currency Mismatch:** Our storefront fixes **Lithuania (`EUR`)**; MoR automatic currency localization must lock checkout quote currency to `EUR` and pass Lithuania VAT rules cleanly.
- **Mitigation:**
  - **Seller Onboarding Guardrail:** Enforce `Admin` KYC verification (`merchants.kyc_status = 'APPROVED'`) and invoice-backed reseller agreements before any `Merchant` can list digital keys, keeping closed-loop buyer store credit non-withdrawable.
  - **Fake / Duplicate Key Mitigation:** Hash uploaded CD keys (`HMAC-SHA256`) into `digital_keys.key_hash` with a unique index per product to block duplicate uploads across sellers, quarantine suspicious `Merchant` payouts inside `14-day` escrow holdback (`pending_cents -> cleared_cents`), and allow `Admin` batch revocation (`REVOKED`) + automatic chargeback clawback against `merchant_ledger`.
  - **If Full Automated Multi-Vendor Split Payouts Are Required:** Transition from a single-vendor MoR to **Stripe Connect** (or a marketplace-licensed MoR partner) with Seller KYC.

---

## 4. Atomic Payment & Idempotency Strategy

Every checkout MUST guarantee: **(a)** a buyer is never double-charged, **(b)** two concurrent buyers can never be assigned the same CD key, and **(c)** delayed/replayed webhooks produce identical final state.

```mermaid
sequenceDiagram
    participant C as "React SPA"
    participant API as "Go Backend"
    participant DB as "PostgreSQL"
    participant MOR as "MoR Provider"

    C->>API: "POST /api/orders/checkout (Idempotency-Key)"
    API->>DB: "BEGIN; Check existing order by (user_id, idempotency_key)"
    alt "Already exists"
        DB-->>API: "Return existing checkout_url / order"
    else "New order"
        API->>DB: "SELECT key FOR UPDATE SKIP LOCKED (status = AVAILABLE)"
        alt "Insufficient stock"
            DB-->>API: "ROLLBACK -> 409 OUT_OF_STOCK"
        else "Keys reserved"
            API->>DB: "UPDATE keys status=RESERVED (expires +15m); INSERT order PENDING"
            DB-->>API: "COMMIT"
            API->>MOR: "Create MoR Checkout (idempotencyKey, orderId, amount EUR)"
            MOR-->>API: "Return checkoutUrl"
            API-->>C: "201 { orderId, checkoutUrl }"
        end
    end
    MOR-->>API: "Webhook payment.succeeded (HMAC verified)"
    API->>DB: "INSERT webhook_events(provider_event_id) ON CONFLICT DO NOTHING"
    API->>DB: "UPDATE order=COMPLETED, keys=SOLD (if RESERVED)"
```

### Atomic Guarantees & Edge-Case Recovery
1. **Unique Idempotency Constraint:** Postgres enforces `UNIQUE (user_id, idempotency_key)` on `orders`. Retrying `POST /api/orders/checkout` with the same key returns the existing session instead of double-reserving keys.
2. **Deadlock-Free Key Allocation:** Always sort `cart` line items deterministically by `product_id ASC` before locking rows with `SELECT id FROM digital_keys WHERE product_id = $1 AND status = 'AVAILABLE' ORDER BY id ASC FOR UPDATE SKIP LOCKED LIMIT $2`.
3. **Reservation Expiry Sweeper:** A lightweight background ticker (`every 60s` while Go server is active + checked before new reservations) releases expired `RESERVED` keys (`reserved_until < NOW()`) back to `AVAILABLE` if a buyer abandons checkout.
4. **Late Webhook After Expiry:** If payment succeeds *after* 15 minutes and the reserved key was already reclaimed by someone else:
   - Try allocating another `AVAILABLE` key in the same transaction.
   - If `0` keys remain, mark order `NEEDS_FULFILLMENT` (or auto-refund via MoR API) and show the existing `"Digital Key Vault / Allocation Delayed"` banner on the frontend — **never silently lose the buyer's money!**
5. **Webhook Replay Protection:** Store `provider_event_id` in `webhook_events` (`PRIMARY KEY`). Duplicate MoR deliveries hit `ON CONFLICT DO NOTHING` and return `200 OK` immediately.
6. **Encryption at Rest:** Encrypt `digital_keys.ciphertext` in Go using **AES-256-GCM** with `KEY_ENCRYPTION_SECRET` (32-byte key in Render env vars); decrypt only on authenticated key reveal (`GET /api/orders/{id}/keys`).

---

## 5. Database Schema Plan (`db/migrations/`)

Core tables to create in `db/migrations/001_init.sql`:
- `users`: `id`, `email` (unique), `username`, `full_name`, `avatar_key`, `role` (`'USER' | 'MERCHANT' | 'ADMIN'`), `session_version`, `country` (`'Lithuania'`), `currency` (`'EUR'`), `language` (`'English' | 'Lithuanian'`), `two_factor_enabled`, `is_banned`, `created_at`
- `oauth_accounts`: `provider`, `provider_user_id`, `user_id` (`PK (provider, provider_user_id)`)
- `sessions`: `id` (hashed opaque token PK), `user_id` (FK -> `users`), `session_version`, `expires_at`, `created_at` (replaces Redis session storage for MVP)
- `merchants`: `id`, `user_id` (unique FK -> `users`), `store_name`, `company_code`, `vat_code`, `payout_iban`, `kyc_status` (`'PENDING' | 'APPROVED' | 'SUSPENDED'`), `commission_bps`, `reviewed_by`, `created_at`
- `products`: `id`, `slug` (unique), `title`, `product_type`, `platform`, `region` (`'Lithuania' | 'GLOBAL'`), `cover_key`, `description`, `activation_steps` (`jsonb`), `is_active`, `created_by`
- `offers` (per-merchant pricing & listing on a product): `id`, `product_id`, `merchant_id`, `price_cents`, `original_price_cents`, `cashback_bps`, `is_active`, `updated_at` (`UNIQUE (product_id, merchant_id)`)
- `digital_keys`: `id`, `offer_id`, `product_id`, `merchant_id`, `encrypted_code`, `key_hash` (unique per product to prevent duplicates), `status` (`'AVAILABLE' | 'RESERVED' | 'SOLD' | 'REVOKED'`), `reserved_order_id`, `reserved_until`, `sold_at`
- `orders`: `id`, `order_number` (unique), `user_id`, `idempotency_key`, `currency` (`'EUR'`), `total_cents`, `credit_used_cents`, `mor_checkout_id`, `mor_transaction_id`, `status` (`'PENDING' | 'COMPLETED' | 'NEEDS_FULFILLMENT' | 'REFUNDED' | 'EXPIRED'`), `created_at`
- `order_items`: `id`, `order_id`, `offer_id`, `product_id`, `merchant_id`, `quantity`, `unit_price_cents`, `platform_fee_cents`, `merchant_net_cents`
- `credit_ledger` (buyer append-only store credit / cashback): `id`, `user_id`, `entry_type`, `amount_cents` (signed), `reference_id`, `created_at`
- `merchant_ledger` (seller append-only escrow/payout ledger): `id`, `merchant_id`, `entry_type` (`'SALE_PENDING' | 'ESCROW_CLEAR' | 'PAYOUT' | 'CLAWBACK'`), `amount_cents` (signed), `reference_id`, `clears_at`, `created_at`
- `wishlists`: `(user_id, product_id)` primary key
- `webhook_events`: `event_id` primary key, `provider`, `event_type`, `received_at`
- `audit_logs`: `id`, `actor_user_id`, `actor_role`, `action`, `target_type`, `target_id`, `metadata` (`jsonb`), `created_at`

---

## 6. CI/CD Pipeline & `AGENTS.md` Strategy

### CI/CD Pipeline (`.github/workflows/`)
1. **`ci.yml` (on PR & push to `main`):**
   - **Frontend job:** `npm ci` -> `npm run build` (`tsc && vite build`) -> Playwright smoke check on built SPA.
   - **Backend job:** Go 1.23+ -> `golangci-lint` -> `go vet ./...` -> `go test -race ./...` with ephemeral Postgres service container (testing atomic key locking & webhook idempotency).
   - **Migrations check:** Validate SQL migrations apply cleanly on a fresh Postgres instance.
2. **`deploy.yml` (on `main` green):**
   - Trigger Render Deploy Hooks for Backend Web Service & Frontend Static Site.
3. **`backup.yml` (daily cron):**
   - Run `pg_dump "$RENDER_DATABASE_URL" | gzip` and upload encrypted backup to Cloudflare R2 (`r2://.../backups/pg-YYYY-MM-DD.sql.gz`) with 30-day lifecycle retention.

### `AGENTS.md` Strategy (Repo Root)
Create a concise root `AGENTS.md` governing autonomous coding work across the 3 folders:
- Strict directory ownership (`frontend/` UI & API client, `backend/` Go handlers/services/integrations, `db/` SQL-first migrations + `sqlc`).
- Money must ALWAYS be stored/computed in integer **`EUR` cents** (`int64`), never floats.
- Locale constraints locked to **Region: `Lithuania`**, **Currency: `EUR`**, **Languages: `English` | `Lithuanian`**.
- Never commit `.env` or secret keys; all payments/key reveals require integration tests covering concurrency and idempotency.

---

## 7. Phased Execution Plan

### Phase 1 — Backend Foundation, Migrations & CI (`db/` + `backend/` + `.github/`)
1. Write `db/migrations/001_init.sql` (money in integer cents, `sessions`, `AES-256-GCM` key storage, idempotent `orders` & `webhook_events`).
2. Initialize `backend/go.mod` (`chi` or stdlib `net/http` Go 1.22+ mux, `pgx/v5`, `sqlc`, `markbates/goth`, `aws-sdk-go-v2`).
3. Add `/healthz`, `/readyz`, structured config loader, in-process rate-limit middleware, and CI workflow + `AGENTS.md`.

### Phase 2 — Auth (`goth`), RBAC & Media Storage (Cloudflare R2)
1. Configure `goth` Google provider (`/api/auth/google`, `/api/auth/google/callback`, `/api/auth/me`, `/api/auth/logout`) assigning `role = 'USER'` by default, plus `RequireRole('MERCHANT' | 'ADMIN')` middleware checking `session_version` & `is_banned`.
2. Add Merchant application endpoint (`POST /api/merchants/apply`) and Admin moderation/approval endpoints (`GET/POST /api/admin/merchants/:id/approve|suspend`).
3. Wire R2 presigned upload endpoints (`POST /api/media/avatar/presign` for `User`, `POST /api/merchant/media/presign` for approved `Merchant` / `Admin`) with MIME + size validation and public CDN URL resolution.

### Phase 3 — Multi-Merchant Catalog & Wishlist
1. Implement `GET /api/products`, `GET /api/products/:slug` (aggregating active `offers` ranked by lowest price / verified `Merchant` score + live `available_count`), `User` wishlist endpoints (`GET/POST/DELETE /api/wishlist`), and `Merchant` offer + bulk encrypted key upload endpoints (`POST /api/merchant/offers`, `POST /api/merchant/offers/:id/keys`).
2. Optimize Postgres catalog/filter queries with proper composite indexes directly (deferring `go-redis` caching until traffic metrics justify adding a cache layer).
3. Replace empty placeholders in `frontend/src/context/AppContext.tsx` with typed `fetch` hooks + loading skeletons, and add **Merchant Dashboard** (`/merchant/*`) & **Admin Console** (`/admin/*`) views gated cleanly by role.

### Phase 4 — MoR Checkout, Atomic Key Allocation, Merchant Ledger & Admin Moderation
1. Implement `POST /api/orders/checkout` with `Idempotency-Key`, self-dealing guard (`item.merchant_id != user.merchant_id`), and `FOR UPDATE SKIP LOCKED` key reservation (`15 min` TTL) per `offer_id`.
2. Implement signed MoR webhook endpoint (`POST /api/webhooks/mor`) with HMAC verification, `webhook_events` deduplication, atomic key promotion (`RESERVED -> SOLD`), and `merchant_ledger` `SALE_PENDING` credit (14-day escrow holdback).
3. Wire `GET /api/orders` & `POST /api/orders/:id/keys/reveal` (strictly for the owning `User`) + `Admin` dispute/clawback/payout endpoints writing immutable `audit_logs`.

### Phase 5 — Production Hardening on Render
1. Deploy Static Site (`frontend/`) + Web Service (`backend/`) + Postgres + R2 bucket + daily `pg_dump` backup action.
2. End-to-end Playwright verification of Google Sign-In, Catalog load/skeletons, concurrent 2-user last-key race test, MoR webhook fulfillment, and Key Reveal.
