# PR #<number> — Frontend: API client, sign-in, guarded routes (roadmap PR 9)

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- `frontend/src/shared/api`: one `fetch` wrapper for every API call.
  - Each request times out after 20 s. Errors become an `ApiError` with `status`, `code`, `requestId` and `details` (api-conventions §2).
  - `GET` is retried with backoff (1, 2, 4 s … ±25%), honouring `Retry-After`, until 60 s after the first try. `PATCH`, `DELETE`, logout and any `4xx` other than `408`/`429` are never retried (§7).
  - A `401` is passed to one handler that auth registers (§6).
  - A small store tracks how long the oldest call has been waiting, for the cold-start banner: "Retrying…" at 5 s, a **Retry Connection** button at 20 s, automatic retries stop at 60 s (US-7.4, edge case 8.1).
- `frontend/src/shared/session`: a small interface (who is signed in, sign in, sign out) that the shared header and portal layout read. `features/auth` fills it, so `shared/` never imports a feature (project-structure §3).
- `frontend/src/features/auth`: `AuthProvider`, `useAuth`, `RequireAuth`, `LoginPage`, `/api/auth` calls, `index.ts`.
  - Typed state: `loading`, `signedOut` or `signedIn` with the `/api/auth/me` user. It replaces the `signedIn` boolean.
  - `GET /api/auth/me` on load (US-1.3). A `401` there just shows the signed-out UI.
  - A `401` while signed in: toast "Session expired — please sign in again", tell other tabs over `BroadcastChannel`, go to `/login` (edge cases 1.3, 1.4).
  - Sign in sends the browser to `/api/auth/google?return_to=<page>`. Sign out calls `POST /api/auth/logout`, tells other tabs and goes to `/` (US-1.2).
  - The login page shows a message for `?error=try_again`, `oauth_failed` and `account_suspended` (US-1.1).
- `frontend/src/app`: `routes.tsx` with one lazy-loaded chunk per page, `providers.tsx`, and a guard on `/wishlist`, `/cart`, `/checkout`, `/orders`, `/account` and `/settings` that goes to `/login` and back after sign-in (US-1.4).
- `AppContext` keeps only the prototype state that later PRs replace. The user's name, email, sign-in and sign-out move to `features/auth`.
- Vite: the `@/` import alias (project-structure §3) and a dev proxy from `/api` to the local backend.

## Why
US-1.4 and US-7.4: the SPA talks to the real API, knows who is signed in, and keeps working during a cold start.

## Choices
| Question | Decision |
|:--|:--|
| New dependency? | None. No test runner (Vitest is not approved), so the logic sits in small pure functions (`retry.ts`, `returnPath.ts`, `coldStart.ts`) and is checked in a real browser with screenshots |
| Router | `BrowserRouter` instead of `HashRouter`. The backend redirects to plain paths such as `/login?error=try_again`, and Render already serves `index.html` for every path |
| "Continue with Apple" and the magic-link form | Removed: the specs have Google sign-in only |
| Shared header needs the user | Through the `shared/session` interface that `features/auth` provides, not an import of `features/auth` |
| Wallet, Enebium and key-reveal pages | Not in the spec's guarded list, so not guarded. Their own "please sign in" panels now read the real auth state |
| `/orders/:id/confirmation` | Guarded now, as §6 lists it. The page itself comes with checkout, so for now it goes to `/orders` |
| Settings page name and username | Shown from `/api/auth/me`. Saving them needs the profile endpoint of a later PR, so those two fields are read-only for now |

## Steps
- [ ] Save this plan
- [ ] Pure helpers, the API client, the cold-start store and banner
- [ ] Auth provider, login page, guard, lazy routes; strip auth out of `AppContext`
- [ ] Browser check against the real backend; screenshots saved and shown
- [ ] Checks: frontend lint, `tsc`, build; backend race tests; Gitleaks, Trivy, actionlint, Hadolint
- [ ] Security reviews (built-in and Sentry) and the spec-compliance review
- [ ] Push, open the PR, changelog, watch CI, merge

## Approval
- 2026-12-12: plan covered by the standing approval ("always continue": PRs one by one, then commit, watch and merge). No new dependency and no spec divergence.
- 2026-12-12: spec-review follow-ups: automatic retries run until the 60 s mark (the last wait is cut short instead of stopping early); `/orders/:id/confirmation` is guarded; the banner says "Retrying…"; a 429 wait never shows the banner; a 401 on sign-out shows one toast, not two.
