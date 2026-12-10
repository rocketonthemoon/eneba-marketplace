# Internship MVP Scope — Complete Buying Functionality (`User` Flow)

> **Goal:** Build the **complete end-to-end buying experience** for the internship: a `User` signs in with Google, browses/searches/filters digital products (`game`, `dlc`, `giftcard`, `egift`), manages wishlist & cart, checks out atomically in `EUR`, and accesses/reveals purchased keys in their Keys Library—while deferring the `Merchant` seller portal and `Admin` back-office UI.
> **References:** [`specs.md`](./specs.md) | [`Payment-provider.md`](./Payment-provider.md) | [`event-sourcing.md`](./event-sourcing.md)

---

## 1. Fixed Internship Stack & Constraints

- **Frontend:** React + TypeScript SPA (`frontend/`), Render Free Static Site.
- **Backend:** Go (`net/http` / `chi`, `pgx/v5`, `markbates/goth`), Render Free Web Service.
- **Database:** PostgreSQL (`db/migrations/`), Render Free Tier (with automated backup or local dev DB).
- **Storage:** Cloudflare R2 Free Tier (product cover images & optional user avatars).
- **Caching:** **Excluded** (direct indexed Postgres queries).
- **Payment Provider:** Sandbox / Test Adapter behind a `PaymentProvider` Go interface (**Stripe Test** or **Paysera Sandbox**) for demoing real checkout redirects and signed webhooks without production MoR/EMI underwriting blockers.
- **Locale Rules:** Locked to **Region: `Lithuania`**, **Currency: `EUR`** (stored as `int64` cents), **Languages: `English` | `Lithuanian`**.

---

## 2. Strictly In Scope (Build Completely)

### A. Authentication (`User` Role Only)
- Google OAuth via `markbates/goth` (`/api/auth/google`, `/api/auth/google/callback`, `/api/auth/me`, `/api/auth/logout`).
- Postgres-backed `sessions` table (`HttpOnly` cookie on custom domain or opaque token/bearer fallback for `*.onrender.com`).
- Guarded routes: require authenticated user before checkout, `/wishlist` sync, `/orders`, `/account`, `/settings`, and `/key-reveal`.

### B. Full Store Catalog, Product Details & Wishlist (`/`, `/store`, `/product/:slug`, `/wishlist`)
- Full digital catalog covering **`game`**, **`dlc`**, **`giftcard`**, and **`egift`** (`Lithuania` / `GLOBAL` regions, `EUR` pricing).
- Seeded catalog + cover images served from Cloudflare R2 (`products.cover_key`).
- Search, category/platform/price filtering, sorting (`popular`, `price-asc`, `price-desc`, etc.), activation guides, and **live `available_count`** queried directly from `digital_keys` (`status = 'AVAILABLE'`).
- Persistent **Wishlist** (`GET/POST/DELETE /api/wishlist`) synced to PostgreSQL (`wishlists`).
- Wire existing React skeleton loading states, network retry overlay, and `English` / `Lithuanian` switching (`Header`, `LocaleModal`).

### C. Cart & Atomic Checkout (`/cart`, `/checkout`)
- Cart item management with live stock check and real-time `EUR` cents validation before creating an order.
- Checkout requires an audited **EU 14-day Digital Withdrawal Waiver** checkbox (`waiver_accepted_at`) per [`Payment-provider.md`](./Payment-provider.md).
- `POST /api/orders/checkout`:
  - Requires `Idempotency-Key` (`UNIQUE (user_id, idempotency_key)`).
  - Deterministically locks rows (`ORDER BY product_id ASC`, `SELECT ... FOR UPDATE SKIP LOCKED`) and reserves keys (`status = 'RESERVED'`, `reserved_until = NOW() + 15m`).
  - Returns `409 OUT_OF_STOCK` cleanly if inventory is insufficient.
  - Creates sandbox checkout session and returns redirect `checkout_url`.
- `POST /api/webhooks/payment`:
  - Verifies provider HMAC signature and deduplicates via `webhook_events` (`ON CONFLICT DO NOTHING`).
  - Promotes `RESERVED -> SOLD` and marks order `COMPLETED` (with late-webhook replacement / `NEEDS_FULFILLMENT` safety fallback).
- 60-second background sweeper releases expired `RESERVED` keys back to `AVAILABLE`.

### D. Encrypted Key Vault, Orders & Buyer Account (`/key-reveal`, `/orders`, `/account`, `/settings`)
- Encrypt seeded product keys at rest using **AES-256-GCM** (`KEY_ENCRYPTION_SECRET`) + `HMAC-SHA256` `key_hash` uniqueness check.
- `GET /api/orders`: returns authenticated buyer's order history and purchased items.
- `POST /api/orders/:id/keys/reveal`: verifies ownership (`order.user_id == authUser.id`), decrypts key on demand, stamps `revealed_at`, and displays copyable activation code + activation steps.
- Minimal Buyer Account & Settings (`/account`, `/settings?tab=details`): profile display/edit (`full_name`, `username`) and `English` / `Lithuanian` preference persistence.

