# PR #TBD — Backend Security, Concurrency & Reliability Hardening

**Branch:** `fix/backend-security-hardening` · **Changelog:** *(added when PR opens)*

## What
- Harden production config validation (`backend/internal/platform/config/config.go`, `seed.go`): require `https` on `FRONTEND_ORIGIN`, reject `.env.example` placeholder secrets (`PAYMENT_WEBHOOK_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `KEY_ENCRYPTION_SECRET_PREVIOUS`), reject bare `"sk_test_"` / `"rk_test_"`, and bound `RATE_LIMIT_PER_MINUTE` (`<= 1_000_000`) so `time.Minute / perMinute` cannot truncate to `0`.
- Fix rate limiter & client IP hardening (`backend/internal/platform/httpserver/ratelimit.go`, `clientip.go`): cap `Limiter.tat` size and compact expired map buckets on sweep so Go heap cannot grow unboundedly, normalize IPv6 clients to `/64` prefix, and give `GET /api/orders/{id}` a `max(perMinute, 240)` IP bucket so per-user `120/min` governs polling.
- Fix concurrent checkout idempotency `409` race (`backend/internal/payment/stripetest/stripetest.go`, `backend/internal/orders/checkout.go`): map Stripe `409` idempotency-in-flight conflicts cleanly (`ErrSessionInProgress`) and coalesce concurrent same-order `openSession` calls so parallel retries do not expire an active order while the first session creation is still in flight.
- Fix sweeper connection pinning & graceful shutdown (`backend/internal/orders/sweeper.go`): short-circuit remaining Stripe checks in a batch on `ErrUnavailable` so `maxConns=10` isn't pinned for 100 consecutive timeouts, let in-flight sweeper order transitions finish on `SIGTERM` (`context.WithoutCancel`), and batch housekeeping deletes (`LIMIT 1000`).
- Set `Cache-Control: public, max-age=30` on `GET /api/products*` (`backend/internal/catalog/catalog.go`) per `api-conventions.md §9`.
- Route direct `pool` queries through `database.Acquire` (`orders/history.go`, `orders/reveal.go`, `orders/mockpage.go`, `catalog/reader.go`, `auth/auth.go`, `wishlist/wishlist.go`) so DB saturation answers `503 SERVICE_UNAVAILABLE` within 2s instead of `500` after 15s.
- Harden auth sign-in claims & banned-user session cleanup (`backend/internal/auth/store.go`, `auth.go`): validate Google `c.Picture` (`https://`) and sanitize `c.Name` length/format on insert, delete banned user's `sessions` rows and clear any existing `__Host-session` cookie on banned sign-in attempt per `api-conventions.md §3`.
- Fix `.env` parsing & non-URI DSN password redaction in `scripts/seed.sh` & `scripts/seed.ps1`.
- Write failing regression tests first (TDD) for each fix.

## Why
Addresses all High and Medium backend and script findings verified during the 3-subagent code security audit while leaving `diag` and `TRUSTED_PROXY_HOPS` live-runbook checks intact for `feat/live-setup-19b`.

## Choices
| Question | Decision |
|:--|:--|
| Scope & PR split | Option 2: Fix all High + Medium findings cleanly split into Backend+Scripts PR (this branch) and Frontend+CI/Config PR. |

## Steps
- [x] Save approved plan and branch from `main`
- [ ] Write failing tests for config, rate limiter, checkout 409, sweeper, catalog cache, pool acquire, and auth claim/ban fixes (TDD Red)
- [ ] Implement fixes across `backend/` and `scripts/` (TDD Green + Refactor)
- [ ] Run `gofmt`, `go vet`, `golangci-lint`, `go test -race ./...`, `gitleaks`, `trivy`, CodeScene, security review, and Spec Compliance Reviewer
- [ ] Open PR, monitor CI, and merge into `main`

## Approval
- 2026-12-13: User approved option 2 (all High + Medium fixes split into focused PRs).
