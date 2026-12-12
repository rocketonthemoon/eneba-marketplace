# PR #<number> — Checkout endpoint (roadmap PR 12)

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- `backend/internal/orders`: `POST /api/orders/checkout` behind the sign-in guard ([US-4.3](../specification/userstories/04-cart-checkout.md), [orders.md §1–3](../specification/orders.md)).
  - Checks first, no database: `Idempotency-Key` header is a UUID, 1–50 lines, quantity 1–10, no repeated product, `unitPriceCents` ≥ 0 (`400 VALIDATION_FAILED`); `waiverAccepted` must be true (`400 WAIVER_REQUIRED`).
  - **Tx 1**, under a per-user advisory lock: look up `(user_id, idempotency_key)`; a hit follows the replay table (§3). Otherwise: at most 2 `PENDING` orders (`409 PENDING_ORDER_LIMIT`); unknown or inactive product (`404 PRODUCT_NOT_FOUND`, `details.items`); any price differs (`409 PRICE_CHANGED`, `details.items` with current prices); lock keys `FOR UPDATE SKIP LOCKED` in `product_id, id` order, one retry before `409 OUT_OF_STOCK` (`details.items` with `available`); keys → `RESERVED`, order `PENDING`, `expires_at = now + 15 min`, total from database prices, waiver time and version, request hash, `EM-YYMMDD-XXXXXX` order number.
  - Provider call after commit: `client_reference_id` and idempotency key = order id, return URLs `/orders/:id/confirmation` (and `?cancelled=1`), 10 s timeout.
  - **Tx 2**: save session id and URL → `201 { orderId, checkoutUrl }`. Provider down → order `EXPIRED`, keys `AVAILABLE` → `503 SERVICE_UNAVAILABLE`.
  - Replays: different body → `422 IDEMPOTENCY_KEY_REUSED`; same body → `200` with the same URL, a provider retry when the URL is missing, `409 ORDER_ALREADY_FINALIZED { orderId, status }` when finished or past `expires_at` (expired on the spot); parallel first requests → one order, never 500 (`23505` is caught and replayed).
- `payment`: `CheckoutRequest.ExpiresAt` is set by orders to `expires_at + 31 min`, so every attempt for one order sends Stripe the same request. The fake Stripe server now refuses a reused idempotency key with different parameters, as Stripe does.
- Config: `PAYMENT_WEBHOOK_SECRET` (required) and `STRIPE_SECRET_KEY` (required with `stripe`, must be a test-mode key) ([operations.md §1](../specification/operations.md)); `.env.example` and `render.yaml` list them. `cmd/api` builds the provider and mounts checkout.
- `httpserver`: checkout's request deadline is 25 s instead of 15 s ([api-conventions.md §8](../specification/api-conventions.md)); checkout is limited to 10 / minute / user (§5).
- Spec: [orders.md](../specification/orders.md) §2 and §4, and every file that repeats the sweeper rule, for the session end below. After the spec-compliance review: `404 PRODUCT_NOT_FOUND` in api-contracts.md, orders.md §1, US-4.3 and the roadmap row; one-line notes in orders.md for the duplicate-product 400, the advisory lock, the paid-at-the-last-moment replay and the non-retryable provider error; project-structure.md points at `orders/checkout.go`.
- The compensating release unlocks keys one product at a time in `product_id` order, the same order checkout locks them, so the two never deadlock.

## Why
Buyers can start paying: keys are reserved for 15 minutes and the browser gets a payment URL (roadmap PR 12; PR 13 turns the payment into sold keys).

## Choices
| Question | Decision |
|:--|:--|
| Provider session end | `expires_at + 31 min` (46 min after checkout), the same on every attempt, so a retry with the same provider idempotency key sends identical parameters, and it is still 31+ min away at any retry inside the reservation. The sweeper still closes it at minute 15; its "provider down for a long time" fallback moves from `expires_at + 17 min` to `+ 32 min` (approved by the user) |
| Unknown or inactive product in the cart | `404 PRODUCT_NOT_FOUND` with `details.items: [{ productId }]` (approved by the user) |
| Past-`expires_at` replay with a session | Expire the session at the provider first (as the sweeper will); provider down → `503`; session no longer open (paid) → order left for PR 13/14, answer `409 ORDER_ALREADY_FINALIZED` with its status |
| Pending-order count and same-key races | A per-user transaction advisory lock makes count + insert one step; `23505` on the idempotency key is still caught and replayed |
| Request hash | SHA-256 of the parsed request re-encoded as JSON, so whitespace or key order don't count as a different cart |
| Non-retryable provider error (for example 400) | Same compensating step as an outage, then `500 INTERNAL` with an alert log |
| Waiver version | `eu-digital-waiver-v1` |
| Provider call after a disconnect | Runs to the end with `context.WithoutCancel` (10 s provider timeout, 5 s for the database writes after it), so a closed browser never leaves keys reserved without a URL |
| Product renamed between a crash and the retry | The provider refuses the changed request; the order is released and the buyer gets `500` (rare: needs a crash and a rename inside 15 min) |
| Test-mode Stripe key | `STRIPE_SECRET_KEY` must start with `sk_test_` or `rk_test_` (operations.md: test-mode only in the MVP) |

## Steps
- [x] Save this plan
- [x] `payment`: `ExpiresAt` on the request; fake Stripe refuses a changed replay (tests first)
- [x] Config: the two payment variables (tests first)
- [x] Checkout tests first (race for the last key, replays, parallel first requests, 422, 400s, 404, 409s, 51 lines, provider down), then the code
- [x] Wire `cmd/api`; spec updates for the session end
- [x] Checks, security reviews, spec-compliance review (fixes for its findings below)
- [ ] Push, open the PR, changelog, watch CI, merge

## Approval
- 2026-12-12: the user chose "End at order + 46 min" for the provider session and `404 PRODUCT_NOT_FOUND` for a gone product. The rest is covered by the standing approval ("always continue": PRs one by one, then commit, watch and merge).
