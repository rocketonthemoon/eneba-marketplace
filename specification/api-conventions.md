# API Conventions — Endpoints, Errors, Auth

Rules every endpoint follows, so the frontend can treat the whole API the same way.

**Related docs:** [orders.md](./orders.md) · [search.md](./search.md) · [edge-cases.md](./edge-cases.md) · [operations.md](./operations.md)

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
| `GET /api/wishlist` | Session | List wishlist | US-3.3 |
| `POST /api/wishlist` · `DELETE /api/wishlist/:product_id` | Session | Add / remove | US-3.1, US-3.2 |
| `POST /api/orders/checkout` | Session | Create order + payment session | [orders.md §1](./orders.md) |
| `GET /api/orders` | Session | Order history, newest first | US-5.1 |
| `GET /api/orders/:id` | Session | One order (confirmation page polling) | [orders.md §6](./orders.md) |
| `POST /api/orders/:id/keys/reveal` | Session | Decrypt the keys of one order line | [orders.md §7](./orders.md) |
| `GET /api/account` · `PATCH /api/account` | Session | Profile, username, language | US-6.1–6.3 |
| `POST /api/webhooks/payment` | HMAC | Payment provider callbacks | [orders.md §5](./orders.md) |
| `GET /healthz` · `GET /readyz` | — | Liveness / readiness | US-7.1 |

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
    "details": { "items": [{ "productId": "…", "available": 1 }] }
  }
}
```

- `code` is always **UPPER_SNAKE_CASE**.
- `details` is optional and machine-readable only.
- Every response carries an `X-Request-ID` header for log lookup.

### Error codes

| HTTP | Code | When |
|:--|:--|:--|
| 400 | `VALIDATION_FAILED` | Bad or missing field; `details.fields` lists them |
| 400 | `WAIVER_REQUIRED` | Checkout without the EU withdrawal waiver |
| 400 | `ORDER_NOT_COMPLETED` | Reveal on an order that isn't `COMPLETED` |
| 401 | `UNAUTHENTICATED` | No session, expired session, or banned user |
| 403 | `ORIGIN_NOT_ALLOWED` | State-changing request from a foreign origin (section 4) |
| 403 | `INVALID_SIGNATURE` | Webhook HMAC check failed |
| 404 | `PRODUCT_NOT_FOUND` | Unknown or inactive product |
| 404 | `ORDER_NOT_FOUND` | Unknown order, or someone else's |
| 409 | `OUT_OF_STOCK` | Not enough keys; `details.items` |
| 409 | `PRICE_CHANGED` | Price differs from the cart; `details.items` with new prices |
| 409 | `USERNAME_TAKEN` | Username already used (case-insensitive) |
| 409 | `ORDER_ALREADY_FINALIZED` | Idempotency key reused for a finished order |
| 422 | `IDEMPOTENCY_KEY_REUSED` | Same key, different request body |
| 429 | `RATE_LIMITED` | Too many requests; `Retry-After` header set |
| 500 | `INTERNAL` | Unexpected error (details only in logs) |
| 503 | `SERVICE_UNAVAILABLE` | Payment provider down, or DB pool exhausted |

**Upgrade path:** new codes are added to this table first. Never rename a code — the frontend depends on it.

---

## 3. Sessions

| Rule | Value | Why |
|:--|:--|:--|
| Mechanism | **Cookie only** (no Bearer tokens in the MVP) | A token in `localStorage` can be stolen by any XSS bug |
| Cookie | `session`, `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/` | JavaScript can't read it; not sent on cross-site POSTs |
| Value | 32 random bytes; Postgres stores only its SHA-256 hash | A database leak doesn't leak live sessions |
| Lifetime | **30 days, sliding**: `expires_at` is pushed forward at most once a day when the session is used | Buyers stay signed in without a forever-valid cookie |
| Invalidate all | Bump `users.session_version` | Logs a user out everywhere in one update |
| Banned user | `users.banned_at` is set **by hand with SQL** in the MVP (no admin console). Their sessions are deleted and sign-in redirects to `/login?error=account_suspended` | Lets us stop abuse before the admin console exists |
| Cleanup | The background sweeper also deletes sessions whose `expires_at` has passed, once an hour | Keeps the table small; an expired row is already useless |

### Same origin, so cookies are first-party

Render serves the SPA and API on different `*.onrender.com` subdomains, and browsers treat those as different sites ([specs.md §4.3](./specs.md)). The MVP fixes this with a **Render rewrite rule** on the static site: `/api/*` → the backend URL. The browser only ever talks to one origin, so the cookie is first-party and CORS isn't needed.

**Upgrade path:** move both behind a custom domain (`enebamarketplace.lt`) when we buy one. Verify the rewrite proxies cookies correctly at first deploy. If it doesn't, the custom domain becomes a requirement for the MVP.

---

## 4. CSRF protection

CSRF means another website tricking a signed-in buyer's browser into sending a request to our API.

- `SameSite=Lax` already stops cookies on cross-site `POST`, `PATCH` and `DELETE`.
- **Second layer:** every non-`GET` request must carry an `Origin` header equal to `FRONTEND_ORIGIN` ([operations.md](./operations.md)). Otherwise `403 ORIGIN_NOT_ALLOWED`.
- **Exempt:** `POST /api/webhooks/payment` (server-to-server, protected by HMAC).
- The OAuth `state` cookie (5-minute TTL) protects the sign-in redirect ([edge-cases.md 1.2](./edge-cases.md)).

---

## 5. Rate limiting

| Route | Limit | Why |
|:--|:--|:--|
| Everything else | 60 requests / minute / IP (configurable) | Stops scrapers and runaway retries |
| `POST /api/orders/checkout` | 10 / minute / user | Checkout is expensive (locks + provider call) |
| `POST /api/webhooks/payment`, `/healthz`, `/readyz` | Not limited | Few provider IPs; health checks must never fail |

Over the limit → `429 RATE_LIMITED` with `Retry-After`.

**Limit and upgrade path:** the limiter lives in process memory, so it resets on restart and isn't shared between instances. When we run more than one instance, move counters to Redis.

---

## 6. Guarded pages (frontend)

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