### E. Minimum CI & Engineering Quality
- SQL migrations (`db/migrations/001_init.sql`) + Go CLI seeder (`backend/cmd/seed/`) for products (games, DLCs, gift cards) & encrypted test keys.
- Root `AGENTS.md` + GitHub Actions `ci.yml` running `npm run build` (`frontend/`) and `go test -race ./...` (including a **concurrent 2-buyer last-key race test** and **duplicate webhook test**).

---

## 3. Out of Scope (Deferred Post-Internship)

To keep the internship deliverable focused on the **buying functionality** and cleanly finishable, **do not build**:
- **Multi-Vendor `Merchant` Selling Side:** Seller onboarding/KYC applications, `merchants` table, competing multi-seller `offers`, wholesale invoice uploads, `merchant_ledger`, 14-day escrow holdback, and SEPA payouts. *(Catalog items use seeded store inventory.)*
- **`Admin` Web Console:** Manage seed products and keys via `backend/cmd/seed/` + SQL migrations rather than building `/admin/*` UI screens.
- **Rewards & Closed-Loop Wallet Extras (`/enebium`, Wallet Top-ups, Cashback/Gift Card Balance):** Defer `Enebium`, cashback claiming/expiry crons, gift-card balance redemption ledger, and remove fiat "Add Funds" (`Payment-provider.md` ToS risk)—all purchases pay directly in `EUR` via checkout. *(Buying gift cards as catalog products remains in scope.)*
- **Support Tickets, Disputes, MFA & Login History:** Defer `Tickets`, TOTP 2FA, OAuth multi-provider linking, `login_history`, and email notification queues.
- **Caching (`go-redis`):** Deferred per [`specs.md`](./specs.md).

---

## 4. Trimmed MVP Database Schema (9 Tables)

Instead of the full 13+ table marketplace schema in `specs.md`, `db/migrations/001_init.sql` only needs:

1. **`users`**: `id`, `email` (unique), `username`, `full_name`, `avatar_url`, `language` (`'English' | 'Lithuanian'`), `created_at`
2. **`oauth_accounts`**: `provider`, `provider_user_id`, `user_id` (`PK (provider, provider_user_id)`)
3. **`sessions`**: `id` (hashed token PK), `user_id` (FK -> `users`), `expires_at`, `created_at`
4. **`products`**: `id`, `slug` (unique), `title`, `product_type` (`'game' | 'dlc' | 'giftcard' | 'egift'`), `platform`, `region` (`'Lithuania' | 'GLOBAL'`), `cover_key`, `price_cents` (`int64`), `original_price_cents`, `publisher`, `developer`, `release_date`, `description`, `activation_steps` (`jsonb`), `is_active`, `created_at`
5. **`digital_keys`**: `id`, `product_id` (FK -> `products`), `encrypted_code`, `key_hash` (unique per product), `status` (`'AVAILABLE' | 'RESERVED' | 'SOLD' | 'REVOKED'`), `reserved_order_id`, `reserved_until`, `revealed_at`, `sold_at`
6. **`orders`**: `id`, `order_number` (unique), `user_id`, `idempotency_key`, `currency` (`'EUR'`), `total_cents`, `provider_checkout_id`, `provider_transaction_id`, `status` (`'PENDING' | 'COMPLETED' | 'NEEDS_FULFILLMENT' | 'EXPIRED' | 'REFUNDED'`), `waiver_accepted_at`, `created_at` (`UNIQUE (user_id, idempotency_key)`)
7. **`order_items`**: `id`, `order_id`, `product_id`, `quantity`, `unit_price_cents`
8. **`wishlists`**: `(user_id, product_id)` primary key
9. **`webhook_events`**: `event_id` (PK), `provider`, `event_type`, `received_at`

---

## 5. Execution Milestones (4 Focused Steps)

1. **Milestone 1 — DB, Seed CLI & CI Foundation:** Create `001_init.sql` (9 tables), `backend/cmd/seed/` (seeds games, DLCs & gift cards + `AES-256-GCM` encrypted keys + R2 cover assets), Go `/healthz` + `/readyz`, `AGENTS.md`, and `ci.yml`.
2. **Milestone 2 — Auth, Catalog & Wishlist Wiring:** Implement `goth` Google login + Postgres `sessions`, `GET /api/products` / `GET /api/products/:slug`, and `/api/wishlist`; wire `AppContext.tsx`, `HomePage`, `StoreCatalogPage`, `ProductDetailPage`, and `WishlistPage` with loading/error states.
3. **Milestone 3 — Atomic Checkout & Payment Webhook:** Implement `POST /api/orders/checkout` (`FOR UPDATE SKIP LOCKED`, `Idempotency-Key`, EU waiver), sandbox `PaymentProvider` adapter (`Stripe Test` / `Paysera Sandbox`), `POST /api/webhooks/payment`, and 60s expiry sweeper; wire `CartPage` & `CheckoutPage`.
4. **Milestone 4 — Key Reveal, Buyer Portal, Race Tests & Render Deploy:** Implement `GET /api/orders`, `POST /api/orders/:id/keys/reveal`, and `/api/account` profile/language endpoints; wire `KeyRevealPage`, `OrdersKeysPage`, `AccountOverviewPage`, and `SettingsPage`; pass `go test -race` + Playwright E2E buying flow test and deploy to Render Free Tier.
