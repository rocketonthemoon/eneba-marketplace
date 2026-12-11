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
- [ ] A new `users` row is created with `role = 'USER'`, `country = 'Lithuania'`, `currency = 'EUR'`.
- [ ] An `oauth_accounts` row links the Google `sub` to the user.
- [ ] A `sessions` row is created in Postgres with an `HttpOnly` cookie (or Bearer token for `*.onrender.com`).
- [ ] If the user already has an account (matched by `provider_user_id`), no duplicate is created — the existing session is refreshed.
- [ ] If the user's Google email changed since last login, `users.email` is updated.

### Edge Cases

- OAuth callback fails (user denies consent, network error) → redirect to `/login?error=oauth_failed` with a message.
- State/CSRF mismatch (expired cookie, two tabs) → redirect to `/login?error=try_again`.
- Backend cold start during callback → user retries; OAuth state cookie handles this safely.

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

- Session expires mid-browse → frontend catches `401`, shows "Session expired — please sign in again" toast, redirects to login.
- Multiple tabs open, user signs out in one → other tabs detect the logout (via `BroadcastChannel` or polling `/api/auth/me` on tab focus) and redirect.

---

## US-1.4: Guarded routes

**As a** visitor who is not signed in,
**I want to** be redirected to sign in when I try to access a protected page,
**so that** I understand why I can't see the page.

### Acceptance Criteria

- [ ] Navigating to `/wishlist`, `/cart`, `/orders`, `/account`, `/settings`, or any key reveal page without a session redirects to `/login`.
- [ ] After signing in, the user is redirected back to the page they originally tried to visit.
- [ ] The catalog (`/`, `/store`, `/product/:slug`) is accessible without signing in.
