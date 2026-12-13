# Project Structure

How the repository, backend, and frontend are organized — and the rules that keep them that way.

**Related docs:** [specs.md](./specs.md) · [scope.md](./scope.md) · [General.md](./General.md) · [skills.md](./skills.md)

---

## Why this matters

If code is grouped by *technical layer* (all handlers in one folder, all services in another), one feature like "wishlist" gets spread across five folders. Changing it means hunting through all of them, and in Go, layer folders that import each other quickly cause **circular imports** (Go refuses to compile when package A imports B and B imports A).

So we group by **feature** instead:

- **Same feature → same folder.** Everything about the wishlist lives in `wishlist/`, on both the backend and the frontend.
- **Shared code is the exception, not the default.** It lives in a clearly named place, never in a grab-bag like `utils/`.
- **The same feature names are used everywhere** — backend package, frontend folder, user story file, UML diagram.

| Feature | User stories | Backend package | Frontend folder |
|:--|:--|:--|:--|
| Authentication | [01-auth.md](./userstories/01-auth.md) | `internal/auth` | `features/auth` |
| Catalog & search | [02-catalog.md](./userstories/02-catalog.md) | `internal/catalog` | `features/catalog` |
| Wishlist | [03-wishlist.md](./userstories/03-wishlist.md) | `internal/wishlist` | `features/wishlist` |
| Cart | [04-cart-checkout.md](./userstories/04-cart-checkout.md) US-4.1–4.2 | — (cart is client-side for MVP) | `features/cart` |
| Checkout & orders | [04-cart-checkout.md](./userstories/04-cart-checkout.md) US-4.3–4.6, [05-key-reveal.md](./userstories/05-key-reveal.md) | `internal/orders` | `features/checkout`, `features/orders` |
| Payments | [04-cart-checkout.md](./userstories/04-cart-checkout.md) US-4.4 | `internal/payment` | — (backend only) |
| Account | [06-account.md](./userstories/06-account.md) | `internal/account` | `features/account` |
| Infrastructure | [07-infrastructure.md](./userstories/07-infrastructure.md) | `internal/platform/*` | `shared/*` |

---

## 1. Repository root

One repository, three deployable or runnable parts (backend, frontend, database migrations) plus docs.

```text
eneba-marketplace/
├── backend/              # Go module — the API server and the seed CLI
├── frontend/             # React + TypeScript SPA (Vite)
├── db/
│   ├── migrations/       # 001_init.sql, 002_search.sql, ... (applied in order)
│   └── seeds/            # SQL-only seed data, e.g. the admin account
├── specification/        # Source of truth: specs, user stories, ER
│   └── UML/              # Activity + sequence diagrams derived from the specs
├── changelogs/           # index.html + one pr-<number>.html page per pull request
├── scripts/              # seed.sh + seed.ps1: run cmd/seed with values from .env.prod (operations.md §4)
├── .claude/
│   └── skills/           # Claude Code skills, vendored and pinned (see skills.md)
├── .github/
│   ├── workflows/        # ci.yml, codeql.yml now; deploy.yml, backup.yml later (see ci.md)
│   └── dependabot.yml    # weekly dependency update PRs
├── compose.yaml          # local stack: Postgres 18 + internal backend + frontend Nginx (:5173)
├── render.yaml           # Render Blueprint: API, static site, Postgres (deploy-runbook.md)
├── .dockerignore         # allowlist: only backend/, db/migrations/ and frontend/ source reach image builds
├── .env.example          # local defaults for Compose + backend (env var table: operations.md)
├── .gitleaks.toml        # Gitleaks: default rules + one allowlisted skill example (skills.md §5)
├── skills-lock.json      # exact commit of every installed skill
├── AGENTS.md
└── CLAUDE.md
```

**Why `db/` sits at the root, not inside `backend/`:** migrations describe the database, not the Go code. CI applies them to a fresh Postgres on their own (specs.md §7), and `sqlc` reads them as its schema. Keeping them outside `backend/` makes that independence obvious.

---

## 2. Backend (Go)

### 2.1 Layout

