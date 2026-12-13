# Eneba Marketplace

Digital marketplace MVP for discovering, purchasing, and revealing digital game keys, DLCs, gaming eCards, and eGift Cards.

- **Live App:** https://eneba-web-jpx2.onrender.com/en (also available in Lithuanian at https://eneba-web-jpx2.onrender.com/lt)
- **User Guide (PDF):** [docs/Eneba-Marketplace-User-Guide.pdf](./docs/Eneba-Marketplace-User-Guide.pdf)
- **Changelogs:** [changelogs/index.html](./changelogs/index.html)

---

## Scope

This project implements one complete buyer flow end-to-end (**sign in → browse → buy → reveal key**) on free-tier infrastructure, scoped to **Lithuania**, **EUR (€)**, and **English / Lithuanian**. See [specification/scope.md](./specification/scope.md) and [specification/General.md](./specification/General.md) for full details.

| Area | Included (Live) | Deferred / Out of Scope |
| :--- | :--- | :--- |
| **Auth** | Google OAuth 2.0 (PKCE) with PostgreSQL sessions and guarded buyer routes (`/wishlist`, `/cart`, `/checkout`, `/orders`, `/keys`, `/account`, `/settings`) preserving `?return_to=` | MFA/TOTP, multi-provider linking, login history |
| **Catalog & Search** | Home carousels, predictive header search, Store filters (type, platform, genre, region, in-stock, min/max EUR validation), 7 sort modes, `Load more` pagination, and Cloudflare R2 cover images | Multi-seller / merchant listings |
| **Wishlist & Cart** | Persistent wishlist (up to 50 items); server-validated cart (up to 50 items, max 10 per product) with live price & stock checks | Price-drop alerts, email notifications |
| **Checkout & Payment** | EU 14-day withdrawal waiver, idempotency key, atomic `FOR UPDATE SKIP LOCKED` key reservation (15 min TTL), Stripe Test Checkout, HMAC-signed webhook fulfillment, 60 s expiry sweeper | Real card processing, wallet top-ups, cashback, Enebium loyalty payouts |
| **Orders & Keys Library** | Separated **Orders** (`/orders`, purchase history & statuses) and **Keys library** (`/keys`, AES-256-GCM key decryption with `revealed_at` stamp and clipboard/selection copy) | Dispute flows, support tickets |
| **Account & Localization** | Profile editing (full name, username), persistent English/Lithuanian UI with 3-form Lithuanian plurals, dedicated 404 page, WCAG 2.2 AA accessibility, `320px` mobile reflow | Merchant & Admin portals, avatar uploads, Linked Accounts / Notifications tabs |

> **Note:** Deferred preview routes (`/en/wallet` and `/en/enebium`) remain inspectable behind a maintenance notice; interactive actions inside them show an *Under Maintenance* dialog.

---

## Tech Stack

- **Frontend:** React 19 + TypeScript (Vite SPA), served on Render Static Site
- **Backend:** Go (`net/http`, `pgx/v5`, `golang.org/x/oauth2`), served as a Docker web service on Render (`autoDeployTrigger: "off"`)
- **Database:** PostgreSQL 18 (Render Free)
- **Object Storage:** Cloudflare R2 (seeded product covers)
- **Payments:** Stripe Test Mode (plus mock adapter for automated tests)

---

## Repository Structure

```text
eneba-marketplace/
├── backend/              # Go API server, migrations runner, and seed CLI
├── frontend/             # React + TypeScript Vite SPA and Playwright e2e suite
├── db/
│   ├── migrations/       # SQL schema migrations
│   └── seeds/            # SQL seed data
├── docs/                 # End-user documentation (Eneba-Marketplace-User-Guide.pdf)
├── specification/        # Architecture, API contracts, ER schema, user stories, UML
├── changelogs/           # Per-PR changelogs and screenshots
├── pr-plans/             # Approved PR plans
├── scripts/              # Seed helper scripts (.sh / .ps1)
├── compose.yaml          # Local Postgres 18 + internal Go API + Nginx SPA (:5173)
├── render.yaml           # Render Blueprint (API container, static site, headers/rewrites)
├── AGENTS.md             # Agent rules and CodeScene workflow
└── CLAUDE.md             # Contributor & PR workflow guidelines
```

---

## Running Locally

Start PostgreSQL, the internal Go backend, and the frontend Nginx proxy with Docker or Podman Compose (see [compose.yaml](./compose.yaml)):

```bash
docker compose up -d --build
```

Open `http://localhost:5173`. To seed the local database:

```bash
cd backend && DATABASE_URL=postgres://eneba:eneba@localhost:5432/eneba?sslmode=disable go run ./cmd/seed
```

For local hot-reload development (`postgres` container + `go run` / `npm run dev`):

```bash
docker compose up -d postgres
```

> Render Free Tier cold start: If the live backend on Render has been idle for 15+ minutes, the initial API call automatically retries while the service wakes up.
