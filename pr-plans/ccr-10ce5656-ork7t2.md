# PR #<number> — Wishlist backend (roadmap PR 8)

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- `backend/internal/wishlist`, all behind the session check (`auth.Authenticate` + `RequireUser`):
  - `GET /api/wishlist` → `200 { "items": [{ "product": ProductSummary, "addedAt" }] }`, newest first, inactive products left out (edge case 3.3).
  - `POST /api/wishlist` `{ "productId" }` → `200 { "productId" }`, also when already there (edge case 3.1). Unknown or inactive product → `404 PRODUCT_NOT_FOUND`. A full wishlist (100 items) → `400 VALIDATION_FAILED`.
  - `DELETE /api/wishlist/{product_id}` → `204`, also when it was not there.
- `backend/internal/catalog`: two read methods for other packages, `IsActive(id)` and `ActiveSummaries(ids)`, so `wishlist` never reads `products` with its own SQL (database-schema.md §6, ownership).
- `cmd/api/main.go` wires the routes.
- Specs: only wording where the code had to pick a reading (see Choices).

## Why
US-3.1–3.3: buyers save products for later; the frontend wishlist page (PR 10) reads these endpoints.

## Choices
| Question | Decision |
|:--|:--|
| New dependency? | None |
| How `wishlist` gets product data | Through `catalog`'s service (ownership table), not a SQL join. Two short queries: wishlist rows, then active summaries by id |
| Two adds racing at 99 items | A per-user advisory lock in the add transaction, so the limit holds exactly |
| What counts toward 100 | Every row, including products deactivated since. Re-adding a saved product that is still active is `200`, even when full; a deactivated one is `404` like any inactive product |
| Error details | Malformed `productId` → `details.fields: [{ "field": "productId", "reason": "format" }]` (api-conventions §2). Full wishlist → `details.limit: 100`, so the SPA can say why |
| Malformed `product_id` on DELETE | `400 VALIDATION_FAILED` |
| Tests and sessions | Tests use the real `auth` middleware with user and session rows inserted directly |

## Steps
- [ ] Save this plan
- [ ] Tests first (red), then the catalog read methods, the wishlist package and wiring (green)
- [ ] Checks: gofmt, tidy, vet, golangci-lint, `go test -race`, frontend lint + tsc, Gitleaks, Trivy, actionlint, Hadolint
- [ ] Security reviews (built-in and Sentry) and the spec-compliance review
- [ ] Push, open the PR, changelog, watch CI, merge

## Approval
- 2026-12-12: plan covered by the standing approval ("always continue": PRs one by one, then commit, watch and merge). No new dependency and no spec divergence.
- 2026-12-12: review follow-ups: `details.fields` uses the `{field, reason}` objects of api-conventions §2; project-structure.md draws `wishlist → catalog`; api-contracts lists the DELETE 400; the add sequence diagram shows the 404 and 400 paths.
