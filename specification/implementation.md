# Implementation Plan — MVP in Small PRs

## Why this document exists

The MVP ([scope.md](./scope.md)) is one buyer journey: **sign in → browse → buy → reveal key**. Building it in one go would make huge PRs that are hard to review and easy to break.

This plan splits the work into **17 small PRs** (plus one stretch goal). Each PR:

- does **one thing**, small enough to review in one sitting;
- traces back to **user stories** (`US-x.y`) and **edge cases** ([edge-cases.md](./edge-cases.md));
- starts with **tests first** (TDD, see [CLAUDE.md](../CLAUDE.md));
- leaves `main` **deployable** — nothing half-wired.

**How it is used:** when a PR starts, its detailed plan is written to `pr-plans/` (see [pr-plans/README.md](../pr-plans/README.md)) and approved first. This document is the roadmap; the `pr-plans/` file is the step-by-step plan.

---

## The PRs at a glance

The PRs follow the four milestones in [scope.md](./scope.md#milestones).

| # | Milestone | PR | User stories |
|:--|:--|:--|:--|
| 1 | Foundation | DB schema and migration runner | — |
| 2 | Foundation | Platform: config, DB pool, HTTP server, health | US-7.1 |
| 3 | Foundation | Rate limiting | US-7.5 |
| 4 | Foundation | Keyvault and seed CLI | US-7.3 |
| 5 | Auth + Catalog | Auth backend | US-1.1–1.3 |
| 6 | Auth + Catalog | Catalog backend | US-2.1–2.6 |
| 7 | Auth + Catalog | Wishlist backend | US-3.1–3.3 |
| 8 | Auth + Catalog | Frontend: API client, sign-in, guarded routes | US-1.4, US-7.4 |
| 9 | Auth + Catalog | Frontend: catalog and wishlist on real data | US-2.x, US-3.x |
| 10 | Checkout | Payment adapters | — |
| 11 | Checkout | Checkout endpoint | US-4.3 |
| 12 | Checkout | Payment webhook and expiry sweeper | US-4.4, US-4.5 |
| 13 | Checkout | Frontend: cart, checkout, return page | US-4.1, 4.2, 4.6 |
| 14 | Reveal + Account | Orders and key reveal backend | US-5.1–5.3 |
| 15 | Reveal + Account | Account backend | US-6.1–6.3 |
| 16 | Reveal + Account | Frontend: orders, reveal, account, settings | US-5.x, US-6.x |
| 17 | Deploy | Render deploy and Playwright end-to-end test | US-7.2 |
| S | Stretch | Nightly backup | — |

### Order of work

An arrow means "must be merged first". PRs on different branches of the graph can be built in parallel.

```mermaid
flowchart LR
    P1[1 Schema] --> P2[2 Platform]
    P2 --> P3[3 Rate limit]
    P2 --> P4[4 Keyvault + seed]
    P2 --> P5[5 Auth]
    P4 --> P6[6 Catalog]
    P5 --> P7[7 Wishlist]
    P6 --> P7
    P5 --> P8[8 FE auth]
    P6 --> P9[9 FE catalog]
    P7 --> P9
    P8 --> P9
    P2 --> P10[10 Payment]
    P4 --> P11[11 Checkout]
    P5 --> P11
    P10 --> P11
    P11 --> P12[12 Webhook + sweeper]
    P9 --> P13[13 FE cart/checkout]
    P12 --> P13
    P12 --> P14[14 Orders + reveal]
    P5 --> P15[15 Account]
    P13 --> P16[16 FE orders/account]
    P14 --> P16
    P15 --> P16
    P3 --> P17[17 Deploy + e2e]
    P16 --> P17
```

---

## Rules for every PR

| Rule | Detail |
|:--|:--|
| Plan first | Write `pr-plans/<branch-name>.md`, get approval, then start |
| Tests first | Red → green → refactor. Postgres tests use the Testcontainers `dbtest` helper, never SQL mocks |
| Spec wins | If the code needs something the spec doesn't say, update the spec in the same PR (with approval) |
| No new dependencies without approval | Each PR lists the dependencies it adds; the `pr-plans/` file asks for approval |
| Frontend review fixes | Fixes from the frontend review (lazy routes, splitting `AppContext`, money in cents, typed IDs, timers) go into the frontend PR that touches that code — not a separate cleanup PR |
| Done means | CI green, pre-push checks pass, changelog page written, screenshots for UI changes |

---

## Milestone 1 — Foundation

**Goal:** a running API with a real schema, seed data and safety middleware. No user-facing features yet.

### PR 1 — DB schema and migration runner

| | |
|:--|:--|
| **Goal** | Create the 9 MVP tables and a safe way to apply migrations |
| **Main files** | `db/migrations/001_init.sql`, `backend/cmd/api` (`api migrate` subcommand) |
| **Covers** | [ER/database-schema.md](./ER/database-schema.md), [search.md](./search.md) indexes and stock count, [operations.md §2](./operations.md) |
| **Tests first** | Every table, unique constraint and index exists; `api migrate` is safe to run twice; two runners at once don't both migrate (advisory lock) |
| **Depends on** | — |
| **Done when** | The CI `migrations` job applies the schema to a fresh Postgres |

### PR 2 — Platform: config, DB pool, HTTP server, health

| | |
|:--|:--|
| **Goal** | The shared plumbing every feature uses |
| **Main files** | `backend/internal/platform/{config,database,httpserver,health}`, `backend/cmd/api/main.go` |
| **Covers** | US-7.1; error format and request IDs ([api-conventions.md §2](./api-conventions.md)); `Origin` check (edge case 8.8); pool limits (8.2); config fails fast when a variable is missing (6.3); graceful shutdown |
| **Tests first** | Missing env variable → start-up error; `/healthz` 200; `/readyz` 503 without DB, 200 with it; cross-origin `POST` → `403 ORIGIN_NOT_ALLOWED`; errors use the standard JSON shape |
| **Depends on** | 1 |
| **Done when** | `go run ./cmd/api` serves health checks against local Postgres |

### PR 3 — Rate limiting

| | |
|:--|:--|
| **Goal** | Stop one client from overloading the API |
| **Main files** | `backend/internal/platform/httpserver` (middleware) |
| **Covers** | US-7.5, edge case 8.5, [api-conventions.md §5](./api-conventions.md) |
| **Tests first** | 61st request in a minute from one IP → `429 RATE_LIMITED` with `Retry-After`; per-user limiter ready for checkout (10 / minute, mounted in PR 11); the webhook and health routes are never limited |
| **Depends on** | 2 |
| **Done when** | Middleware is mounted on all `/api` routes |

### PR 4 — Keyvault and seed CLI

| | |
|:--|:--|
| **Goal** | Encrypt keys at rest and fill a dev database with realistic data |
| **Main files** | `backend/internal/keyvault`, `backend/cmd/seed`, `backend/internal/platform/storage` (R2) |
| **Covers** | US-7.3; AES-256-GCM encryption and HMAC-SHA256 key hashing ([specs.md §5](./specs.md)); covers uploaded to R2 ([operations.md §5](./operations.md)) |
| **Tests first** | Encrypt → decrypt round trip; tampered ciphertext fails; the same code gives the same hash; seed runs twice without duplicates |
| **Depends on** | 2 |
| **Done when** | `go run ./cmd/seed` creates products, covers and encrypted keys |

---

## Milestone 2 — Auth, Catalog, Wishlist

**Goal:** a user can sign in, browse real products and keep a wishlist.

### PR 5 — Auth backend

| | |
|:--|:--|
| **Goal** | Google sign-in with sessions stored in Postgres |
| **Main files** | `backend/internal/auth` |
| **Covers** | US-1.1–1.3; edge cases 1.1, 1.2, 1.5, 1.6; banned users and `session_version` ([api-conventions.md §3](./api-conventions.md)) |
| **Tests first** | Callback creates the user and session; state mismatch is rejected; an expired session → 401; a banned user → 401; logout deletes the session |
| **Depends on** | 2 |
| **New dependencies** | `goth` (already in the locked stack, [scope.md](./scope.md)) |
| **Done when** | `/api/auth/google`, the callback, `/api/auth/me` and logout work locally |

### PR 6 — Catalog backend

| | |
|:--|:--|
| **Goal** | List, search, filter, sort and page through products |
| **Main files** | `backend/internal/catalog` |
| **Covers** | US-2.1–2.6, [search.md](./search.md) (full-text and trigram search, autocomplete); edge cases 2.1–2.6 |
| **Tests first** | Each filter and sort; typo fallback; long queries truncated; an inactive or unknown slug → 404; out-of-stock count is correct |
| **Depends on** | 4 (seed data for realistic tests) |
| **Done when** | `GET /api/products`, `/autocomplete` and `/:slug` match search.md |

### PR 7 — Wishlist backend

| | |
|:--|:--|
| **Goal** | Save and remove wishlist items per user |
| **Main files** | `backend/internal/wishlist` |
| **Covers** | US-3.1–3.3; edge cases 3.1, 3.3 |
| **Tests first** | Adding twice is safe; remove works; inactive products are hidden; another user's wishlist is not visible |
| **Depends on** | 5, 6 |
| **Done when** | `GET/POST/DELETE /api/wishlist` work behind auth |

### PR 8 — Frontend: API client, sign-in, guarded routes

| | |
|:--|:--|
| **Goal** | The SPA talks to the real API and knows who is signed in |
| **Main files** | `frontend/src/shared/api`, `frontend/src/features/auth`, `frontend/src/app` |
| **Covers** | US-1.4, US-7.4 (cold-start banner, [api-conventions.md §6–7](./api-conventions.md)); edge cases 1.3, 1.4, 8.1 |
| **Review fixes** | Per-route lazy loading; split auth state out of `AppContext`; replace the `signedIn` boolean with a typed auth state |
| **Depends on** | 5 |
| **Done when** | Sign in and out work in the browser; guarded pages redirect; screenshots taken |

### PR 9 — Frontend: catalog and wishlist on real data

| | |
|:--|:--|
| **Goal** | Replace mock data with the API for Home, Store, Product Detail and Wishlist |
| **Main files** | `frontend/src/features/{catalog,wishlist}`, `frontend/src/shared/money` |
| **Covers** | US-2.x, US-3.x; skeleton loaders; edge cases 2.1, 2.6, 3.2 |
| **Review fixes** | Money in integer cents; derive tab state from the URL instead of effects; `loading="lazy"` on images; remove mock types for deferred features |
| **Depends on** | 6, 7, 8 |
| **Done when** | No catalog or wishlist mock data is left; screenshots taken |

---

## Milestone 3 — Checkout and Payment

**Goal:** a user can pay, and the system never double-sells a key or loses a payment.

### PR 10 — Payment adapters

| | |
|:--|:--|
| **Goal** | One `PaymentProvider` interface with a mock adapter (tests, local) and a Stripe Test adapter |
| **Main files** | `backend/internal/payment` |
| **Covers** | [Payment-provider.md](./Payment-provider.md); HMAC verification for both adapters; 10 s timeout (edge case 5.12) |
| **Tests first** | Mock creates a session and signs webhooks; a bad signature is rejected; a provider timeout returns an error |
| **Depends on** | 2 |
| **New dependencies** | Stripe Go SDK (needs approval in the PR plan) |
| **Done when** | Both adapters pass the same interface test suite |

### PR 11 — Checkout endpoint

| | |
|:--|:--|
| **Goal** | `POST /api/orders/checkout` with the two-transaction flow |
| **Main files** | `backend/internal/orders` |
| **Covers** | US-4.3, [orders.md §1–3](./orders.md); edge cases 4.1, 4.2, 4.5, 5.1, 5.2, 5.8a, 5.9, 5.10, 5.11, 5.12 |
| **Tests first** | **Two buyers, one key → exactly one wins** (critical, [ci.md](./ci.md)); same idempotency key → same order; same key + different cart → `422 IDEMPOTENCY_KEY_REUSED`; missing waiver → `400 WAIVER_REQUIRED`; changed price → `409 PRICE_CHANGED`; provider down → order expired and keys released |
| **Depends on** | 4, 5, 10 |
| **Done when** | Checkout returns a mock checkout URL and reserves keys for 15 min |

### PR 12 — Payment webhook and expiry sweeper

| | |
|:--|:--|
| **Goal** | Turn a payment into sold keys, safely and only once; release abandoned reservations |
| **Main files** | `backend/internal/payment` (webhook), `backend/internal/orders` (fulfilment, sweeper) |
| **Covers** | US-4.4, US-4.5, [orders.md §4–5](./orders.md); edge cases 5.3–5.7c |
| **Tests first** | **Invalid HMAC → `403 INVALID_SIGNATURE`, no DB writes**; **replayed webhook → fulfilled once**; wrong amount → not fulfilled; late webhook with no keys left → `NEEDS_FULFILLMENT`; failure after success is ignored; sweeper expires orders and releases keys |
| **Depends on** | 11 |
| **Done when** | The mock adapter's webhook completes an order end to end |

### PR 13 — Frontend: cart, checkout, return page

| | |
|:--|:--|
| **Goal** | Cart, checkout with waiver, redirect to payment, and the return page that polls the order |
| **Main files** | `frontend/src/features/{cart,checkout}` |
| **Covers** | US-4.1, 4.2, 4.6, [orders.md §6](./orders.md); edge cases 4.3, 4.4, 5.2, 5.8 |
| **Review fixes** | Validate cart data loaded from `localStorage`; clear timers; no side effects inside `setState` updaters |
| **Depends on** | 9, 12 |
| **Done when** | A full mock purchase works in the browser; screenshots taken |

---

## Milestone 4 — Key Reveal, Account, Deploy

**Goal:** buyers can see and reveal their keys, manage their profile, and the app runs on Render.

### PR 14 — Orders and key reveal backend

| | |
|:--|:--|
| **Goal** | Order history, one order, and reveal of one order line's keys |
| **Main files** | `backend/internal/orders` |
| **Covers** | US-5.1–5.3, [orders.md §7](./orders.md); edge cases 6.1, 6.2, 6.4 |
| **Tests first** | **Another user's order → `404 ORDER_NOT_FOUND`** (IDOR); a non-completed order → `400 ORDER_NOT_COMPLETED`; `revealed_at` set only on the first reveal; decrypts every time, never caches plaintext |
| **Depends on** | 12 |
| **Done when** | `GET /api/orders`, `GET /api/orders/:id` and `POST .../keys/reveal` work |

### PR 15 — Account backend

| | |
|:--|:--|
| **Goal** | View and edit profile, username and language |
| **Main files** | `backend/internal/account` |
| **Covers** | US-6.1–6.3; edge cases 7.1, 7.2 |
| **Tests first** | Username taken (any letter case) → `409 USERNAME_TAKEN`; invalid username → `400 VALIDATION_FAILED`; language limited to `en` / `lt` |
| **Depends on** | 5 |
| **Done when** | `GET/PATCH /api/account` work behind auth |

### PR 16 — Frontend: orders, reveal, account, settings

| | |
|:--|:--|
| **Goal** | Orders page, key reveal and copy, account and language settings on real data |
| **Main files** | `frontend/src/features/{orders,account}`, `frontend/src/shared/i18n` |
| **Covers** | US-5.x, US-6.x; edge cases 6.5, 7.3 |
| **Review fixes** | `Order.status` covers every state from orders.md; branded order and product IDs |
| **Depends on** | 13, 14, 15 |
| **Done when** | No mock data is left in the app; screenshots taken |

### PR 17 — Render deploy and Playwright end-to-end test

| | |
|:--|:--|
| **Goal** | Ship to Render and prove the full journey works |
| **Main files** | `backend/Dockerfile` or Render native build, Render config, `.github/workflows/deploy.yml`, `frontend/e2e/` |
| **Covers** | US-7.2, [operations.md §3](./operations.md), [ci.md §3–4](./ci.md) (Playwright, Hadolint), static-site rewrites |
| **Tests first** | Playwright: sign in → browse → checkout (mock) → reveal key, against Testcontainers Postgres |
| **Depends on** | 3, 16 |
| **New dependencies** | `@playwright/test`, `testcontainers` (Node) — need approval in the PR plan |
| **Done when** | `main` deploys to Render and the `e2e` CI job is green |

### Stretch — Nightly backup

`backup.yml` dumps Postgres to R2 every night ([operations.md §4](./operations.md)). Only if time allows; required before real buyers.

---

## Limits of this plan and when to change it

| Limit | Why it is fine now | When to change |
|:--|:--|:--|
| PRs are mostly sequential | One or two developers; the graph above still allows some parallel work | With a bigger team, split by milestone and build frontend and backend PRs in parallel against agreed API shapes |
| Frontend has no test runner | Adding Vitest is a new dependency ([CLAUDE.md](../CLAUDE.md)); logic stays in small pure functions | Propose Vitest in PR 8 or 9 if frontend logic grows |
| Stripe Test only | The MVP never takes real money | Before launch, revisit [Payment-provider.md](./Payment-provider.md) |
| One plan for the MVP only | Deferred features (merchants, admin) are designed but not scheduled | After PR 17, write a second plan for the post-MVP phase ([specs.md §8](./specs.md)) |
