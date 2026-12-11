# PR #<number> — Roadmap PR 4: rate limiting

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- `platform/httpserver`: an in-process **token-bucket limiter** (standard library only).
  - A bucket of N tokens per key refills evenly over a minute. So the 61st request in a minute from one IP gets `429 RATE_LIMITED` with `Retry-After` (whole seconds, at least 1).
  - Idle buckets are swept, so memory stays bounded by active clients.
- **Per-IP middleware** on every `/api/*` route:
  - The key is `ClientIP` (`TRUSTED_PROXY_HOPS` from the right), so a forged leftmost `X-Forwarded-For` entry doesn't change the bucket.
  - `GET /api/products/autocomplete` gets its own 300/min bucket (api-conventions §5).
  - `POST /api/webhooks/payment` is never limited, and `/healthz` and `/readyz` sit outside `/api`.
- **Per-user middleware** (`PerUser`), ready for checkout (10/min) and key reveal (10/min), with orders at 120/min. It is mounted by PRs 12 and 16, once a user id exists.
- `platform/config`: optional `RATE_LIMIT_PER_MINUTE` (default 60, must be ≥ 1). The spec says "configurable".
- Specs:
  - `operations.md` §1 lists the variable.
  - `implementation.md`: the user's decision to set up Render, Google OAuth and Stripe at the end. The temporary `/api/diag/*` endpoints stay until those Render checks run, so their removal moves from PR 4 to the deploy work at the end.
  - The runbook's "what happens next" table is updated to match.

## Why
US-7.5 and edge case 8.5: one client must not be able to overload the API (api-conventions §5).

## Choices (made by Claude; the user asked to proceed without waiting)
| Question | Decision |
|:--|:--|
| Algorithm | Token bucket: smooth, with no double burst at a window edge like a fixed window has. Standard library only, so no `x/time/rate` dependency |
| Where `TRUSTED_PROXY_HOPS` comes from | Still configurable; the measured value is set at the end (Render deferred by the user) |
| `/api/diag/*` | Kept until the deferred Render checks, then removed |
| Upgrade path | More than one instance → counters in Redis (already in the spec) |

## Steps
- [ ] Tests first: limiter (burst, refill, `Retry-After`, sweep), middleware (61st → 429, forged XFF, webhook exempt, autocomplete bucket, per-user), config
- [ ] Code, specs
- [ ] Checks, reviews, push, PR, changelog, watch, merge

## Approval
- 2026-12-11: standing approval ("Dont wait for me continue prs one by one then commit watch and merge"). Order change from the user: "We can set up render google oauth and stripe at the end now do the others".
