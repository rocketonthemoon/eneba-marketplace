# PR #<number> — Roadmap PR 1: schema and `api migrate`

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- `db/migrations/001_init.sql`: the 9 MVP tables from the ER doc, with every CHECK, the key state rule, the composite FK `digital_keys (order_item_id, product_id) → order_items (id, product_id)`, the partial unique on `(provider, provider_checkout_id)`, `lower()` unique indexes, the username format, delete rules (`order_items.order_id` RESTRICT), every index from the ER index table (search indexes wait for `002_search.sql`), and the stock trigger. UUID primary keys have no default (the API makes UUIDv7s).
- Runner `backend/internal/platform/database/migrate`: checks `NNN_name.sql` names (three digits, no gaps), takes `pg_advisory_lock`, creates `schema_migrations(version, checksum, applied_at)`, refuses an applied file whose SHA-256 changed, runs each new file in one transaction with `SET LOCAL lock_timeout = '5s'` and records it in the same transaction. A `-- migrate:no-transaction` first line runs outside a transaction and must hold one statement.
- `backend/cmd/api/main.go`: only `api migrate`, reading `DATABASE_URL` and `-dir` (default `db/migrations`).
- `dbtest`: builds the template with the runner; adds `NewEmptyDatabase(t)` for the runner's own tests.
- CI migrations job: runs `go run ./cmd/api migrate`, and fails if a file under `db/migrations/` that is already on `main` was modified, renamed or deleted.
- `operations.md` §2: where the runner reads files. `compose.yaml`: no init-scripts mount; its comment shows how to run `api migrate`.
- `ci.md` §2.3–2.4 describe the new path.

## Why
Every later PR needs the schema and a safe way to change it.

## Choices
| Question | Decision |
|:--|:--|
| How does `dbtest` build its template? | (1a) With the runner, so tests use the real path |
| What does compose do? | (2a) Keeps its init scripts for local runs |
| Where does the runner read files? | (3a) From disk, with a `-dir` flag |
| How is the local database migrated? | Changed from 2a: `api migrate`, so new migrations never wipe local data |

## Steps
- [ ] Tests first (runner behaviour, schema catalog, illegal states, stock trigger, delete rules), then code
- [ ] CI, `operations.md`, compose comment
- [ ] Pre-push checks, security reviews, spec-compliance subagent
- [ ] Open PR, rename this plan, changelog, auto-merge when CI is green

No new dependencies. No screenshots (backend only). Limit: the runner is small; switch to goose if migrations get complex.

## Approval
- 2026-12-11: plan approved ("Yes go ahead with your picks").
- 2026-12-11: change approved ("Yes switch to api migrate locally and push"):
  - The runner ignores applied versions missing from the folder, so a rolled-back release still starts.
  - Local setup uses `api migrate` instead of compose init scripts (replaces 2a), so local data is never wiped.
  - `ci.md` §2.3–2.4 updated; the delete-rule test expects SQLSTATE 23001 (explicit RESTRICT).
