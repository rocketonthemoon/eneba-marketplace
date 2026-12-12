# Sequence Diagrams — Authentication

**Why this matters:** Sign-in touches four parties (browser, our API, Google, Postgres). Seeing the messages in order makes it clear where the CSRF check happens and where the session is created.

**Sources:** [01-auth.md](../../userstories/01-auth.md) · [edge-cases.md §1](../../edge-cases.md) · [api-conventions.md §3–6](../../api-conventions.md)

---

## 1. Sign in with Google (US-1.1)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant SPA as React SPA
    participant API as Go API
    participant Google as Google OAuth
    participant DB as PostgreSQL

    Buyer->>SPA: Click "Sign in with Google"
    SPA->>API: GET /api/auth/google
    API-->>SPA: 302 to Google + Set-Cookie __Host-oauth (signed: state, PKCE verifier, nonce, return path · 5 min)
    SPA->>Google: Consent screen
    Buyer->>Google: Grant or deny consent

    Google->>API: GET /api/auth/google/callback?code&state (or ?error=...)
    Note over API: Clear the state cookie (single use)
    alt state missing, expired, badly signed or not matching the cookie
        API-->>SPA: 302 /login?error=try_again
    else Consent denied or Google error
        API-->>SPA: 302 /login?error=oauth_failed
    else Consent granted
        API->>Google: Exchange code + PKCE verifier (golang.org/x/oauth2)
        Google-->>API: ID token: sub, email, email_verified, name, picture, nonce
        Note over API: Check issuer, audience, expiry, nonce, email_verified<br/>(any failure → 302 /login?error=oauth_failed)
        API->>DB: SELECT oauth_accounts WHERE provider=google AND provider_user_id=sub
        alt First sign-in, email already belongs to another user
            API-->>SPA: 302 /login?error=oauth_failed (never merge by email, logged)
        else First sign-in
            API->>DB: INSERT users (role=USER, language=en, full_name, email, avatar_url)
            API->>DB: INSERT oauth_accounts
        else Returning user
            opt Email changed at Google
                API->>DB: UPDATE users SET email (if another user has it, keep the old one and log)
            end
        end
        alt users.banned_at is set
            API-->>SPA: 302 /login?error=account_suspended (no session)
        else Not banned
            API->>DB: DELETE the browser's previous session (if any), then INSERT sessions (SHA-256 of session id, session_version, expires_at = now + 30 days)
            API-->>SPA: 302 to original page + Set-Cookie (HttpOnly, Secure, SameSite=Lax)
            SPA->>API: GET /api/auth/me
            API-->>SPA: 200 user profile
            SPA-->>Buyer: Signed-in UI
        end
    end
```

---

## 2. Sign out (US-1.2)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant SPA as React SPA
    participant Tabs as Other tabs
    participant API as Go API
    participant DB as PostgreSQL

    Buyer->>SPA: Click "Sign out"
    SPA->>API: POST /api/auth/logout
    API->>DB: DELETE FROM sessions WHERE id = hashed token
    API-->>SPA: OK + clear auth cookie
    SPA-->>Buyer: Redirect to homepage
    Note over Tabs,API: Later, in another open tab
    alt Tab makes an API call
        Tabs->>API: Any request
        API-->>Tabs: 401
        Tabs-->>Tabs: Clear state, broadcast logout (BroadcastChannel), go to /login
    else Tab regains focus
        Tabs->>API: GET /api/auth/me
        API-->>Tabs: 401
        Tabs-->>Tabs: Clear state, go to /login
    end
```

---

## 3. Authenticated request through middleware (US-1.3, US-1.4)

Every protected API call goes through the session middleware. Sessions are cookie-only; there is no Bearer token.

```mermaid
sequenceDiagram
    autonumber
    participant SPA as React SPA
    participant MW as Auth middleware
    participant H as Handler
    participant DB as PostgreSQL

    SPA->>MW: Request + session cookie
    MW->>DB: SELECT session JOIN users WHERE id = SHA-256(cookie)
    alt No session, expired, banned, or session_version mismatch
        MW-->>SPA: 401 UNAUTHENTICATED
        alt Tab was signed in
            SPA-->>SPA: Clear state, toast "Session expired", broadcast logout, go to /login
        else Tab was already signed out
            SPA-->>SPA: Keep signed-out UI, no error flash
        end
    else Valid session
        opt expires_at not pushed forward today
            MW->>DB: UPDATE sessions SET expires_at = now + 30 days
        end
        MW->>H: Call handler with authenticated user
        H-->>SPA: 2xx response
    end
```
