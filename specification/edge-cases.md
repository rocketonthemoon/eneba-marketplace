# Edge Cases & User Mishaps

Every edge case the MVP buying flow must handle. Organized by where in the journey it happens.

> **Scope:** Only covers what's in the [MVP scope](./scope.md) — Google sign-in, catalog browsing, wishlist, cart, checkout, key reveal, and buyer account. Merchant and Admin edge cases are deferred.
>
> Order states, webhooks and reveal are specified in full in [orders.md](./orders.md); error codes in [api-conventions.md](./api-conventions.md).

---

## 1. Authentication & Sessions

### What can go wrong

| # | Scenario | What happens if we don't handle it | How to handle it |
|:--|:---------|:-----------------------------------|:-----------------|
| 1.1 | **Google OAuth callback fails** (user denies consent, network drops mid-redirect, Google returns an error) | User stuck on a blank page or error URL | Redirect to `/login?error=oauth_failed` with a human-readable message. Never expose raw OAuth errors to the user. |
| 1.2 | **OAuth state/CSRF mismatch** (user opens login in two tabs, or the state cookie expired) | Silent login failure or, worse, session fixation attack | Validate the `state` parameter matches the cookie (signed, single use, 5-minute TTL) and use PKCE + an OIDC nonce. On mismatch, redirect to `/login?error=try_again`. Every sign-in issues a fresh session, so a planted session id is useless ([api-conventions.md §4](./api-conventions.md)). |
| 1.3 | **User's session expires mid-browse** (cookie is stale) | API returns 401 on the next request; user sees broken UI | Frontend interceptor catches 401. If the user **was signed in**: clear local auth state, show "Session expired — please sign in again" toast, redirect to login. If they were never signed in, just show the signed-out UI ([api-conventions.md §6](./api-conventions.md)). |
| 1.4 | **User opens the app in multiple tabs and logs out in one** | Other tabs still show the authenticated UI but API calls fail | On 401 response in any tab, broadcast a logout event via `BroadcastChannel` (or poll `/api/auth/me` on tab focus) and redirect all tabs. |
| 1.5 | **Duplicate Google account with different email** (user changed their primary Google email) | Could create a second `users` row for the same person | Match on `oauth_accounts.provider_user_id` (Google's stable sub), not email. Update `users.email` if it changed — unless another user already has that email: then keep the old one, log it, and still sign in. A **new** sub whose email belongs to an existing user is refused (`oauth_failed`); accounts are never merged by email ([api-conventions.md §4](./api-conventions.md)). |
| 1.6 | **Backend cold start during OAuth callback** (Render wakes up slowly, Google callback times out) | Google's redirect arrives, but the Go server takes 10–50s to respond. The browser may time out or the user might click the link again. | Set Render's health check grace period generously. If the callback times out, the user clicks "Sign in" again — the OAuth state cookie handles this safely. |

---

## 2. Catalog & Search

| # | Scenario | What happens if we don't handle it | How to handle it |
|:--|:---------|:-----------------------------------|:-----------------|
| 2.1 | **Search query returns zero results** | User sees an empty page and thinks the site is broken | Show a "No products found" message with suggestions: clear filters, try different keywords, browse categories. |
| 2.2 | **Search with special characters or SQL-ish input** (`'; DROP TABLE--`) | SQL injection if input isn't parameterized | All queries use `pgx` parameterized queries (`$1`, `$2`). Never interpolate user input into SQL strings. |
| 2.3 | **Product page loaded but product was deactivated since** (stale cache / deep link) | 404 or confusing "not available" state | Return 404 from API with `{ "error": { "code": "PRODUCT_NOT_FOUND" } }`. Frontend shows a friendly "This product is no longer available" page with a link back to the store. |
| 2.4 | **Very long search query or filter abuse** (thousands of characters) | Potential performance hit or unexpected Postgres behavior | Truncate search input to 200 characters. Validate filter values against allowed enums (platform, region, product_type, genre). |
| 2.5 | **User navigates to a product slug that never existed** | Unhandled 404 | Same as 2.3 — the API returns 404, the frontend shows a not-found page. |
| 2.6 | **Product has zero available keys** | User sees a price but can't buy | Show "Out of stock" badge on the product card and disable the "Add to Cart" button. Display live `available_count` on the detail page. |

---

## 3. Wishlist

| # | Scenario | What happens if we don't handle it | How to handle it |
|:--|:---------|:-----------------------------------|:-----------------|
| 3.1 | **User adds the same product to wishlist twice** (double-click, slow network) | Duplicate insert error from Postgres | `INSERT INTO wishlists ... ON CONFLICT DO NOTHING`. Return 200 either way. |
| 3.2 | **User adds to wishlist (or cart) while not logged in** | 401 from API, action is lost | Frontend shows a "Sign in to continue" prompt and returns to the same page after sign-in. |
| 3.3 | **Wishlisted product gets deactivated** | Wishlist shows a ghost product | On wishlist fetch, keep only products with `is_active = true` (read through the catalog package). Silently exclude deactivated items. Optionally show "1 item is no longer available" notice. |

---

## 4. Cart

| # | Scenario | What happens if we don't handle it | How to handle it |
|:--|:---------|:-----------------------------------|:-----------------|
| 4.1 | **User adds more quantity than available keys** | Checkout will fail with an obscure stock error | Validate stock on add-to-cart (read `available_count`). Cap quantity at available stock. Show "Only X left" if they try to add more. |
| 4.2 | **Stock drops between adding to cart and clicking checkout** (someone else bought the keys) | Cart shows items that can no longer be fulfilled | Re-validate stock at checkout time. If insufficient, return `409 OUT_OF_STOCK` with details of which items failed. Frontend shows which items need updating. |
| 4.3 | **Cart stored in client state and user clears browser data** | Cart is lost | Acceptable for MVP — cart is client-side, kept in the browser per signed-in user. Document this. Future: persist cart server-side. |
| 4.4 | **User adds the same product twice from different pages** (product card + product detail page) | Duplicate cart entries | Frontend cart logic merges by `product_id` — increment quantity, don't add a second row. |
| 4.5 | **Price changes between add-to-cart and checkout** | User charged a different amount than they expected | At checkout, re-fetch current prices from the DB. If the price differs from what the frontend sent, return `409 PRICE_CHANGED` with the new price. Never silently charge a different amount. |

---

## 5. Checkout & Payment (most critical)

| # | Scenario | What happens if we don't handle it | How to handle it |
|:--|:---------|:-----------------------------------|:-----------------|
| 5.1 | **Two buyers race for the last key** | Both get the same key, or both get charged but one gets nothing | `SELECT ... FOR UPDATE SKIP LOCKED ORDER BY product_id ASC, id ASC`. The first transaction locks the key; the second sees no available rows. Because `SKIP LOCKED` can also skip keys that are about to be released, the API retries the lock once before returning `409 OUT_OF_STOCK`. |
| 5.2 | **Buyer double-clicks the checkout button** | Two orders created, keys double-reserved | Frontend disables the button on first click. Backend enforces `UNIQUE (user_id, idempotency_key)` — the second request returns the existing order. |
| 5.3 | **Buyer closes the browser after clicking "Pay" but before completing payment** | Keys stay RESERVED and the order stays PENDING forever | Once `expires_at` (15 min) passes, the sweeper (at startup, then every 60 s) asks the provider: if the session is still open it **expires it there first**, so the buyer can no longer pay, then moves the order to `EXPIRED` and releases its keys in one transaction ([orders.md §2, §4](./orders.md)). |
| 5.4 | **Payment webhook arrives before the checkout response reaches the browser** | Order completed before the user even sees the checkout URL — confusing UX | Acceptable: the user is redirected to the payment page, which shows "already paid". On return, the frontend checks order status and shows the success page. |
| 5.5 | **Payment webhook arrives after the 15-min reservation expired** | Reserved keys were released and may have been sold to someone else | The order is `EXPIRED`; a success webhook still wins. Allocate fresh keys in the same transaction → `COMPLETED`. If none available → `NEEDS_FULFILLMENT`. Never silently lose the buyer's money. This is now **rare**: the sweeper expires the provider session before releasing keys ([orders.md §2](./orders.md)), so it only happens when a payment races the expiry. A short line is retried up to 3 times before `NEEDS_FULFILLMENT`. |
| 5.6 | **Payment webhook is replayed by the provider** (duplicate delivery) | Order fulfilled twice — double key assignment | `INSERT INTO webhook_events(provider, event_id) ON CONFLICT DO NOTHING` **in the same transaction as fulfilment**. If the insert did nothing, skip processing and return 200. If fulfilment fails, the whole transaction (dedup row included) rolls back so the retry is processed. |
| 5.7 | **Payment webhook has an invalid HMAC signature** (or a replayed old one) | Processing a forged webhook — fake fulfillment | Cap the body at 64 KB, verify the HMAC on the raw bytes with a 5-minute timestamp tolerance, before any JSON decoding or database write. Return `403 INVALID_SIGNATURE`. Log the attempt. |
| 5.7a | **Paid amount or currency doesn't match the order** | Buyer underpays and still gets keys | Compare the webhook's amount and currency with `orders.total_cents` and EUR before fulfilling. On mismatch → `NEEDS_FULFILLMENT` + alert log. |
| 5.7b | **Webhook for an unknown order, or an event type we don't handle** | Provider retries forever if we error; or a real payment is silently dropped | Orders are matched by `client_reference_id`, so "unknown" really means unknown. Store the event with its raw payload and return 200. An unknown order also raises an alert ([operations.md §6](./operations.md)), as [orders.md §5](./orders.md) says. |
| 5.7c | **Failure webhook arrives after a success** (or for an expired order) | A paid order gets cancelled and keys released | Only `checkout.session.expired` counts as a failure, and it only changes a `PENDING` order. A declined card attempt (`payment_intent.payment_failed`) is ignored — the buyer can retry on the same page ([orders.md §5](./orders.md)). |
| 5.7d | **A webhook never arrives** (backend asleep longer than the provider retries, or a provider outage) | The buyer paid, but the order expires and their money is lost | Before expiring an order, the sweeper asks the provider for the session; a paid session is fulfilled exactly like the webhook would ([orders.md §4](./orders.md)). |
| 5.7e | **One buyer holds a product's whole stock** (keeps starting checkouts without paying) | Others see "out of stock" for 15-minute stretches | At most 2 `PENDING` orders per user; a third gets `409 PENDING_ORDER_LIMIT` ([orders.md §1](./orders.md)). |
| 5.8 | **Buyer's network drops between payment and return redirect** | Buyer paid but thinks it failed; may try to buy again | The orders page shows the completed purchase. Add a "Check your orders" link on error/timeout screens. Reusing the old idempotency key returns `409 ORDER_ALREADY_FINALIZED` with the order id. |
| 5.8a | **Same idempotency key, different cart** (cart edited after a failed attempt) | Buyer gets the old order instead of what's in the cart | The browser makes a new key after any 4xx or cart change. The server stores a request hash and returns `422 IDEMPOTENCY_KEY_REUSED` on mismatch ([orders.md §3](./orders.md)). |
| 5.9 | **EU withdrawal waiver checkbox not checked** | Legally, the buyer can demand a refund for 14 days after purchase (even after revealing the key) | Reject checkout with `400 WAIVER_REQUIRED`. Frontend makes this a required checkbox. Backend validates server-side — never trust client-only validation. |
| 5.10 | **Cart total doesn't match sum of items** (frontend/backend disagreement) | Overcharge or undercharge | Backend computes `total_cents` from the DB-fetched prices at checkout time. Ignore the frontend's total entirely — it's for display only. |
| 5.11 | **Backend crashes between reserving keys and creating the checkout session** | Keys stay RESERVED for an order with no checkout URL | Reservation and order commit together (Tx 1), so there is never a reservation without an order. The sweeper expires the order and frees the keys after 15 min. A retry with the same idempotency key resumes it. |
| 5.12 | **Payment provider sandbox is down** | Checkout request hangs or errors | Set a 10-second timeout on the provider API call. On timeout or 5xx, return `503 SERVICE_UNAVAILABLE` to the buyer with "Payment service temporarily unavailable, please try again." Release the keys immediately with a compensating transaction: order → `EXPIRED`, keys → `AVAILABLE` ([orders.md §1](./orders.md)). |

---

## 6. Key Reveal

| # | Scenario | What happens if we don't handle it | How to handle it |
|:--|:---------|:-----------------------------------|:-----------------|
| 6.1 | **User tries to reveal a key for someone else's order** (IDOR) | Leaks another buyer's key | Handler checks `order.user_id == authenticated_user.id`. Return `404` (not `403` — don't confirm the order exists). |
| 6.2 | **User reveals the same key multiple times** (clicks Reveal repeatedly) | Plaintext gets cached somewhere to "save work" and leaks | Decrypt on **every** reveal — it costs microseconds. Never cache or store plaintext. Stamp `revealed_at` only the first time. |
| 6.3 | **`KEY_ENCRYPTION_SECRET` env var is missing or rotated** | Keys can't be decrypted — all reveals fail | Config loader fails fast on startup if the secret is missing. Rotation is staged: every ciphertext starts with a version byte, the old secret stays available as `KEY_ENCRYPTION_SECRET_PREVIOUS`, and a job re-encrypts keys in batches — never storing plaintext, even temporarily ([operations.md §1](./operations.md)). The secret is also kept in the team password manager. |
| 6.2a | **A stolen session is used to pull every key** | All of a buyer's keys leak quietly | Reveal is limited to 10 per minute per user, every reveal writes an audit log line (never the codes), and responses carry `Cache-Control: no-store` ([orders.md §7](./orders.md)). |
| 6.4 | **User tries to reveal a key on a PENDING, EXPIRED or NEEDS_FULFILLMENT order** | Shouldn't see a Reveal button, but could call the API directly | Only allow reveal on `COMPLETED` orders. Return `400 ORDER_NOT_COMPLETED` otherwise. |
| 6.5 | **User copies the key wrong** (partial select, typo when manually entering) | User thinks the key is invalid | Show the key in a monospace font with a one-click "Copy to clipboard" button. Optionally group long keys with hyphens for readability. Show activation steps next to the key. |

---

## 7. Buyer Account & Settings

| # | Scenario | What happens if we don't handle it | How to handle it |
|:--|:---------|:-----------------------------------|:-----------------|
| 7.1 | **User sets username to something offensive or already taken** | Display issues, impersonation risk | Rely on the `UNIQUE (lower(username))` constraint (no check-then-update race) and return `409 USERNAME_TAKEN`. Sanitize for XSS (no HTML/script injection in display name). Moderate content later (out of MVP scope, but sanitize now). |
| 7.2 | **User changes language to Lithuanian but API errors are in English** | Inconsistent UX | Return error codes (`PRODUCT_NOT_FOUND`, `OUT_OF_STOCK`) from the API. Frontend maps codes to localized strings. Never send user-facing text from the backend. |
| 7.3 | **User deletes their browser cookies and can't access orders** | They think their purchases are lost | Orders are tied to their Google account, not the browser. Signing in again restores everything. Add a note: "Sign in to see your orders." |

---

## 8. Infrastructure & Cross-Cutting

| # | Scenario | What happens if we don't handle it | How to handle it |
|:--|:---------|:-----------------------------------|:-----------------|
| 8.1 | **Backend cold start on first request** (Render spin-up) | 10–50 second delay; user thinks the site is dead | Frontend loads the SPA shell from CDN instantly. API calls show skeleton loaders. Banner at 5 s, "Retry Connection" button at 20 s, automatic retries until 60 s ([api-conventions.md §7](./api-conventions.md)). |
| 8.2 | **Postgres connection pool exhausted** (too many concurrent requests) | All API calls fail with connection errors | Set `pgxpool` max connections to a reasonable limit (e.g., 10 for free tier). A request waits at most 2 s for a connection, then gets `503`. `statement_timeout` and `lock_timeout` stop one slow query from holding a connection ([api-conventions.md §8](./api-conventions.md)). `/readyz` reports only ready / not ready. |
| 8.3 | *(Deferred — no browser uploads in the MVP)* **R2 presigned URL expires before the user uploads** (slow network, user walked away) | Upload fails silently | Set a 60-second TTL on presigned URLs. Frontend catches the 403 from R2 and requests a fresh URL automatically. |
| 8.4 | *(Deferred — no browser uploads in the MVP)* **User uploads a non-image file renamed to `.jpg`** | Corrupt or malicious file stored in R2 | Validate MIME type server-side when generating the presigned URL (`Content-Type` condition). R2 rejects mismatched uploads. |
| 8.5 | **API rate limit hit** (user refreshes aggressively, or a bot scrapes the catalog) | Resource exhaustion; real users can't access the site | In-process per-IP rate limiter in middleware (limits in [api-conventions.md §5](./api-conventions.md); webhooks and health checks exempt). The client IP comes from `X-Forwarded-For` at a trusted proxy position (`TRUSTED_PROXY_HOPS` from the right, or `TRUSTED_RELAY_HOPS` further left when that entry is the store site, [api-conventions.md §5](./api-conventions.md)), never the leftmost entry. Return `429 RATE_LIMITED` with a `Retry-After` header; the SPA waits that long. |
| 8.6 | **XSS via product data or user-submitted fields** | Script injection in another user's browser | Escape all dynamic content in React (JSX does this by default). Never use `dangerouslySetInnerHTML`. Sanitize `activation_steps` JSON before rendering. A strict Content-Security-Policy is the second layer ([api-conventions.md §9](./api-conventions.md)). |
| 8.7 | **CORS misconfiguration** | Frontend can't talk to the backend, or any origin can | The MVP serves the API on the same origin (Render rewrite), so CORS is off. If it is ever needed, allowlist only the exact frontend origin — never `*` with credentials. |
| 8.8 | **Cross-site request forgery** (another site makes the buyer's browser call our API) | Unwanted checkout or profile change | `SameSite=Lax` cookie + `Origin` check on every request other than GET and HEAD ([api-conventions.md §4](./api-conventions.md)). |

---

## Summary by Severity

The most dangerous edge cases — where real money or real keys are at risk:

| Risk level | Edge cases | Why they're critical |
|:-----------|:-----------|:--------------------|
| **Money loss** | 5.5, 5.7a, 5.7c, 5.8, 5.10, 5.12 | Buyer pays but doesn't get a key, or gets charged the wrong amount |
| **Key theft / duplication** | 5.1, 5.6, 6.1 | Two people get the same key, or someone accesses another buyer's key |
| **Security** | 1.2, 2.2, 5.7, 7.1, 8.6, 8.7, 8.8 | Session fixation, SQL injection, forged webhooks, XSS |
| **Data loss** | 6.3 | Encryption key rotation breaks all reveals |
| **Bad UX (recoverable)** | 1.1, 1.3, 2.1, 4.2, 5.3, 8.1 | Confusing errors, stale state, cold starts |
