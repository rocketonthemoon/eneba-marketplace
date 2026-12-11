# PR #<number> — Roadmap PR 3: walking-skeleton deploy to Render (repo parts)

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- `cmd/api`: `api` runs the migrations **at startup, before it serves** (operations.md §2, free Render plan). It takes a new flag, `api [-dir db/migrations]`, the same as `api migrate`. If a migration fails it logs `"alert": true` and exits, so the health check fails and Render keeps the old version.
- Two **temporary** check endpoints for the live stack. Roadmap PR 4 removes them once the user has measured:
  - `GET /api/diag/cookie`: sets `__Host-diag` (`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`) and returns `{"cookieReceived": <bool>}`. Call it twice through the static site: the second call must say `true`.
  - `GET /api/diag/forwarded`: returns the `X-Forwarded-For` entries and the TCP address it sees, so `TRUSTED_PROXY_HOPS` can be counted.
- `backend/Dockerfile`:
  - Multi-stage build. Go 1.27.5 Alpine builds a static binary.
  - The final image is distroless `static-debian13:nonroot`, holding only `/app/api` and `/app/db/migrations`.
  - Base images are pinned by digest. The build context is the repo root.
- `.dockerignore` at the root, as an allowlist: only `backend/` and `db/migrations/` reach the build.
- `render.yaml` blueprint:
  - **Web service** `eneba-api`: Docker, free plan, `healthCheckPath: /healthz`, auto-deploy off, secrets `sync: false`.
  - **Static site** `eneba-web`:
    - Builds `frontend/`.
    - Rewrites `/api/*` → backend, then `/*` → `/index.html`.
    - Sets the §9 headers: CSP, HSTS, `nosniff`, `Referrer-Policy`, immutable cache on `/assets/*`, and `no-cache` on everything else.
  - **Postgres** `eneba-db` on the free plan.
- CI `container` job:
  - Builds from the repo-root context.
  - Adds a checksum-verified **Hadolint** step.
  - `ci.md` is updated to match.
- `specification/deploy-runbook.md`: the user's Render steps and the three live checks (cookie, proxy hops, Postgres major), with exact `curl` commands and where to report the results.
- Spec updates:
  - `operations.md` §2: the startup flag.
  - `implementation.md` PR 3/4: the check endpoints and their removal.
  - `ci.md` §2.6: build context and Hadolint.

## Why
Prove the hosting assumptions (same-origin cookies, proxy hops, Postgres version) on the real platform before auth depends on them (implementation.md PR 3, review H8).

## Choices (made by Claude; the user asked to proceed without waiting and will do the Render side)
| Question | Decision |
|:--|:--|
| Dockerfile or Render native Go build | Dockerfile. The image carries `db/migrations`, CI can Trivy-scan it, and it runs the same locally |
| Final image | Distroless static, non-root. No shell or package manager, so a smaller attack surface |
| `DATABASE_URL` in the blueprint | `sync: false`, set by hand. Production config refuses a DSN without `sslmode=require`, and Render's connection string has none, so the runbook says to append it. If the internal URL refuses TLS, that is a finding to report |
| Postgres major | Not pinned in the blueprint (Render picks its default). The runbook records which one it is, and PR 4/6 pins CI, compose and `dbtest` to it |
| CSP `img-src` | `'self' https://lh3.googleusercontent.com` for now. The R2 URL is added by the keyvault/seed PR, which introduces R2 |
| `TRUSTED_PROXY_HOPS` on first deploy | `0`. The user measures with `/api/diag/forwarded` and sets the real value |
| Check endpoints in production | Unauthenticated, but they echo only the caller's own request. Temporary; removed in PR 4 |
| New dependencies | None (Go) and none (npm). The Hadolint binary in CI is checksum-pinned, like Trivy |

## Steps
- [ ] Tests first: startup migrations, failing migration exits, check endpoints
- [ ] Dockerfile, .dockerignore; build and Trivy-scan the image locally; Hadolint
- [ ] render.yaml, CI container job, runbook, spec edits
- [ ] Check the built SPA under the CSP locally (no violations)
- [ ] Pre-push checks, security reviews, spec-compliance subagent
- [ ] Push, PR, plan rename, changelog, watch, merge

## Approval
- 2026-12-11: standing approval ("Dont wait for me continue prs one by one then commit watch and merge"; "Prepare the PR 3 repo parts, I'll do Render").
