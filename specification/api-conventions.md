# API Conventions — Endpoints, Errors, Auth

Rules every endpoint follows, so the frontend can treat the whole API the same way.

**Related docs:** [api-contracts.md](./api-contracts.md) (request and response of every endpoint) · [orders.md](./orders.md) · [search.md](./search.md) · [edge-cases.md](./edge-cases.md) · [operations.md](./operations.md)

---

## Why this matters

Without shared rules, each handler invents its own error shape and auth check. The frontend then needs special cases everywhere, and the Lithuanian UI shows English backend text. One contract fixes both.

---

## 1. MVP endpoints

| Method + path | Auth | Purpose | Spec |
|:--|:--|:--|:--|
| `GET /api/auth/google` | — | Start Google sign-in | US-1.1 |
| `GET /api/auth/google/callback` | — | Finish sign-in, set session cookie | US-1.1 |
| `POST /api/auth/logout` | Session | Delete the session | US-1.2 |
| `GET /api/auth/me` | Optional | Current user, or `401` | US-1.3 |
| `GET /api/products` | — | List / search / filter / sort | [search.md](./search.md) |
| `GET /api/products/autocomplete` | — | Up to 5 title suggestions | [search.md](./search.md) |
| `GET /api/products/:slug` | — | Product detail | US-2.6 |
| `GET /api/wishlist` | Session | List wishlist (all items; at most 100 per user) | US-3.3 |
| `POST /api/wishlist` · `DELETE /api/wishlist/:product_id` | Session | Add / remove | US-3.1, US-3.2 |
| `POST /api/orders/checkout` | Session | Create order + payment session | [orders.md §1](./orders.md) |
| `GET /api/orders` | Session | Order history, newest first, keyset-paged (`per_page` default 20, max 50; a larger value is lowered to 50) | US-5.1 |
| `GET /api/orders/:id` | Session | One order (confirmation page polling) | [orders.md §6](./orders.md) |
| `POST /api/orders/:id/keys/reveal` | Session | Decrypt the keys of one order line | [orders.md §7](./orders.md) |
| `GET /api/account` · `PATCH /api/account` | Session | Profile, username, language | US-6.1–6.3 |
| `POST /api/webhooks/payment` | HMAC | Payment provider callbacks | [orders.md §5](./orders.md) |
| `GET /api/dev/mock-checkout/:session_id` · `POST …/pay` · `POST …/cancel` | Session | Dev mock payment page, only with `PAYMENT_PROVIDER=mock`. Answers HTML and `303` redirects, so it has no JSON contract in api-contracts.md | [Payment-provider.md §4](./Payment-provider.md) |
| `GET /healthz` · `GET /readyz` | — | Liveness / readiness | US-7.1 |

Exact request and response bodies: [api-contracts.md](./api-contracts.md).

**Versioning:** paths stay `/api/*` without a version. The SPA and API deploy separately, so changes must be **additive only** — new optional fields and new endpoints. Removing or renaming a field needs a deploy of the SPA first, then the API. If that ever becomes impractical, introduce `/api/v2` for the changed endpoints.

---

### JSON naming

| Where | Style | Example |
|:--|:--|:--|
| JSON request and response fields | `camelCase` | `productId`, `nextCursor`, `checkoutUrl` |
| Query parameters | `snake_case` | `?in_stock=true&per_page=24` |
| Database columns | `snake_case` | `price_cents`, `order_item_id` |
| Error codes | `UPPER_SNAKE_CASE` | `OUT_OF_STOCK` |

The Go structs carry `json:"camelCase"` tags; the frontend never sees column names.

### Success codes

| Response | When |
|:--|:--|
| `200` + JSON | Reads, `PATCH /api/account`, checkout replay with the same key, adding a wishlist item (also when already there) |
| `201` + JSON | New checkout (`{ orderId, checkoutUrl }`) |
| `204`, no body | `POST /api/auth/logout`, `DELETE /api/wishlist/:product_id` (also when not there) |

---

## 2. Error format

Every non-2xx response has the same body. The backend never sends user-facing text; the frontend maps `code` to an English or Lithuanian string.

