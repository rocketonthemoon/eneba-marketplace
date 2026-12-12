# PR #<number> — Roadmap PR 6: Google sign-in and Postgres sessions

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- **`internal/auth`**, built on `golang.org/x/oauth2` (user's choice; it replaces `goth`, see Choices):
  - `GET /api/auth/google?return_to=/cart`: makes a random `state`, a PKCE verifier (`S256`) and an OIDC `nonce`. It stores them, with the return path and a 5-minute expiry, in the `__Host-oauth` cookie, signed with HMAC-SHA256 and `OAUTH_STATE_SECRET`. Then it redirects (`302`) to Google.
  - `GET /api/auth/google/callback`:
    - Always clears the state cookie (single use).
    - State missing, wrong, expired or badly signed → `/login?error=try_again`.
    - Google error, or a failed code exchange → `/login?error=oauth_failed`.
    - Checks the ID token's issuer, audience (and `azp`), expiry, `nonce`, `sub` and `email_verified = true`. A failed check → `oauth_failed`.
    - Links accounts by Google `sub` only:
      - New `sub` → creates the user (`full_name`, `email`, `avatar_url`) and its `oauth_accounts` row.
      - New `sub` with an email another user has → refused (`oauth_failed`) and logged. Never merged by email.
      - Known `sub` with a new email → updates `users.email`. If another user has that email, keeps the old one and logs it; sign-in still works.
      - Banned user → `/login?error=account_suspended`, no session.
    - Deletes the session of any cookie the browser sent, creates a fresh one, sets `__Host-session` and redirects to the return path.
  - **Sessions:** the cookie holds 32 random bytes; Postgres stores only their SHA-256. 30 days, sliding at most once a day, never past `created_at + 90 days`.
  - **Middleware:** one indexed join checks the session exists, isn't expired, is under 90 days old, has the user's `session_version`, and that the user isn't banned. Otherwise there is no user. `RequireUser` answers `401 UNAUTHENTICATED`.
  - `GET /api/auth/me` → `200 { "user": User }` or `401`.
  - `POST /api/auth/logout` → deletes the session and clears the cookie, `204`.
  - **Return path:** only `/…` and never `//` or `/\`, otherwise `/`. Checked at both ends.
- **`platform/config`**: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `OAUTH_STATE_SECRET` (base64 of 32 bytes; the example value is refused in production) and `OAUTH_CALLBACK_URL` (an absolute URL; `https` in production) become required.
- **`cmd/api`** mounts the routes. `.env.example` gets clearly fake dev values.
- **Specs:** `scope.md`, `General.md`, `specs.md` and `implementation.md` name `golang.org/x/oauth2` instead of `goth` and say why. `api-conventions.md` §4 says how the ID token is checked.

## Why
US-1.1–1.3 and edge cases 1.1, 1.2, 1.5 and 1.6: buyers sign in with Google and stay signed in, safely.

## Choices
| Question | Decision |
|:--|:--|
| OAuth library | **`golang.org/x/oauth2` only** (user's answer, 2026-12-12). `goth` v1.82 has no PKCE, nonce or `email_verified` check for Google. Its OpenID Connect provider skips the nonce, never verifies the token signature, and brings old gorilla and jwx libraries |
| ID token signature | Not verified with Google's keys. The token comes straight from Google's token endpoint over TLS, which OpenID Connect Core §3.1.3.7 allows instead. Issuer, audience, expiry, nonce and `email_verified` are checked |
| Where state, verifier and nonce live | One signed, `HttpOnly` cookie, so the API keeps no server-side state between the two requests |
| Logout without a valid session | `204` and the cookie cleared anyway (api-contracts.md lists no error), so signing out twice is harmless |
| Expired-session sweeper | Not here: it is the shared sweeper of orders.md §4. An expired row is already useless |
| Tests | A fake Google (`httptest`) that checks the PKCE verifier and returns ID tokens built per test. Real Google comes with roadmap PR 19 |

## Steps
- [ ] Tests first: callback creates the user and session; state mismatch, expired or tampered → `try_again`; unverified email, wrong nonce, wrong audience → `oauth_failed`; new `sub` with an existing email refused; email change, including a taken one; banned → `account_suspended`; expired, over-90-day, version-bumped or banned sessions → 401; sliding expiry capped at 90 days; logout deletes the session; a cookie sent at sign-in is replaced; `return_to=//evil.example` → `/`; config rules
- [ ] Code, config, wiring, env file, specs
- [ ] Checks, reviews, push, PR, changelog, watch, merge

## Approval
- 2026-12-12: standing approval ("Dont wait for me continue prs one by one then commit watch and merge"; "Continue").
- 2026-12-12: user chose `golang.org/x/oauth2` only, instead of `goth`.
