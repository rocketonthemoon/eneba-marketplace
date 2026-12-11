# PR #<number> — Roadmap PR 2: platform (config, DB pool, HTTP server, health)

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- `platform/config`: `Load(getenv)` reads `APP_ENV`, `DATABASE_URL`, `FRONTEND_ORIGIN`, `PAYMENT_PROVIDER`, `TRUSTED_PROXY_HOPS`, `PORT` (default 8080). Lists every missing or bad variable in one error. In `production` it refuses `PAYMENT_PROVIDER=mock` and a `DATABASE_URL` without `sslmode=require` or stricter. Variables for later features (Google, keys, R2, Stripe) are added by the PR that uses them.
- `platform/database`: `Open` builds a `pgxpool` with max 10 connections, `statement_timeout` 10 s and `lock_timeout` 3 s. `Acquire` waits at most 2 s for a connection, then returns `ErrBusy` (handlers map it to `503 SERVICE_UNAVAILABLE`).
- `platform/httpserver`:
  - one JSON error writer (`{"error":{"code","requestId","details"}}`)
  - request id (UUIDv7) on every response as `X-Request-ID`; an incoming one is only logged as `clientRequestId`
  - recovery (panic → `500 INTERNAL`); unknown route → `404 NOT_FOUND`; wrong method → `405 METHOD_NOT_ALLOWED`
  - 64 KB body cap (`413 PAYLOAD_TOO_LARGE`) and a `DecodeJSON` helper (malformed JSON → `400 VALIDATION_FAILED`)
  - 15 s request deadline
  - `Origin` check on every non-GET/HEAD request, webhook exempt (`403 ORIGIN_NOT_ALLOWED`)
  - headers: HSTS, `nosniff`, `Referrer-Policy`, and `Cache-Control: no-store` as the default (catalog overrides it in its PR)
  - one JSON access-log line per request (`log/slog`): request id, method, route pattern, status, latency, client IP. The client IP is the `X-Forwarded-For` entry `TRUSTED_PROXY_HOPS` from the right
  - `http.Server` timeouts 5 s / 15 s / 60 s
- `platform/health`: `GET /healthz` → `200 {"status":"ok"}`; `GET /readyz` → `200 {"status":"ready"}` if a ping answers within 2 s, else `503 {"status":"not_ready"}`.
- `cmd/api`: `api` with no subcommand serves; `SIGTERM` → `Shutdown` with a 25 s deadline, then the pool closes. `api migrate` is unchanged.
- `.env.example`: the new variables with local values.

## Why
The shared plumbing every feature PR uses (US-7.1, api-conventions §2, §4, §8, §9, edge cases 6.3, 8.2, 8.8).

## Choices (made by Claude; the user asked to proceed without waiting)
| Question | Decision |
|:--|:--|
| Config variables | Only what this PR uses; each feature PR adds its own |
| Sentry | Not in this PR (it is a new dependency); JSON logs only |
| Request id format | UUIDv7 from `github.com/google/uuid` (already in `go.sum`, named by the ER doc) |
| `api migrate` at startup | Roadmap PR 3, as the roadmap says |

## Follow-ups for later PRs (from the spec-compliance review)
- Keyvault PR: add `KEY_ENCRYPTION_SECRET` and friends to the config loader, so edge case 6.3 "fails fast" is fully met.
- Every feature store: query through `database.Acquire` so the 2 s rule (edge case 8.2) holds.
- Checkout PR: a per-route 25 s deadline.
- Auth PR: add `user_id` to the access-log line.
- Catalog PR: override `Cache-Control` with `public, max-age=30` on `GET /api/products*`.

## Steps
- [ ] Tests first for each behaviour in the roadmap's "Tests first" row, then code
- [ ] Pre-push checks, security reviews, spec-compliance subagent
- [ ] Open PR, rename this plan, changelog, auto-merge when CI is green

No screenshots (backend only).

## Approval
- 2026-12-11: user: "Dont wait for me continue prs one by one then commit watch and merge".
- 2026-12-11: after the spec-compliance review: the client request id is capped at 64 characters in the log; api-conventions §2/§4 and edge case 8.8 now say `client_request_id` and "other than GET and HEAD".