```text
backend/
├── go.mod                       # module github.com/rocketonthemoon/eneba-marketplace/backend
├── go.sum
├── Dockerfile                   # multi-stage; distroless image with the api binary + db/migrations (built from the repo root)
├── sqlc.yaml                    # (to create) one entry per feature package (see 2.4)
├── cmd/
│   ├── api/
│   │   └── main.go              # thin: load config, apply pending migrations, open DB, wire features, start server + sweeper; `api migrate` subcommand (operations.md §2)
│   └── seed/
│       ├── main.go              # go run ./cmd/seed (US-7.3): config, R2 client, DB connection
│       ├── seed.go              # inserts in one transaction, then the available_count repair
│       ├── data.go              # the sample catalog, fixed ids and fake key codes
│       ├── cover.go             # embedded Steam art for games/DLC; placeholder PNGs for gift cards
│       └── covers/              # <slug>.jpg Steam store art, committed (covers/README.md)
└── internal/
    ├── auth/                    # Google OAuth, sessions, "who is calling?" middleware
    ├── catalog/                 # product list, search, autocomplete, product detail
    ├── wishlist/                # add / remove / list
    ├── orders/                  # checkout, order history, key reveal, fulfillment, order expiry sweeper
    ├── payment/                 # provider interface + adapters, webhook endpoint
    ├── account/                 # profile + language
    ├── keyvault/                # AES-256-GCM encrypt/decrypt, HMAC-SHA256 key hashing
    └── platform/                # cross-cutting infrastructure, not business logic
        ├── config/              # reads env vars, fails fast if any are missing
        ├── database/            # pgxpool setup, transaction helper
        │   └── dbtest/          # test helper: Testcontainers Postgres, one migrated DB per test
        ├── httpserver/          # router, Origin (CSRF) check, rate limit, request ID, error-code responses
        ├── health/              # /healthz, /readyz
        ├── diag/                # TEMPORARY (roadmap PR 3 → removed after the live Render checks, with PR 19b): live-stack cookie and X-Forwarded-For checks
        └── storage/             # Cloudflare R2 client (covers for the seed CLI)
```

`internal/` is enforced by the Go compiler: nothing outside this module can import it. That is exactly what we want for application code.

### 2.2 Inside one feature package

Every feature package uses the **same file names**, so you always know where to look.

```text
internal/wishlist/
├── handler.go        # HTTP: parse request, call service, write JSON / error code
├── service.go        # business rules — no HTTP, no SQL strings
├── store.go          # database access (wraps sqlc-generated code)
├── queries.sql       # the SQL for this feature, input to sqlc
├── db/               # sqlc output — generated, never edited by hand
├── routes.go         # func Routes(r chi.Router, ...) — mounts /api/wishlist
├── types.go          # request/response structs and domain types
└── wishlist_test.go  # tests live next to the code they test
```

| File | May import | Must not |
|:--|:--|:--|
| `handler.go` | `service.go`, `platform/httpserver` | Run SQL |
| `service.go` | `store.go`, other features' **exported interfaces** | Know about HTTP requests |
| `store.go` | `db/`, `platform/database` | Contain business rules |

**Example — adding a wishlist item end to end:**

```text
POST /api/wishlist  →  wishlist/handler.go   AddItem()     parses { productId }
                    →  wishlist/service.go   Add()         checks the product is active
                    →  wishlist/store.go     Insert()      INSERT ... ON CONFLICT DO NOTHING
                    ←  200 (edge case 3.1)
```

A small feature can start with fewer files (e.g. `account/` may not need `types.go` at first). Add files when there is code for them — don't create empty ones.

### 2.3 How features depend on each other

Go forbids circular imports, so the arrows below must only ever point one way.

```mermaid
flowchart TD
    main["cmd/api/main.go<br/>wires everything"]
    auth[auth]
    catalog[catalog]
    wishlist[wishlist]
    orders[orders]
    payment[payment]
    account[account]
    keyvault[keyvault]
    platform["platform/*"]

    main --> auth & catalog & wishlist & orders & payment & account
    wishlist --> auth
    wishlist -->|"reads products"| catalog
    orders --> auth
    orders --> keyvault
    orders -->|"uses PaymentProvider interface"| payment
    account --> auth
    auth & catalog & wishlist & orders & payment & account --> platform
```

**Rules:**

1. **Features never import each other's internals** — only exported types and interfaces.
2. **`platform/` never imports a feature.** It is the bottom layer.
3. **`keyvault/` depends on nothing but the standard library.** It is used by `orders` (reveal) and `cmd/seed` (encrypting test keys).
4. **When two features would need each other, the consumer defines a small interface and `main.go` connects them.**

**Worked example — payment ↔ orders.** Checkout (in `orders`) must *create* a payment session, and the webhook (in `payment`) must *fulfill* an order. Importing both ways would be a cycle. Instead:

