# PR #<number> — Roadmap 19b: live setup (proxy trust, cache headers, remove diag)

**Branch:** `feat/live-setup-19b` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- **Rate limiter / client IP:** the API trusts `TRUSTED_PROXY_HOPS` proxies, plus a relay (the store site's `/api/*` rewrite) recognised by its address range (`TRUSTED_RELAY_CIDRS`), behind which `TRUSTED_RELAY_HOPS` more entries are trusted. Tests first.
- **Cache headers:** reorder `render.yaml` header rules so hashed `/assets/*` and `/fonts/*` get `public, max-age=31536000, immutable` instead of `no-cache`.
- **Remove `/api/diag/*`:** the temporary `internal/platform/diag` package and its routes.
- **Docs:** deploy runbook (real URLs, check results), `implementation.md` (live services done), `operations.md` env table, `api-conventions.md` §5 (the proxy rule).

## Why
The live checks (2026-12-13) showed the API is reached through 6 proxies via the store site but 3 when called directly, so one fixed hop count either lets direct callers fake their IP or puts every store visitor in one rate-limit bucket.

## Check results (2026-12-13)
| Finding | Value |
|:--|:--|
| Service URLs | web `https://eneba-web-jpx2.onrender.com`, api `https://eneba-api-u7y4.onrender.com` |
| Check 0 | `/healthz` ok, `/readyz` ready, `/` and `/search` serve the SPA |
| Check 1 | Cookie returned through the rewrite (`true` on the second request) |
| Check 2 via store site | Client is 6th from the right; 3rd from the right is the store site's egress `74.220.48.2` |
| Check 2 direct | Client is 3rd from the right |
| Check 3 | Postgres 18 per `render.yaml` (dashboard confirmation by the user) |
| Check 4 | `/` and `/api/` correct; `/assets/*` and `/fonts/*` get `no-cache` |

## Choices
| Question | Decision |
|:--|:--|
| Hop mismatch | Address-range-gated relay (user approved the recommendation) |
| Relay range | `74.220.48.0/24`, the observed egress; the user can widen it from Render's outbound IP list |

## Steps
- [x] Tests first, then `ClientIP` with the relay rule
- [x] Config: `TRUSTED_RELAY_CIDRS`, `TRUSTED_RELAY_HOPS` (tests first)
- [x] Wire into the API (rate limiter, access log, reveal audit)
- [x] Remove `internal/platform/diag`
- [x] `render.yaml`: env values and header order
- [x] Docs
- [ ] Pre-push checks, PR, changelog, merge when green
- [ ] After deploy: re-run Checks 2 and 4 live

## Approval
- 2026-12-13: plan approved.
- 2026-12-13: change approved — the work was stashed by another session while `main` moved to #52; the branch was rebuilt from #52 and the stash re-applied (conflicts with #51's rate limiter and #52's headers resolved, keeping both). Database tests run locally through Podman.