```json
{
  "error": {
    "code": "OUT_OF_STOCK",
    "requestId": "01HZX…",
    "details": { "items": [{ "productId": "…", "available": 1 }] }
  }
}
```

- `code` is always **UPPER_SNAKE_CASE**.
- `details` is optional and machine-readable only. For `VALIDATION_FAILED` it is `{ "fields": [{ "field": "username", "reason": "format" }] }`.
- **Request IDs:** every response carries an `X-Request-ID` header, and error bodies repeat it as `requestId`, so a buyer's screenshot leads straight to the log line. The API always generates its own id; an incoming `X-Request-ID` is only logged as `client_request_id` (first 64 characters), never trusted. The id is passed to the payment provider call and every log line of the request.
- **Every error goes through one writer:** a recovery middleware turns panics into `500 INTERNAL`, and unknown routes, wrong methods, malformed JSON and oversized bodies get the JSON shape too — never plain text.

### Error codes

| HTTP | Code | When |
|:--|:--|:--|
| 400 | `VALIDATION_FAILED` | Bad or missing field; `details.fields` lists them |
| 400 | `WAIVER_REQUIRED` | Checkout without the EU withdrawal waiver |
| 400 | `ORDER_NOT_COMPLETED` | Reveal on an order that isn't `COMPLETED` |
| 400 | `VALIDATION_FAILED` | Also: malformed JSON, missing `Idempotency-Key`, too many cart lines |
| 401 | `UNAUTHENTICATED` | No session, expired session, or banned user |
| 403 | `ORIGIN_NOT_ALLOWED` | State-changing request from a foreign origin (section 4) |
| 403 | `INVALID_SIGNATURE` | Webhook HMAC check failed |
| 404 | `PRODUCT_NOT_FOUND` | Unknown or inactive product |
| 404 | `ORDER_NOT_FOUND` | Unknown order, or someone else's |
| 404 | `NOT_FOUND` | Unknown route |
| 405 | `METHOD_NOT_ALLOWED` | Known route, wrong method |
| 409 | `OUT_OF_STOCK` | Not enough keys; `details.items` |
| 409 | `PRICE_CHANGED` | Price differs from the cart; `details.items` with new prices |
| 409 | `USERNAME_TAKEN` | Username already used (case-insensitive) |
| 409 | `ORDER_ALREADY_FINALIZED` | Idempotency key reused for a finished order |
| 409 | `PENDING_ORDER_LIMIT` | The user already has 2 unpaid orders ([orders.md §1](./orders.md)) |
| 413 | `PAYLOAD_TOO_LARGE` | Request body over the limit (section 8) |
| 422 | `IDEMPOTENCY_KEY_REUSED` | Same key, different request body |
| 429 | `RATE_LIMITED` | Too many requests; `Retry-After` header set |
| 500 | `INTERNAL` | Unexpected error (details only in logs) |
| 503 | `SERVICE_UNAVAILABLE` | Payment provider down, or no database connection free within 2 s (section 8) |

**Upgrade path:** new codes are added to this table first. Never rename a code — the frontend depends on it.

---

## 3. Sessions