```go
// internal/payment/provider.go — orders calls this
type PaymentProvider interface {
    CreateCheckoutSession(ctx context.Context, o CheckoutRequest) (CheckoutSession, error)
}

// internal/payment/webhook.go — payment calls this, but does NOT import orders
type Fulfiller interface {
    // s carries the paid amount, currency and payment id to check and store
    MarkPaid(ctx context.Context, tx pgx.Tx, orderID uuid.UUID, s CheckoutSession) error
    MarkFailed(ctx context.Context, tx pgx.Tx, orderID uuid.UUID) error
}

// cmd/api/main.go — the only place both are known
ordersSvc, err := orders.New(pool, orders.Config{
    Provider: provider, Vault: vault, CoverURL: catalogSvc.CoverURL, // orders never imports catalog
    FrontendOrigin: cfg.FrontendOrigin, TrustedProxyHops: cfg.TrustedProxyHops, Logger: logger,
})
payment.RegisterWebhook(rt, payment.WebhookDeps{Pool: pool, Provider: provider, Fulfiller: ordersSvc, Logger: logger})
```

`orders` → `payment` is the only direction. `payment` never knows `orders` exists.

### 2.4 Where things live — quick lookup

| I'm looking for… | It's in |
|:--|:--|
| The checkout transaction (`FOR UPDATE SKIP LOCKED`) | `internal/orders/checkout.go` (SQL inline, as in the other features) |
| The 60 s order expiry sweeper | `internal/orders/sweeper.go` (started from `cmd/api`) |
| Order history and one order | `internal/orders/history.go` |
| Key reveal (decrypt, `revealed_at`, audit line) | `internal/orders/reveal.go` |
| HMAC webhook verification + `webhook_events` dedup | `internal/payment/webhook.go` |
| Stripe Test / Mock adapters | `internal/payment/stripetest/`, `internal/payment/mock/` |
| Full-text + trigram search SQL | `internal/catalog/queries.sql` |
| Session check for protected routes | `internal/auth/middleware.go` |
| Idempotency-Key handling | `internal/orders/handler.go` (only checkout uses it) |
| Error codes like `OUT_OF_STOCK` | `platform/httpserver/errors.go` (shared list, mirrors [api-conventions.md §2](./api-conventions.md)) |
| Env var loading | `internal/platform/config/` |

**Which package owns which table:** see [ER/database-schema.md §6](./ER/database-schema.md). A package runs SQL only on its own tables; it reads other tables through that package's service.

**`sqlc` setup:** one `sqlc.yaml` with one block per feature. All blocks read the same schema (`../db/migrations`), and each block writes its own `db/` subfolder. Each feature therefore owns its queries, but they all check against the one real schema.

```yaml
version: "2"
sql:
  - schema: "../db/migrations"
    queries: "internal/catalog/queries.sql"
    engine: postgresql
    gen: { go: { package: "db", out: "internal/catalog/db", sql_package: "pgx/v5" } }
  - schema: "../db/migrations"
    queries: "internal/orders/queries.sql"
    engine: postgresql
    gen: { go: { package: "db", out: "internal/orders/db", sql_package: "pgx/v5" } }
  # ... one block per feature
```

### 2.5 Tests

- **Unit tests:** `*_test.go` next to the file under test.
- **Integration tests** (need a real Postgres — the last-key race, webhook dedup, invalid HMAC, expired/banned session from US-7.2): also next to the feature, e.g. `orders/checkout_race_test.go`. Each test gets its own migrated database from `dbtest.NewDatabase(t)`, which starts Postgres with **Testcontainers** ([ci.md §2.3](./ci.md)). Integration tests **never skip**: `go test -race ./...` runs everything, locally and in CI, and only needs Docker running.

---

## 3. Frontend (React + TypeScript)

### 3.1 Layout

