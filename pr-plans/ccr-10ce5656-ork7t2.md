# PR #<number> — Roadmap 19a: Playwright end-to-end test and deploy.yml

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- **End-to-end test** in `frontend/e2e/` with `@playwright/test` and `testcontainers` (Node), both dev dependencies:
  - a throwaway Postgres 19 from Testcontainers, `api migrate`, then `cmd/seed`
  - the API built from source, started by the test's global setup and stopped after it; Playwright's `webServer` starts the Vite dev server
  - one journey: start Google sign-in → signed in → browse → product → cart → checkout (mock payment) → confirmation → reveal the key on the orders page
- **CI:** a new `e2e` job in `ci.yml` (`npm run e2e`); the trace is uploaded only when the test fails.
- **`.github/workflows/deploy.yml`:** runs only after `CI` succeeds on `main`. Calls the Render deploy hooks for the API and the static site, then polls `/readyz` and fails loudly if it never turns 200. Skips cleanly until the hook URLs are stored as GitHub secrets.
- **Sentry removed from the plan** (user decision): `operations.md` §1 and §6, `implementation.md`, `reviews/system-design-review.md`, `compose.yaml`. Alerts stay as `"alert": true` JSON log lines, plus a runbook query for orders stuck in `NEEDS_FULFILLMENT`; an error tracker is the named upgrade before real buyers.
- **Specs:** `ci.md` §1, §3 and §4 (e2e and deploy done), `operations.md` §3 (deploy.yml), `deploy-runbook.md` (the hook secrets), `implementation.md` (19a and 19b split), `project-structure.md` (`frontend/e2e/`).

## Why
Deploy only green `main`, and prove the full buyer journey works end to end (US-7.2, ci.md §3–4, operations.md §3).

## Choices
| Question | Decision |
|:--|:--|
| Sentry | Removed (user, 2026-12-13): it needs a paid subscription. Log lines with `"alert": true` only; add an error tracker before real buyers |
| One PR or two | Split: **19a** (this PR: e2e and `deploy.yml`) now; **19b** (live checks, measured `TRUSTED_PROXY_HOPS`, Postgres pin, remove `/api/diag/*`) after the user sets up Render, Google, Stripe and R2 |
| New dependencies | `@playwright/test` and `testcontainers` (Node), dev only (user approved) |
| How the test signs in | The test clicks "Sign in with Google" and checks the API's redirect to Google carries `client_id`, `redirect_uri`, `state` and `nonce` and sets the state cookie (the test intercepts our own `/api/auth/google` call, so Google is never contacted). Google's half runs on the server, so the test then puts a real session row in the database for the same cookie format. No setting to point the API at a fake Google: the ID token check relies on the token coming from Google itself, so such a setting would be a sign-in bypass if ever set in production |
| What the test runs against | Testcontainers Postgres, the API from source with `PAYMENT_PROVIDER=mock`, and the Vite dev server (same `/api` proxy as local dev). Cover images are served by the test |
| Deploy safety | `deploy.yml` runs on `workflow_run` of `CI` with conclusion `success` on `main` only; one deploy at a time; checks `main` is still the green commit before each hook; hook URLs are secrets of a `production` environment limited to `main`, never printed |

## Steps
- [x] Save this plan
- [x] Spec edits (Sentry out, e2e, deploy.yml, 19a/19b split)
- [x] Add the dev dependencies; write the e2e journey and watch it fail first, then pass
- [x] `e2e` CI job and `deploy.yml`
- [x] Screenshots of the journey (saved to `changelogs/screenshots/`), user approval
- [x] Pre-push checks, security reviews (built-in + Sentry skill), spec-compliance review
- [ ] Push, open the PR, rename this plan, changelog + index row, watch CI, merge

## Approval
- 2026-12-13: plan approved (Sentry removed, PR 19 split into 19a and 19b, `@playwright/test` and `testcontainers` approved as dev dependencies).
- 2026-12-13: screenshots approved. Review follow-ups applied within the plan: `deploy.yml` re-checks `main` before the static-site hook and uses a `production` environment; stale spec lines fixed (required checks gain `e2e`, "PR 19" → "PR 19b" for the live work, ci.md §2.6b).
