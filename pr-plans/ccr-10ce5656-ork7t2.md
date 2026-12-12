# PR #<number> — Catalog backend (roadmap PR 7)

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- `db/migrations/002_search.sql`: `pg_trgm`, the generated `search_vector` column, the two text-search indexes and one partial index per sort, exactly as [search.md](../specification/search.md) "Indexes needed" lists them.
- `backend/internal/platform/database/pool.go`: the pool sets `plan_cache_mode = force_custom_plan` (search.md "Query plans for the catch-all filter").
- `backend/internal/platform/config`: read `R2_PUBLIC_BASE_URL` (operations.md §1 says the backend needs it). It must be an absolute http(s) URL, and https in production. Used to build `coverUrl` from `cover_key`.
- `backend/internal/catalog`:
  - `GET /api/products`: filters, the 8 sorts with keyset cursors (one query shape per sort), the integer relevance rank, the filter hash in the cursor, `ids` without paging, and the typo fallback.
  - `GET /api/products/autocomplete`: word similarity, at most 5, `q` under 2 characters gives an empty list, `q` over 200 characters is truncated.
  - `GET /api/products/{slug}`: detail, `404 PRODUCT_NOT_FOUND` for unknown or inactive slugs.
- `cmd/api/main.go` wires the catalog routes. `cmd/seed` uses the catalog's platform list, so there is one list.
- `.env.example`, `render.yaml`, test env helpers: `R2_PUBLIC_BASE_URL`.
- Specs: only clarifications where the code had to pick a reading (see Choices).

## Why
Buyers need to browse, search and open products (US-2.1–2.6); every later frontend PR reads these endpoints.

## Choices
| Question | Decision |
|:--|:--|
| New dependency? | None. pgx and the standard library only |
| Which allowed values for `platform`? | The seed's fixed list (Steam, PlayStation, Xbox, Nintendo, Other), moved to `catalog.Platforms` so the seed and the filter share it |
| What counts as malformed (400)? | A price that is not a whole number 0 or more, `per_page` that is not a whole number 1 or more, more than 50 `ids` or an id that is not a UUID, a cursor that doesn't decode or whose sort or filter hash doesn't match. Everything else (unknown enum values, unknown `sort`, odd `in_stock`) is ignored. `per_page` above 100 is lowered to 100 |
| Filter hash | First 8 bytes of SHA-256 over the normalised `q` and filters, hex. `per_page` is not part of it |
| Cursor | base64url JSON `{s, f, v, id}` as search.md says |
| `EXPLAIN` test | The test fills 5,000 generated products and turns off sequential scans for its connection, so the planner shows which index it would use at real sizes |
| `R2_PUBLIC_BASE_URL` | Required (operations.md §1 says "Yes"), no query, https in production. `.env.example` gets a placeholder so the API starts locally |
| Typo fallback finds fewer rows than full text | Keep the full-text rows: the fallback page replaces them only when it finds more (search.md now says so) |

## Steps
- [ ] Save this plan
- [ ] Tests first (red), then 002_search.sql, pool setting, config, catalog package, wiring (green)
- [ ] Checks: gofmt, tidy, vet, golangci-lint, `go test -race`, frontend lint + tsc, Gitleaks, Trivy, actionlint, Hadolint
- [ ] Security reviews (built-in and Sentry) and the spec-compliance review
- [ ] Push, open the PR, changelog, watch CI, merge

## Approval
- 2026-12-12: plan covered by the standing approval ("continue PRs one by one, then commit, watch and merge"). No new dependency and no spec divergence.
- 2026-12-12: added while working: the fallback rule above, UML catalog diagrams show the 400 paths, and the server test's rate-limit count changed because the catalog calls use the same bucket.
