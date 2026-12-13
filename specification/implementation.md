# Implementation Plan — MVP in Small PRs

## Why this document exists

The MVP ([scope.md](./scope.md)) is one buyer journey: **sign in → browse → buy → reveal key**. Building it in one go would make huge PRs that are hard to review and easy to break.

This plan splits the work into **19 small PRs** (plus one stretch goal). Each PR:

- does **one thing**, small enough to review in one sitting;
- traces back to **user stories** (`US-x.y`) and **edge cases** ([edge-cases.md](./edge-cases.md));
- starts with **tests first** (TDD, see [CLAUDE.md](../CLAUDE.md));
- leaves `main` **deployable** — nothing half-wired.

**How it is used:** when a PR starts, its detailed plan is written to `pr-plans/` (see [pr-plans/README.md](../pr-plans/README.md)) and approved first. This document is the roadmap; the `pr-plans/` file is the step-by-step plan.

**Deploy early:** PR 3 puts a "walking skeleton" (the thinnest end-to-end slice) on Render right after the platform exists. Same-origin cookies and the proxy chain are facts we can only learn from a real deploy (the Postgres version is known: Render offers 18), and the auth design depends on them ([system-design review](./reviews/system-design-review.md), H8).

---

## The PRs at a glance

The PRs follow the four milestones in [scope.md](./scope.md#milestones).

| # | Milestone | PR | User stories |
|:--|:--|:--|:--|
| 1 | Foundation | DB schema and migration runner | — |
| 2 | Foundation | Platform: config, DB pool, HTTP server, health | US-7.1 |
| 3 | Foundation | Walking-skeleton deploy to Render | US-7.1 |
| 4 | Foundation | Rate limiting | US-7.5 |
| 5 | Foundation | Keyvault and seed CLI | US-7.3 |
| 6 | Auth + Catalog | Auth backend | US-1.1–1.3 |
| 7 | Auth + Catalog | Catalog backend | US-2.1–2.6 |
| 8 | Auth + Catalog | Wishlist backend | US-3.1–3.3 |
| 9 | Auth + Catalog | Frontend: API client, sign-in, guarded routes | US-1.4, US-7.4 |
| 10 | Auth + Catalog | Frontend: catalog and wishlist on real data | US-2.x, US-3.x |
| 11 | Checkout | Payment adapters | — |
| 12 | Checkout | Checkout endpoint | US-4.3 |
| 13 | Checkout | Payment webhook and fulfilment | US-4.4 |
| 14 | Checkout | Expiry sweeper and housekeeping | US-4.5 |
| 15 | Checkout | Frontend: cart, checkout, return page | US-4.1, 4.2, 4.6 |
| 16 | Reveal + Account | Orders and key reveal backend | US-5.1–5.3 |
| 17 | Reveal + Account | Account backend | US-6.1–6.3 |
| 17b | Reveal + Account | Genre filter (catalog, store, home tiles) | US-2.3 |
| 18 | Reveal + Account | Frontend: orders, reveal, account, settings (18a orders and reveal, 18b account and settings, 18c language) | US-5.x, US-6.x |
| 19 | Deploy | Deploy automation and Playwright end-to-end test (19a code now, 19b live setup) | US-7.2 |
| S | Stretch | Nightly backup | — |

### Order of work

An arrow means "must be merged first". PRs on different branches of the graph can be built in parallel.

```mermaid
flowchart LR
    P1[1 Schema] --> P2[2 Platform]
    P2 --> P3[3 Skeleton deploy]
    P3 --> P4[4 Rate limit]
    P2 --> P5[5 Keyvault + seed]
    P3 --> P6[6 Auth]
    P5 --> P7[7 Catalog]
    P6 --> P8[8 Wishlist]
    P7 --> P8
    P6 --> P9[9 FE auth]
    P7 --> P10[10 FE catalog]
    P8 --> P10
    P9 --> P10
    P2 --> P11[11 Payment]
    P4 --> P12[12 Checkout]
    P5 --> P12
    P6 --> P12
    P11 --> P12
    P12 --> P13[13 Webhook]
    P13 --> P14[14 Sweeper]
    P10 --> P15[15 FE cart/checkout]
    P14 --> P15
    P16 --> P15
    P13 --> P16[16 Orders + reveal]
    P6 --> P17[17 Account]
    P15 --> P18a[18a FE orders/reveal]
    P16 --> P18a
    P17 --> P18b[18b FE account/settings]
    P10 --> P17b[17b Genre filter]
    P17b --> P18b
    P18a --> P18b
    P18b --> P18c[18c FE en/lt language]
    P18c --> P19[19 Deploy automation + e2e]
```

### Live services come last (decision of 2026-12-11)

**Why:** building features doesn't need the real Render, Google or Stripe accounts, and setting them up once, at the end, is less work than keeping them in step with every PR.

| Live service | Until it is set up | When it is set up (with PR 19b) |
|:--|:--|:--|
| Render (PR 3's runbook) | `TRUSTED_PROXY_HOPS` stays configurable and the temporary `/api/diag/*` endpoints stay. Postgres is already pinned to Render's major, 18 (2026-12-13) | **Done (2026-12-13):** checks run; hops `3` plus the store site as a relay (direct calls have fewer hops, [api-conventions.md §5](./api-conventions.md)); `/api/diag/*` removed |
| Google OAuth (PR 6) | Tests use a fake Google server (`httptest`) | **Done (2026-12-13).** Create the OAuth app; set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `OAUTH_CALLBACK_URL` |
| Stripe (PR 11) | Tests use a fake Stripe server and locally signed webhooks; local runs use `PAYMENT_PROVIDER=mock` | **Done (2026-12-13).** Create the account; set the keys and the webhook secret |
| Cloudflare R2 (PR 5) | Tests use a fake R2 server; local seeds without `R2_*` skip the covers | **Done (2026-12-13).** Create the bucket and an API token limited to it; set the `R2_*` variables. Also set `R2_PUBLIC_BASE_URL` to the bucket's public URL and add it to the CSP `img-src` (the API has required it since PR 7; until PR 19b any absolute URL lets it start); run the seed against production |

PRs whose checks need the live stack (PR 4's measured hops, PR 6's cookie result) are built and tested now; the live check is done with PR 19b.

---

## Rules for every PR

| Rule | Detail |
|:--|:--|
| Plan first | Write `pr-plans/<branch-name>.md`, get approval, then start |
| Tests first | Red → green → refactor. Postgres tests use the Testcontainers `dbtest` helper, never SQL mocks |
| Spec wins | If the code needs something the spec doesn't say, update the spec in the same PR (with approval) |
| No new dependencies without approval | Each PR lists the dependencies it adds; the `pr-plans/` file asks for approval |
| Frontend review fixes | Fixes from the frontend review (lazy routes, splitting `AppContext`, money in cents, typed IDs, timers) go into the frontend PR that touches that code — not a separate cleanup PR |
| Contracts | Request and response shapes come from [api-contracts.md](./api-contracts.md) |
| Done means | CI green, pre-push checks pass, changelog page written, screenshots for UI changes |

---

## Milestone 1 — Foundation

**Goal:** a running, deployed API with a real schema, seed data and safety middleware. No user-facing features yet.

### PR 1 — DB schema and migration runner

| | |
|:--|:--|
| **Goal** | Create the 9 MVP tables and a safe way to apply migrations |
| **Main files** | `db/migrations/001_init.sql`, `backend/cmd/api` (`api migrate` subcommand) |
| **Covers** | [ER/database-schema.md](./ER/database-schema.md) (every `CHECK`, the key state rule, the composite key → order line link, partial indexes), stock trigger ([search.md](./search.md)), [operations.md §2](./operations.md) |
| **Tests first** | Every table, constraint and index exists; illegal states are rejected (unknown status, `RESERVED` key without an order line, negative stock); `api migrate` is safe to run twice; two runners at once don't both migrate (advisory lock); an edited file fails its checksum |
| **Depends on** | — |
| **Done when** | The CI `migrations` job runs `api migrate` against a fresh Postgres |

### PR 2 — Platform: config, DB pool, HTTP server, health

| | |
|:--|:--|
| **Goal** | The shared plumbing every feature uses |
| **Main files** | `backend/internal/platform/{config,database,httpserver,health}`, `backend/cmd/api/main.go` |
| **Covers** | US-7.1; error format with `requestId` ([api-conventions.md §2](./api-conventions.md)); timeouts, body cap and graceful shutdown (§8); response headers (§9); `Origin` check (edge case 8.8); pool limits (8.2); config fails fast and refuses `mock` / non-TLS DB in production (6.3, [operations.md §1](./operations.md)); JSON logs ([operations.md §6](./operations.md)) |
| **Tests first** | Missing env variable → start-up error; `/healthz` 200; `/readyz` 503 without DB, 200 with it; cross-origin `POST` → `403 ORIGIN_NOT_ALLOWED`; panics, unknown routes and oversized bodies return the JSON error shape; a slow query is cut off by `statement_timeout` |
| **Depends on** | 1 |
| **Done when** | `go run ./cmd/api` serves health checks against local Postgres (since PR 3: `go run ./cmd/api -dir ../db/migrations` from `backend/`, as serving applies migrations first) |

### PR 3 — Walking-skeleton deploy to Render

| | |
|:--|:--|
| **Goal** | Prove the hosting assumptions on the real platform before features depend on them |
| **Main files** | Render config (static site + web service + Postgres), `backend/Dockerfile` or Render native build, SPA shell |
| **Covers** | [operations.md §3](./operations.md): auto-deploy off, health check on `/healthz`, the migrate step at startup (`api` runs it before serving), the two static-site rewrites and headers; [api-conventions.md §3](./api-conventions.md) same-origin cookies |
| **Checks on the live stack** | A test endpoint's `Set-Cookie` reaches the browser through the `/api/*` rewrite and comes back; the measured `X-Forwarded-For` chain sets `TRUSTED_PROXY_HOPS`; the Postgres major `eneba-db` shows is 18, already pinned everywhere ([ci.md](./ci.md), open decision 1). Steps: [deploy-runbook.md](./deploy-runbook.md) |
| **Temporary endpoints** | `GET /api/diag/cookie` and `GET /api/diag/forwarded` (`internal/platform/diag`) exist only for these checks. They echo only the caller's own request. They stayed until the runbook's checks were run, and were removed with PR 19b (see "Live services come last") |
| **Depends on** | 2 |
| **Done when** | The deployed SPA shell loads, `/healthz` and `/readyz` are green, and the cookie check passes — or the custom domain is promoted to an MVP requirement |

### PR 4 — Rate limiting

| | |
|:--|:--|
| **Goal** | Stop one client from overloading the API |
| **Main files** | `backend/internal/platform/httpserver` (middleware) |
| **Covers** | US-7.5, edge case 8.5, [api-conventions.md §5](./api-conventions.md) (limits table and client-IP rule) |
| **Tests first** | 61st request in a minute from one IP → `429 RATE_LIMITED` with `Retry-After`; a forged leftmost `X-Forwarded-For` entry doesn't change the bucket; per-user limiter ready for checkout and reveal (mounted in PRs 12 and 16); webhook and health routes are never limited |
| **Depends on** | 3 (merge order; the hops are measured later, with PR 19b) |
| **Done when** | Middleware is mounted on all `/api` routes |

### PR 5 — Keyvault and seed CLI

| | |
|:--|:--|
| **Goal** | Encrypt keys at rest and fill a dev database with realistic data |
| **Main files** | `backend/internal/keyvault`, `backend/cmd/seed`, `backend/internal/platform/storage` (R2) |
| **Covers** | US-7.3; the versioned ciphertext format with AAD ([ER](./ER/database-schema.md)), HMAC-SHA256 key hashing, rotation with `KEY_ENCRYPTION_SECRET_PREVIOUS` ([operations.md §1](./operations.md)); covers uploaded to R2 |
| **Tests first** | Encrypt → decrypt round trip; tampered ciphertext fails; a ciphertext moved to another key id or product fails; an old-version ciphertext decrypts with the previous secret; the same code gives the same hash; seed runs twice without duplicates and leaves `available_count` exact |
| **Depends on** | 2 |
| **Done when** | `go run ./cmd/seed` creates products, covers (when R2 is configured) and encrypted keys |

---

## Milestone 2 — Auth, Catalog, Wishlist

**Goal:** a user can sign in, browse real products and keep a wishlist.

### PR 6 — Auth backend

| | |
|:--|:--|
| **Goal** | Google sign-in with sessions stored in Postgres |
| **Main files** | `backend/internal/auth` |
| **Covers** | US-1.1–1.3; edge cases 1.1, 1.2, 1.5, 1.6; [api-conventions.md §3–4](./api-conventions.md) (PKCE, nonce, `email_verified`, no merging by email, `__Host-session`, 90-day cap, fresh session per sign-in, safe return path) |
| **Tests first** | Callback creates the user and session; state mismatch is rejected; unverified email is rejected; a new Google id with an existing email is refused; expired, over-90-day, version-bumped or banned sessions → 401; logout deletes the session; `return_to=//evil.example` falls back to `/` |
| **Depends on** | 3 (merge order; built against a fake Google, and the real callback URL and cookie check come with PR 19b) |
| **New dependencies** | `golang.org/x/oauth2` (replaces `goth`, decision of 2026-12-12: `goth` can't do PKCE, the nonce or the `email_verified` check that §4 requires) |
| **Done when** | `/api/auth/google`, the callback, `/api/auth/me` and logout work locally and on Render |

### PR 7 — Catalog backend

| | |
|:--|:--|
| **Goal** | List, search, filter, sort and page through products |
| **Main files** | `backend/internal/catalog` |
| **Covers** | US-2.1–2.6, [search.md](./search.md) (full-text and trigram search, autocomplete, integer relevance cursor, filter hash, `ids` without paging, custom plans); edge cases 2.1–2.6 |
| **Tests first** | Each filter and sort; typo fallback; long queries truncated; a cursor reused with other filters → 400; `ids` with 30 products returns all 30; `EXPLAIN` uses the expected index per sort; an inactive or unknown slug → 404 |
| **Depends on** | 5 (seed data for realistic tests) |
| **Done when** | `GET /api/products`, `/autocomplete` and `/:slug` match search.md and api-contracts.md |

### PR 8 — Wishlist backend

| | |
|:--|:--|
| **Goal** | Save and remove wishlist items per user |
| **Main files** | `backend/internal/wishlist` |
| **Covers** | US-3.1–3.3; edge cases 3.1, 3.3 |
| **Tests first** | Adding twice is safe; remove works; the 101st item → 400; inactive products are hidden; another user's wishlist is not visible |
| **Depends on** | 6, 7 |
| **Done when** | `GET/POST/DELETE /api/wishlist` work behind auth |

### PR 9 — Frontend: API client, sign-in, guarded routes

| | |
|:--|:--|
| **Goal** | The SPA talks to the real API and knows who is signed in |
| **Main files** | `frontend/src/shared/api`, `frontend/src/features/auth`, `frontend/src/app` |
| **Covers** | US-1.4, US-7.4 (cold-start banner, [api-conventions.md §6–7](./api-conventions.md), retry rules and 429 handling); edge cases 1.3, 1.4, 8.1 |
| **Review fixes** | Per-route lazy loading; split auth state out of `AppContext`; replace the `signedIn` boolean with a typed auth state |
| **Depends on** | 6 |
| **Done when** | Sign in and out work in the browser; guarded pages redirect; screenshots taken |

### PR 10 — Frontend: catalog and wishlist on real data

| | |
|:--|:--|
| **Goal** | Replace mock data with the API for Home, Store, Product Detail and Wishlist |
| **Main files** | `frontend/src/features/{catalog,wishlist}`, `frontend/src/shared/money` |
| **Covers** | US-2.x, US-3.x; skeleton loaders; edge cases 2.1, 2.6, 3.2 |
| **Review fixes** | Money in integer cents; derive tab state from the URL instead of effects; `loading="lazy"` on images; remove mock types for deferred features |
| **Depends on** | 7, 8, 9 |
| **Done when** | No catalog or wishlist mock data is left; screenshots taken |

---

## Milestone 3 — Checkout and Payment

**Goal:** a user can pay, and the system never double-sells a key or loses a payment.

### PR 11 — Payment adapters

| | |
|:--|:--|
| **Goal** | One `PaymentProvider` interface with a mock adapter (tests, local) and a Stripe Test adapter |
| **Main files** | `backend/internal/payment` |
| **Covers** | [Payment-provider.md](./Payment-provider.md); create session (card only, `client_reference_id`), **get session** and **expire session** for the sweeper; webhook signature check on raw bytes with a 5-minute tolerance for both adapters; 10 s timeout (edge case 5.12) |
| **Tests first** | Mock creates, reads and expires sessions and signs webhooks like Stripe; a bad or stale signature is rejected; a provider timeout returns an error |
| **Depends on** | 2 |
| **New dependencies** | Stripe Go SDK (needs approval in the PR plan) |
| **Done when** | Both adapters pass the same interface test suite |

### PR 12 — Checkout endpoint

| | |
|:--|:--|
| **Goal** | `POST /api/orders/checkout` with the two-transaction flow |
| **Main files** | `backend/internal/orders` |
| **Covers** | US-4.3, [orders.md §1–3](./orders.md); edge cases 4.1, 4.2, 4.5, 5.1, 5.2, 5.7e, 5.8a, 5.9, 5.10, 5.11, 5.12 |
| **Tests first** | **Two buyers, one key → exactly one wins** (critical, [ci.md](./ci.md)); same idempotency key → same order; two parallel first requests → one order, no 500; same key + different cart → `422 IDEMPOTENCY_KEY_REUSED`; missing waiver → `400 WAIVER_REQUIRED`; changed price → `409 PRICE_CHANGED`; unknown or inactive product → `404 PRODUCT_NOT_FOUND`; third pending order → `409 PENDING_ORDER_LIMIT`; 51 lines → 400; provider down → order expired and keys released |
| **Depends on** | 4, 5, 6, 11 |
| **Done when** | Checkout returns a mock checkout URL and reserves keys for 15 min |

### PR 13 — Payment webhook and fulfilment

| | |
|:--|:--|
| **Goal** | Turn a payment into sold keys, safely and only once |
| **Main files** | `backend/internal/payment` (webhook), `backend/internal/orders` (fulfilment) |
| **Covers** | US-4.4, [orders.md §4–5](./orders.md) (event table, matching by `client_reference_id`, payload storage, payment evidence, guarded transitions); edge cases 5.4–5.7c |
| **Tests first** | **Invalid HMAC → `403 INVALID_SIGNATURE`, no DB writes**; **replayed webhook → fulfilled once**; a declined-card event changes nothing; wrong amount → `NEEDS_FULFILLMENT` with payment evidence saved; unknown order → 200 + alert; late webhook with no keys after 3 tries → `NEEDS_FULFILLMENT`; stock-counter invariant holds after every path |
| **Depends on** | 12 |
| **Done when** | The mock adapter's webhook completes an order end to end |

### PR 14 — Expiry sweeper and housekeeping

| | |
|:--|:--|
| **Goal** | Release abandoned reservations and catch payments whose webhook never came |
| **Main files** | `backend/internal/orders` (sweeper), `backend/cmd/api` (start-up wiring) |
| **Covers** | US-4.5, [orders.md §2, §4](./orders.md) (provider check, one transaction per order, startup run, advisory lock, session and webhook cleanup); edge cases 5.3, 5.7d |
| **Tests first** | Expired order with an open session → session expired at the provider, keys released; paid session with no webhook → `COMPLETED`; provider down → skipped, then expired after `expires_at + 32 min`; two sweepers at once → one runs; old sessions and webhook rows deleted |
| **Depends on** | 13 |
| **Done when** | An abandoned mock checkout frees its keys within a minute of expiry, including right after a restart |

### PR 15 — Frontend: cart, checkout, return page

| | |
|:--|:--|
| **Goal** | Cart, checkout with waiver, redirect to payment, and the return page that polls the order |
| **Main files** | `frontend/src/features/{cart,checkout}`; the dev mock payment page in `backend/internal/orders/mockpage.go` ([Payment-provider.md §4](./Payment-provider.md)) |
| **Covers** | US-4.1, 4.2, 4.6, [orders.md §6](./orders.md); edge cases 4.3, 4.4, 5.2, 5.7e, 5.8 |
| **Review fixes** | Validate cart data loaded from `localStorage`; clear timers; no side effects inside `setState` updaters |
| **Depends on** | 10, 14, 16 (the return page polls `GET /api/orders/:id`, so PR 16 is built first even though it sits in Milestone 4) |
| **Done when** | A full mock purchase works in the browser; screenshots taken |

---

## Milestone 4 — Key Reveal, Account, Deploy

**Goal:** buyers can see and reveal their keys, manage their profile, and deploys are automated and tested end to end.

### PR 16 — Orders and key reveal backend

| | |
|:--|:--|
| **Goal** | Order history, one order, and reveal of one order line's keys |
| **Main files** | `backend/internal/orders` |
| **Covers** | US-5.1–5.3, [orders.md §7](./orders.md); edge cases 6.1, 6.2, 6.2a, 6.4 |
| **Tests first** | **Another user's order → `404 ORDER_NOT_FOUND`** (IDOR); a non-completed order → `400 ORDER_NOT_COMPLETED`; `revealed_at` set only on the first reveal; 11th reveal in a minute → 429; responses carry `no-store`; decrypts every time, never caches plaintext, never logs it |
| **Depends on** | 13 |
| **Done when** | `GET /api/orders`, `GET /api/orders/:id` and `POST .../keys/reveal` work |

### PR 17 — Account backend

| | |
|:--|:--|
| **Goal** | View and edit profile, username and language |
| **Main files** | `backend/internal/account` |
| **Covers** | US-6.1–6.3; edge cases 7.1, 7.2 |
| **Tests first** | Username taken → `409 USERNAME_TAKEN` (the `lower(username)` index decides, no check-then-update; two buyers racing → one wins); capitals in the sent username → `400 VALIDATION_FAILED`; invalid username → `400 VALIDATION_FAILED`; language limited to `en` / `lt`; fields left out are unchanged |
| **Depends on** | 6 |
| **Done when** | `GET/PATCH /api/account` work behind auth |

### PR 17b — Genre filter

Added after PR 18a (user's choice): the home page genre tiles open real filtered store pages instead of linking nowhere.

| | |
|:--|:--|
| **Goal** | Products carry genres from one fixed list; the store filters by them |
| **Main files** | `db/migrations/003_genres.sql`, `backend/internal/catalog`, `backend/cmd/seed`, `frontend/src/features/catalog` |
| **Covers** | US-2.3, [search.md](./search.md) (`genre` parameter); edge case 2.4 |
| **Tests first** | A genre outside the list is refused by the database; one genre and several (any match); an unknown genre is ignored; a cursor reused with another genre filter → 400; `EXPLAIN` still uses the sort's index with a genre filter; the product page returns `genres` |
| **Depends on** | 7, 10 |
| **Done when** | `?genre=` filters the store, the home tiles and the product page link to it; screenshots taken |

### PR 18 — Frontend: orders, reveal, account, settings

Shipped as three PRs (user's choice), each with its own screenshots:

| | 18a — orders and reveal | 18b — account and settings | 18c — language |
|:--|:--|:--|:--|
| **Goal** | Orders page, key reveal and copy on real data | Account and settings on real data; home hero slides from the 10 most-bought products (`sort=popular`), swipeable (user's choice); static navigation out of `shared/mocks` | The en/lt dictionaries and the language switch across the MVP screens; the language in the URL, `/en/…` and `/lt/…` (user's choice) |
| **Main files** | `frontend/src/features/orders` | `frontend/src/features/account`, `features/catalog/HomePage.tsx` | `frontend/src/shared/i18n`, `app/routes.tsx` |
| **Covers** | US-5.x; edge cases 6.4, 6.5, 7.3 | US-6.1, US-6.2 | US-6.3; edge case 7.2 |
| **Review fixes** | `Order.status` covers every state from orders.md; branded order and product IDs | — | — |
| **Depends on** | 15, 16 | 17, 17b, 18a | 18b |
| **Done when** | Orders and reveal work in the browser; screenshots taken | No mock account or product data is left in the app (the deferred wallet and Enebium state stay, view-only); the extra Settings tabs (linked accounts, 2FA, notifications) are view-only behind `MaintenanceZone` (user's choice); screenshots taken | Every MVP screen switches language at once and the choice is saved; a path without `/en` or `/lt` gets one; `AppContext` no longer holds the language; screenshots taken |

### PR 19 — Deploy automation and Playwright end-to-end test

| | |
|:--|:--|
| **Goal** | Deploy only green `main`, and prove the full journey works |
| **Main files** | `.github/workflows/deploy.yml`, `frontend/e2e/` |
| **Covers** | US-7.2, [operations.md §3, §6](./operations.md) (deploy hooks, `/readyz` polling, uptime monitor, alerts as log lines), [ci.md §3–4](./ci.md) (Playwright; Hadolint is already in PR 3) |
| **Tests first** | Playwright: sign in → browse → checkout (mock) → reveal key, against Testcontainers Postgres |
| **Depends on** | 18a, 18b, 18c |
| **New dependencies** | `@playwright/test`, `testcontainers` (Node), dev only (approved 2026-12-13). No Sentry: dropped on 2026-12-13 because it needs a subscription ([operations.md §6](./operations.md)) |
| **Split (2026-12-13)** | **19a:** the e2e test, the `e2e` CI job and `deploy.yml`, which skips until its secrets exist. **19b:** once the user has set up Render, Google, Stripe and R2: the hook secrets, the runbook's live checks (which added the relay-aware client IP, `TRUSTED_RELAY_*`, the `render.yaml` cache-header order and the removal of `/api/diag/*`) and the "Live services come last" table above |
| **Done when** | 19a: the `e2e` CI job is green and `deploy.yml` skips cleanly. 19b: `main` deploys through `deploy.yml` |

### Stretch — Nightly backup

`backup.yml` dumps Postgres with a read-only role, encrypts it and uploads it to a private R2 bucket every night, with one tested restore ([operations.md §4](./operations.md)). Only if time allows; required before real buyers.

---

## Limits of this plan and when to change it

| Limit | Why it is fine now | When to change |
|:--|:--|:--|
| PRs are mostly sequential | One or two developers; the graph above still allows some parallel work | With a bigger team, split by milestone and build frontend and backend PRs in parallel against [api-contracts.md](./api-contracts.md) |
| Frontend has no test runner | Adding Vitest is a new dependency ([CLAUDE.md](../CLAUDE.md)); logic stays in small pure functions | Propose Vitest in PR 9 or 10 if frontend logic grows |
| Stripe Test only | The MVP never takes real money | Before launch, revisit [Payment-provider.md](./Payment-provider.md) |
| One plan for the MVP only | Deferred features (merchants, admin, GDPR erasure) are designed but not scheduled | After PR 19b, write a second plan for the post-MVP phase ([specs.md §8](./specs.md)) |