```text
frontend/
├── index.html
├── Dockerfile                   # multi-stage; Node build -> unprivileged Nginx (:8080, /api proxy + SPA fallback)
├── nginx.conf                   # Nginx vhost: proxies /api/* to backend:8080, serves dist/ with cache headers
├── security-headers.conf        # security headers (CSP, HSTS, nosniff, Referrer-Policy) matching api-conventions.md §9
├── package.json
├── vite.config.ts
├── playwright.config.ts         # end-to-end test: Chromium, the production build via vite preview on :5173, global setup in e2e/
├── tsconfig.json
├── public/                      # fonts, static images served as-is
├── e2e/                         # Playwright: sign in → browse → checkout (mock) → reveal; global-setup.ts starts Postgres (Testcontainers), the API and the seed
└── src/
    ├── main.tsx                 # Vite entry — renders <App />
    ├── deferred/                # out-of-MVP prototype pages, kept for later
    ├── app/
    │   ├── App.tsx              # providers + router
    │   ├── routes.tsx           # every route in one list under /:lang (/en or /lt), lazy-loaded per feature, incl. guarded ones (api-conventions.md §6)
    │   └── providers.tsx        # router, app state, i18n, auth, wishlist and cart providers
    ├── features/
    │   ├── auth/                # LoginPage, RequireAuth, useAuth, /api/auth calls
    │   ├── catalog/             # HomePage, HeroStrip, navigation links, StorePage, ProductDetailPage, ProductCard, filters, autocomplete
    │   ├── wishlist/            # WishlistPage, WishlistHeart
    │   ├── cart/                # CartPage, cart state (client-side, merges by product_id)
    │   ├── checkout/            # CheckoutPage, ConfirmationPage, waiver checkbox, Idempotency-Key
    │   ├── orders/              # OrdersPage, RevealedKeys + Copy button, api, types, display rules
    │   └── account/             # AccountPage, SettingsPage (with the Language selector), profile rules, api
    ├── shared/
    │   ├── api/                 # fetch client: 20 s timeout, 401 handling, error codes (api-conventions.md)
    │   ├── ui/                  # Button, Badge, Skeleton, icons, NetworkOverlay, StatusModal, MaintenanceZone
    │   ├── layout/              # Header, Footer, CheckoutLayout, PortalLayout
    │   ├── session/             # who is signed in, as the shared layout reads it; features/auth provides it
    │   ├── cart/                # the cart as the header and product cards read it; features/cart provides it
    │   ├── i18n/                # en.ts, lt.ts, t(), I18nProvider, the language modal, /en and /lt routing (LangGate, router wrappers)
    │   ├── money/               # formatCents() — EUR from integer cents
    │   ├── types/               # types used by 2+ features (e.g. Product)
    │   └── state/               # AppContext: UI toggles, toasts and the deferred wallet and Enebium state
    └── styles/                  # tokens.css, globals.css
```

### 3.2 Inside one feature folder

```text
features/wishlist/
├── api.ts               # getWishlist(), addToWishlist(), removeFromWishlist()
├── useWishlist.ts       # hook: state + optimistic updates (US-3.1)
├── WishlistPage.tsx     # the /wishlist page
├── WishlistHeart.tsx    # heart button used on product cards and detail page
├── WishlistPage.test.tsx
├── types.ts
└── index.ts             # public API — the only file other folders may import
```

```ts
// features/wishlist/index.ts
export { WishlistPage } from './WishlistPage';
export { WishlistHeart } from './WishlistHeart';
export { useWishlist } from './useWishlist';
```

```ts
// ✅ features/catalog/ProductCard.tsx
import { WishlistHeart } from '@/features/wishlist';

// ❌ reaching into another feature's internals
import { WishlistHeart } from '@/features/wishlist/WishlistHeart';
```

Set up the `@/` path alias once in `tsconfig.json` and `vite.config.ts` so imports never look like `../../../shared/ui`. *(Set up in roadmap PR 9.)*

### 3.3 Import rules

```mermaid
flowchart TD
    app["app/<br/>routes + providers"]
    features["features/*<br/>auth, catalog, wishlist, cart,<br/>checkout, orders, account"]
    shared["shared/*<br/>api, ui, layout, session, i18n, money, types"]

    app --> features
    app --> shared
    features -->|"only via index.ts"| features
    features --> shared
```

1. **`shared/` never imports from `features/`.** If a "shared" component needs feature logic, it is not shared — move it into the feature. The one shape of exception is data the shared layout must *show*: `shared/session` declares who is signed in and `features/auth` provides it; `shared/cart` declares the cart the header badge and "Add to cart" button use and `features/cart` provides it. The arrow still points one way.
2. **Features import each other only through `index.ts`.**
3. **Something moves to `shared/` only when a second feature needs it.** Until then it stays in its feature.
4. **No `utils.ts` or `helpers/`.** Name the folder after what it does (`money/`, `i18n/`) — the same rule as the Go guide.

---

## 4. Moving the current frontend prototype

**Why:** the prototype was organized by type (`pages/`, `components/`, `context/`, `data/`). It has been moved file-for-file into the new layout. Nothing was deleted, and `npm run build` still passes.

### 4.1 What moved where (done)

