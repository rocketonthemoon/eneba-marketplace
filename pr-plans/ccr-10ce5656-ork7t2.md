# PR #<number> — Genre filter (roadmap PR 17b)

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- **Database:** migration `003_genres.sql` adds `products.genres text[] NOT NULL DEFAULT '{}'` with a CHECK that every value is in one fixed list: `action`, `adventure`, `indie`, `rpg`, `shooter`, `simulation`, `strategy`.
  - A product can have several genres. Gift cards have none.
  - No index at MVP size (search.md already says low-cardinality filters need none). Upgrade path: a GIN index on `genres`, or a `product_genres` table if genres become editable data.
  - A new genre needs a new migration, like a new product type does today.
- **API:**
  - `GET /api/products?genre=rpg,action` returns products with **any** of those genres. Unknown values are ignored (US-2.3).
  - Genres join the filter hash, so a cursor from another genre filter is refused.
  - `GET /api/products/:slug` returns `genres`. List rows are unchanged.
- **Seed:** every game and DLC gets 1–3 genres; gift cards none.
- **Frontend:**
  - The store page gets a "Genre" filter group, with removable chips and the filter in the URL.
  - The home page genre tiles link to `/store?genre=…` ("FPS / TPS" → `shooter`).
  - The product page shows its genres as links.
- **Specs:** search.md (parameter table, filter block, index note), ER schema doc, api-contracts.md, US-2.3 and an edge-case row, implementation.md (PR 17b; 18b depends on it).

## Why
The home page genre tiles should open real filtered store pages; until now the API had no genre.

## Choices
| Question | Decision |
|:--|:--|
| How to back the genre tiles | A real genre filter (user), not search links or removing the tiles |
| Storage | `text[]` with a CHECK on a fixed list, like `product_type`; a join table only if genres become editable |
| Several genres in one request | Any match (`&&`), like the other list filters |
| Index | None at MVP size; GIN on `genres` when the catalogue grows |
| Genres in list rows | No; only on the product page |

## Steps
- [ ] Save this plan; add PR 17b to implementation.md
- [ ] Tests first: the migration accepts listed genres and rejects others; one genre and several (any match); unknown genre ignored; a cursor from another genre filter refused; the EXPLAIN index test still passes with the genre filter; detail returns genres
- [ ] Migration, catalog query, detail, seed
- [ ] Frontend: store filter group and chips, home tiles, product page genres
- [ ] Specs updated
- [ ] Real browser run; screenshots; **show the user and wait for approval before pushing**
- [ ] Checks: Go lint + `go test -race`, frontend lint + tsc + build, Gitleaks, Trivy, Hadolint
- [ ] Security reviews (built-in + Sentry) and spec-compliance review
- [ ] Push, open the PR, rename this plan, changelog with screenshots + index row, watch CI, merge pinned to the head SHA

## Approval
- 2026-12-12: the user chose "Add a real genre filter", then approved this plan including the `genres` column and its seven values ("Approved, continue always").