| Rule | Value | Why |
|:--|:--|:--|
| Mechanism | **Cookie only** (no Bearer tokens in the MVP) | A token in `localStorage` can be stolen by any XSS bug |
| Cookie | `__Host-session`, `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, no `Domain` | JavaScript can't read it; not sent on cross-site POSTs. The `__Host-` prefix makes the browser refuse any version set by a subdomain or over plain HTTP |
| Value | 32 random bytes; Postgres stores only its SHA-256 hash | A database leak doesn't leak live sessions |
| Lifetime | **30 days, sliding**: `expires_at` is pushed forward at most once a day when the session is used, but **never past `created_at + 90 days`** | Buyers stay signed in, but a stolen cookie can't live forever just by being used |
| New session on every sign-in | The callback deletes the session of any cookie the browser already sent, then issues a fresh one | An attacker can't plant a session id before the victim signs in (session fixation) |
| Every request checks | Session exists, `expires_at > now()`, `sessions.session_version = users.session_version`, `users.banned_at IS NULL` — one indexed join | Any failed check → `401 UNAUTHENTICATED` |
| Invalidate all | Bump `users.session_version` | Logs a user out everywhere in one update |
| Banned user | `users.banned_at` is set **by hand with SQL** in the MVP (no admin console). Their sessions are deleted and sign-in redirects to `/login?error=account_suspended` | Lets us stop abuse before the admin console exists |
| Cleanup | The sweeper loop deletes sessions whose `expires_at` has passed ([orders.md §4](./orders.md)) | Keeps the table small; an expired row is already useless |

### Same origin, so cookies are first-party

Render serves the SPA and API on different `*.onrender.com` subdomains, and browsers treat those as different sites ([specs.md §4.3](./specs.md)). The MVP fixes this with a **Render rewrite rule** on the static site: `/api/*` → the backend URL. The browser only ever talks to one origin, so the cookie is first-party and CORS isn't needed.

**This is verified early, not at the end:** the walking-skeleton deploy (roadmap PR 3, [implementation.md](./implementation.md)) checks that the rewrite passes `Set-Cookie` and `Cookie` through. If it doesn't, the custom domain becomes a requirement for the MVP.

**Upgrade path:** move both behind a custom domain (`enebamarketplace.lt`) when we buy one.

---

## 4. CSRF protection

CSRF means another website tricking a signed-in buyer's browser into sending a request to our API.

- `SameSite=Lax` already stops cookies on cross-site `POST`, `PATCH` and `DELETE`.
- **Second layer:** every request other than `GET` and `HEAD` (both read-only) must carry an `Origin` header equal to `FRONTEND_ORIGIN` ([operations.md](./operations.md)). Otherwise `403 ORIGIN_NOT_ALLOWED`.
- **Exempt:** `POST /api/webhooks/payment` (server-to-server, protected by HMAC).
- The OAuth `state` cookie protects the sign-in redirect (below).

### Google sign-in rules

| Rule | Detail | Why |
|:--|:--|:--|
| Authorization code flow with **PKCE** (`S256`) and an OIDC **`nonce`** | Both generated per sign-in | A stolen authorization code or a replayed ID token is useless |
| `state` cookie | Random, signed with `OAUTH_STATE_SECRET`, `HttpOnly`, `Secure`, `SameSite=Lax`, 5-minute life, **single use** — cleared in the callback | Stops login CSRF ([edge-cases.md 1.2](./edge-cases.md)) |
| ID token checks | Issuer is Google, audience is our client id (and `azp` when present), not expired, `nonce` matches, `sub` and `email` present. The signature is not checked against Google's keys: the token comes straight from Google's token endpoint over TLS in our own code exchange, which OpenID Connect Core §3.1.3.7 accepts instead. Any failure → `/login?error=oauth_failed` | A token for another app, a replayed one or a stale one is useless |
| `email_verified` must be `true` | Otherwise `/login?error=oauth_failed` | An unverified email could belong to someone else |
| Accounts are linked by **Google `sub`**, never by email | `oauth_accounts (provider, provider_user_id)` | Emails change and can be reassigned |
| New `sub` whose email already belongs to another user | Refuse: `/login?error=oauth_failed`, log it. **Never merge accounts by email** | Merging by email is a classic account-takeover path |
| Known `sub` whose Google email changed | Update `users.email`. If another user already has that email, keep the old one and log it — sign-in still succeeds ([edge-cases.md 1.5](./edge-cases.md)) | The unique email index must never block a valid sign-in |
| Return path after sign-in | Only a same-origin relative path: starts with one `/`, never `//`, never a full URL. Anything else → `/` | Otherwise the login page becomes an open redirect |

---

## 5. Rate limiting

| Route | Limit | Why |
|:--|:--|:--|
| Everything else | 60 requests / minute / IP (configurable) | Stops scrapers and runaway retries |
| `GET /api/products/autocomplete` | 300 / minute / IP | Fires as the buyer types (250 ms debounce) |
| `GET /api/orders/:id` | 120 / minute / user | The confirmation page polls every 2 s (30 / minute) and must never hit 429 mid-checkout |
| `POST /api/orders/checkout` | 10 / minute / user | Checkout is expensive (locks + provider call) |
| `POST /api/orders/:id/keys/reveal` | 10 / minute / user | A stolen session can't pull every key at machine speed ([orders.md §7](./orders.md)) |
| `POST /api/webhooks/payment`, `/healthz`, `/readyz` | Not limited | Few provider IPs; health checks must never fail. The webhook has a 64 KB body cap and a signature check instead |

Over the limit → `429 RATE_LIMITED` with `Retry-After`. The SPA waits that long before retrying and does **not** treat a 429 as a cold start (section 7).

### Which IP is "the client"?

Every browser call reaches the API through proxies: the static site's `/api/*` rewrite and Render's own edge. The TCP address (`RemoteAddr`) is therefore always a proxy — using it would put **every buyer in one bucket**. The leftmost `X-Forwarded-For` entry is no better: the browser can write anything there.

**Rule:** the client IP is the entry **`TRUSTED_PROXY_HOPS` from the right** of `X-Forwarded-For` ([operations.md §1](./operations.md)). Each trusted proxy appends the address it received the request from, so entries the client added itself sit further left and are ignored.

**The store site is a relay.** The API is public, so it can be called through the store site or directly, and the two paths have different lengths (measured 2026-12-13, [deploy-runbook.md](./deploy-runbook.md) Check 2):

| Path | Entries the proxies append | Where the client is |
|:--|:--|:--|
| Direct | 3 | 3rd from the right |
| Through the store site | 6; the 3rd from the right is the store site's own address (`74.220.48.x`) | 6th from the right |

One fixed count can't serve both: 6 lets a direct caller pick their IP with 3 forged entries, and 3 puts every store visitor in the store site's bucket. So:

1. Take the entry `TRUSTED_PROXY_HOPS` (3) from the right. The API's own edge writes it from the TCP connection, so no caller can fake it.
2. If it is inside `TRUSTED_RELAY_CIDRS` (the store site's outbound range), the request came through the store site: the client is `TRUSTED_RELAY_HOPS` (3) entries further left.
3. Otherwise that entry is the client.

```text
Through the store site:  [forged], 88.222.185.23, 162.159.x, 162.159.x, 74.220.48.2, 172.69.x, 10.30.x  → 88.222.185.23
Direct, forging a chain: [forged…], 74.220.48.2, 88.222.185.23, 172.70.x, 10.29.x                    → 88.222.185.23
```

If there are fewer entries than `TRUSTED_PROXY_HOPS`, or that entry isn't an IP, the TCP address is used. If the relay's chain is too short or holds something that isn't an IP, the relay's address is used. Both paths are covered by tests with forged headers.

**Limit:** anything else running on Render in the same region shares that outbound range, so it could call the API as a "relay" and choose its IP. That needs an attacker hosting on Render. It doesn't give access to any data, but the chosen IP is used everywhere the client IP is: the rate limit, the access log and the key-reveal audit line. So until the upgrade, the IP in those logs can't be fully trusted for requests from that range. **Upgrade path:** a custom domain with Cloudflare in front of both services, so the API is reached only through one known proxy chain.

**How it counts:** a token bucket per key. A client may send the whole minute's allowance at once, and then earns one request back every `60 / limit` seconds (one per second at 60). `Retry-After` is the wait for the next one, rounded up to whole seconds. "Everything else" is set by `RATE_LIMIT_PER_MINUTE` ([operations.md §1](./operations.md)).

**Limit and upgrade path:** the limiter lives in process memory, so it resets on restart and isn't shared between instances. When we run more than one instance, move counters to Redis.

---

## 6. Guarded pages (frontend)

Every page path below sits under a language prefix, `/en` or `/lt` (US-6.3): `/lt/cart` is the Lithuanian cart. A path without one is sent to the same path with the buyer's language, so backend redirects can keep using plain paths.

Without a session these redirect to `/login`, then back to the original page after sign-in:

`/wishlist`, `/cart`, `/checkout`, `/orders`, `/orders/:id/confirmation`, `/account`, `/settings`.

Public: `/`, `/store`, `/product/:slug`, `/login`. Clicking **Add to Cart** or **Add to Wishlist** while signed out shows a "Sign in to continue" prompt.

When an API call returns `401`:
- If the user **was signed in**: toast "Session expired — please sign in again", tell other tabs via `BroadcastChannel`, redirect to `/login`.
- If they were **never signed in** (for example `GET /api/auth/me` on first load): just show the signed-out UI. No toast, no redirect.

---

## 7. Slow backend (cold starts)

The free backend sleeps after 15 minutes and takes 10–50 seconds to wake up.

| Time since request | Frontend shows |
|:--|:--|
| 0 s | Skeleton loaders |
| 5 s | Banner: "Retrying…" |
| 20 s | Banner adds a **Retry Connection** button; automatic retries continue with backoff |
| 60 s | Stop automatic retries; keep the button |

Each single request times out after **20 seconds**.

**Which requests are retried automatically:**

| Request | Retried? |
|:--|:--|
| `GET` | Yes: exponential backoff with jitter (1 s, 2 s, 4 s … ±25%), honouring `Retry-After` |
| `POST /api/orders/checkout` | Yes, **with the same `Idempotency-Key`** — safe by design ([orders.md §3](./orders.md)) — on a network error, a timeout, `408`, `429` or any `5xx` except `503`. A `503 SERVICE_UNAVAILABLE` is the final answer: the order is already expired (or none was created), so the buyer sees the message and the next click uses a new key |
| `PATCH`, `DELETE`, reveal, logout | **Never** automatically; the buyer clicks again |
| Any `4xx` except `408`/`429` | Never — retrying can't change the answer |

---

## 8. Timeouts and limits

**The problem:** the pool has about 10 database connections. Without deadlines, one slow query, a lock wait or a client that sends its body very slowly can hold a connection for minutes and stall every other request.

| Setting | Value | Where |
|:--|:--|:--|
| `ReadHeaderTimeout` · `ReadTimeout` · `IdleTimeout` | 5 s · 15 s · 60 s | Go `http.Server` |
| Deadline per request | 15 s (checkout 25 s, because it includes the 10 s provider call) | Middleware sets a `context` deadline |
| Database `statement_timeout` · `lock_timeout` | 10 s · 3 s | pgx runtime parameters for the pool |
| Waiting for a free connection | 2 s, then `503 SERVICE_UNAVAILABLE` | `pgxpool` acquire with a context timeout |
| Outbound HTTP (payment provider) | 10 s | One `http.Client` with a timeout, never the default client |
| Request body | 64 KB for every route (`413 PAYLOAD_TOO_LARGE`) | `http.MaxBytesReader` |
| Graceful shutdown | On `SIGTERM`: stop accepting, `srv.Shutdown` with a 25 s deadline, cancel the sweeper and let its current order finish, then close the pool | Render sends `SIGTERM` on every deploy |

**Limit and upgrade path:** these values fit a single small instance. With more traffic, tune them from the latency logs (operations.md §6) rather than raising them blindly.

---

## 9. Response headers

**Why:** the reveal page puts plaintext keys on screen, so any script injection or cached response becomes key theft.

| Header | Value | Set by |
|:--|:--|:--|
| `Content-Security-Policy` | `default-src 'self'; script-src 'self'; img-src 'self' <R2_PUBLIC_BASE_URL> https://lh3.googleusercontent.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'` | Static site (Render headers config) |
| `Strict-Transport-Security` | `max-age=31536000` | Static site and API |
| `X-Content-Type-Options` · `Referrer-Policy` | `nosniff` · `strict-origin-when-cross-origin` | Static site and API |
| `Cache-Control: no-store` | `/api/auth/*`, `/api/orders*`, `/api/account`, `/api/wishlist` | API |
| `Cache-Control: public, max-age=30` | `GET /api/products*` | API — softens cold starts; stock is "live" within 30 s, and checkout re-checks it anyway |
| `Cache-Control` for the SPA | Hashed assets `public, max-age=31536000, immutable`; `index.html` `no-cache` | Static site |