| Was | Now |
|:--|:--|
| `App.tsx` | `app/App.tsx` |
| `context/AppContext.tsx` | `shared/state/AppContext.tsx` |
| `pages/AuthPage.tsx` | `features/auth/AuthPage.tsx` |
| `pages/HomePage.tsx`, `StoreCatalogPage.tsx`, `ProductDetailPage.tsx`, `components/catalog/ProductCard.tsx` | `features/catalog/` |
| `pages/WishlistPage.tsx` | `features/wishlist/WishlistPage.tsx` |
| `pages/CartCheckoutPages.tsx` | `features/checkout/CartCheckoutPages.tsx` |
| `pages/PortalPages.tsx` | `features/account/PortalPages.tsx`, then split (§4.2) |
| `pages/LoadingErrorPage.tsx`, `components/common/NetworkOverlay.tsx`, `components/icons/EnebaIcons.tsx` | `shared/ui/`. The loading-errors demo page and the network simulation were removed later (2026-12-13): the UI keeps no simulation |
| `components/common/LocaleModal.tsx` | `shared/i18n/LocaleModal.tsx` |
| `components/layout/*` | `shared/layout/` |
| `data/catalog.ts`, `data/categoryMenu.ts` | `shared/mocks/`, then (PR 18b) `features/catalog/navigation.ts` and `shared/layout/categoryMenu.ts`: static store links. The hard-coded hero slides were replaced by best-sellers from the API |
| `types/index.ts` | `shared/types/index.ts` |
| `pages/EnebiumPage.tsx` | `deferred/EnebiumPage.tsx` — out of MVP scope, kept for later |
| `weft/*` (design-tool screen exports), `ScreenViewer.tsx` | Removed — design exports were bloat and only fed a `/design-system` showcase page |

**Deferred pages are view-only.** The Enebium page, the signed-in Wallet view, the account overview's balance card and the Linked accounts, Security and Notifications tabs of Settings still render, but their content is wrapped in `shared/ui/MaintenanceZone`. Any click, key press, or focus inside it is blocked and shows an "under maintenance" warning. The warning reuses `shared/ui/StatusModal`, the same design as the network-error modal. The header, footer, and side menu keep working. **This is temporary:** when a deferred feature is actually built, remove its `MaintenanceZone` wrapper (and `MaintenanceZone` itself once no page uses it).

`features/cart/`, `features/orders/`, `shared/api/` and `shared/money/` started empty (`.gitkeep`) and are filled in as their code is written.

### 4.2 Still to do (when each feature is built)

These are **splits**, not moves. They change code, so they happen feature by feature:

| File | Split into |
|:--|:--|
| Each feature | Add its `index.ts` public API and switch imports to it |

**Done:** `features/checkout/CartCheckoutPages.tsx` was split in PR 15 into `features/cart/CartPage.tsx`, `features/checkout/CheckoutPage.tsx` + `ConfirmationPage.tsx`, and `features/orders/KeyRevealPage.tsx` (the prototype reveal page). The prototype cart left `AppContext`.

**Done:** PR 18a replaced the prototype orders page in `PortalPages.tsx` with `features/orders/OrdersPage.tsx` on the real API, and turned `KeyRevealPage.tsx` into `RevealedKeys.tsx`. `/key-reveal` now redirects to `/orders`.

**Done:** PR 18c moved the language out of `AppContext` into `shared/i18n`: it lives in the URL (`/en/…`, `/lt/…`) and on the account. What is left in `AppContext` is the deferred wallet and Enebium state, the toasts and the UI toggles.

**Done:** PR 18b split `PortalPages.tsx`: `features/account/AccountPage.tsx` (overview) and `SettingsPage.tsx` on `GET`/`PATCH /api/account`, and the Wallet page moved to `deferred/WalletPage.tsx`. `shared/mocks/` is gone (see the table above).

**Temporary exception:** `shared/state/` still holds the UI toggles, the toasts and the deferred wallet and Enebium state. It stays until the deferred wallet and Enebium pages are built or removed.

---

## 5. Limits and upgrade path

This layout is sized for the MVP (one API binary, one SPA, ~7 features). Here's what to change when that stops fitting:

| Signal | What to do |
|:--|:--|
| A feature package passes ~1,500 lines or mixes clearly separate jobs | Split it into sub-packages, e.g. `orders/checkout`, `orders/reveal`, keeping `orders/` as the public face |
| The sweeper (or future cashback/escrow jobs) slows the API or needs its own schedule | Add `cmd/worker/main.go` and run jobs there; the job code itself does not move |
| Merchant and admin flows start (deferred in scope.md) | Add `internal/merchant`, `internal/admin` and `features/merchant`, `features/admin` — same file conventions, role-gated routes |
| A real payment provider replaces Stripe Test | Add an adapter folder under `internal/payment/` (e.g. `paysera/`); nothing outside `payment` changes because callers use the `PaymentProvider` interface |
| The SPA bundle gets slow to load | Lazy-load each feature's pages in `app/routes.tsx` (`React.lazy`) — the feature-folder layout makes each one a natural chunk |
| Two frontends appear (e.g. a separate admin app) | Move `frontend/src/shared` into a workspace package and keep one app per folder |
