# PR #<number> — Raise all Yellow files to CodeScene Green Code Health

**Branch:** `refactor/codescene-code-health` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- Add CodeScene Code Health check instructions to `AGENTS.md`.
- Refactor all 14 Yellow (`< 9.0`) production files across backend (`backend/internal/platform/config/config.go`, `backend/internal/catalog/query.go`, `backend/internal/platform/storage/storage.go`, `backend/internal/auth/state.go`, `backend/cmd/seed/seed.go`, `backend/internal/catalog/catalog.go`) and frontend (`frontend/src/shared/layout/Header.tsx`, `frontend/src/features/cart/rules.ts`, `frontend/src/deferred/WalletPage.tsx`, `frontend/src/features/catalog/storeQuery.ts`, `frontend/src/shared/layout/PortalLayout.tsx`, `frontend/src/features/catalog/ProductDetailPage.tsx`, `frontend/src/features/catalog/StoreCatalogPage.tsx`, `frontend/src/features/auth/returnPath.ts`) to reach CodeScene Green (`>= 9.0`) without changing behavior or violating `specification/`.
- Refactor all 14 Yellow (`< 9.0`) backend test and test-helper files (`backend/internal/orders/checkout_test.go`, `backend/internal/account/account_test.go`, `backend/internal/orders/history_test.go`, `backend/internal/payment/paymenttest/contract.go`, `backend/internal/orders/fulfil_test.go`, `backend/internal/orders/reveal_test.go`, `backend/internal/platform/config/config_test.go`, `backend/cmd/api/main_test.go`, `backend/internal/auth/auth_test.go`, `backend/internal/catalog/catalog_test.go`, `backend/internal/wishlist/wishlist_test.go`, `backend/internal/platform/database/migrate/migrate_test.go`, `backend/internal/payment/webhook_test.go`, `backend/internal/platform/diag/diag_test.go`) to reach CodeScene Green (`>= 9.0`).
- Verify all changed files with CodeScene (`code_health_review`, `code_health_score`, `pre_commit_code_health_safeguard`) and run all pre-push checks (`go test -race ./...`, `golangci-lint`, `npm run lint`, `npx tsc --noEmit`, security reviews, `gitleaks`, `trivy`, `hadolint`, spec compliance).

## Why
Eliminate all Yellow (`< 9.0`) Code Health hotspots across production and test files while preserving exact specification behavior, test coverage, and security invariants.

## Choices
| Question | Decision |
|:--|:--|
| Scope of refactoring | All 28 Yellow files (14 production + 14 test/helper files) |
| Add CodeScene instructions to `AGENTS.md`? | Yes |

## Steps
- [x] Create branch `refactor/codescene-code-health` and save plan in `pr-plans/`
- [x] Add CodeScene workflow instructions to `AGENTS.md`
- [x] Load `specification/` rules and `.claude/skills/` + `code-security` skills
- [x] Refactor 6 backend production files to Green (`>= 9.0`)
- [x] Refactor 14 backend test & test-helper files to Green (`>= 9.0`)
- [x] Refactor 8 frontend production files to Green (`>= 9.0`)
- [x] Fix `TestOrder_RateLimitedPerUser` clock determinism (`orders.Config.Now`) and verify 20/20 Go packages against Podman Postgres 19
- [ ] Push PR, generate `changelogs/pr-<number>.html`, rename plan, and wait for CI green before merge

## Approval
- 2026-12-12: plan approved (all 28 files + `AGENTS.md` CodeScene instructions).
