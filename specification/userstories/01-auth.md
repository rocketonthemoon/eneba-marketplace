# User Stories — Authentication

Stories covering sign-in, sign-out, and session management.

---

## US-1.1: Sign in with Google

**As a** buyer visiting the site for the first time,
**I want to** sign in using my Google account,
**so that** I don't need to create a separate username and password.

### Acceptance Criteria

- [ ] Clicking "Sign in with Google" redirects to Google's OAuth consent screen.
- [ ] After granting consent, the user is redirected back to the app and is signed in.
- [ ] A new `users` row is created with `role = 'USER'`, `language = 'en'`, and `full_name`, `email` and `avatar_url` from the Google profile. `username` starts empty (the buyer sets it in Settings). Country and currency are fixed platform-wide (Lithuania, EUR) and are not stored per user.
- [ ] An `oauth_accounts` row links the Google `sub` to the user.
- [ ] A `sessions` row is created in Postgres and the browser gets an `HttpOnly`, `Secure`, `SameSite=Lax` cookie named `__Host-session` (cookie only — no Bearer tokens; see [api-conventions.md §3](../api-conventions.md)). Any session the browser already had is replaced.
- [ ] Sign-in uses PKCE and an OIDC nonce, and requires `email_verified = true` ([api-conventions.md §4](../api-conventions.md)).
- [ ] If the user already has an account (matched by `provider_user_id`), no duplicate is created — a new session is created for this browser.
- [ ] Sessions last 30 days and slide forward when used, but never beyond 90 days from sign-in.
- [ ] If the user's Google email changed since last login, `users.email` is updated (unless another user already has that email — then the old one is kept and the case is logged).
- [ ] A first sign-in whose email already belongs to a different account is refused with `oauth_failed`; accounts are never merged by email.

### Edge Cases

- OAuth callback fails (user denies consent, network error) → redirect to `/login?error=oauth_failed` with a message.
- State/CSRF mismatch (expired cookie, two tabs) → redirect to `/login?error=try_again`.
- Backend cold start during callback → user retries; OAuth state cookie handles this safely.
- Banned user (`users.banned_at` set by hand in the MVP) → no session is created; redirect to `/login?error=account_suspended`.

---

## US-1.2: Sign out

**As a** signed-in buyer,
**I want to** sign out of my account,
**so that** no one else using this device can access my orders or keys.

### Acceptance Criteria

- [ ] Clicking "Sign out" calls `POST /api/auth/logout`.
- [ ] The `sessions` row is deleted from Postgres.
- [ ] The auth cookie is cleared.
- [ ] The user is redirected to the homepage.
- [ ] All API calls after sign-out return `401`.

---

## US-1.3: Persistent session across page reloads

**As a** signed-in buyer,
**I want to** stay signed in when I refresh the page or close and reopen the browser,
**so that** I don't have to sign in every time.

### Acceptance Criteria

- [ ] On page load, the frontend calls `GET /api/auth/me`.
- [ ] If the session is valid, the user's profile is loaded into app state.
- [ ] If the session is expired or invalid, the user sees the signed-out UI (no error flash).

### Edge Cases

- Session expires mid-browse → frontend catches `401`, shows "Session expired — please sign in again" toast, redirects to login. Only if the user **was** signed in; a visitor who never signed in just sees the signed-out UI.
- Multiple tabs open, user signs out in one → other tabs detect the logout (via `BroadcastChannel` or polling `/api/auth/me` on tab focus) and redirect.

---

## US-1.4: Guarded routes

**As a** visitor who is not signed in,
**I want to** be redirected to sign in when I try to access a protected page,
**so that** I understand why I can't see the page.

### Acceptance Criteria

- [ ] Navigating to `/wishlist`, `/cart`, `/checkout`, `/orders`, `/orders/:id/confirmation`, `/account` or `/settings` without a session redirects to `/login`.
- [ ] After signing in, the user is redirected back to the page they originally tried to visit.
- [ ] The catalog (`/`, `/store`, `/product/:slug`) is accessible without signing in.
