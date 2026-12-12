# PR #<number> — Payment webhook and fulfilment (roadmap PR 13)

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- `backend/internal/payment/webhook.go`: `POST /api/webhooks/payment` ([US-4.4](../specification/userstories/04-cart-checkout.md), [orders.md §5](../specification/orders.md)).
  - No session, no `Origin` check, no per-IP limit (already exempt in `httpserver`); 64 KB body cap (global limit, `413`).
  - Signature checked on the raw bytes by the provider adapter before any decoding or database write. Bad, missing or stale signature → `403 INVALID_SIGNATURE`, logged.
  - One transaction: `INSERT INTO webhook_events (provider, event_id, event_type, order_id, payload) … ON CONFLICT DO NOTHING`. Duplicate → `200`. `checkout.session.completed` with `payment_status = paid` → `Fulfiller.MarkPaid`; `checkout.session.expired` → `Fulfiller.MarkFailed`; anything else → stored, `200`.
  - Unknown order (`client_reference_id` matches nothing) → `200` and an `"alert": true` log, for any event that would change an order (orders.md §5; edge-cases 5.7b aligned after the spec-compliance review). Any error → rollback (dedup row too), `500` with an alert log, so the provider retries.
- `backend/internal/orders/fulfil.go`: the transition table ([orders.md §4](../specification/orders.md)), inside the webhook's transaction, order locked `FOR UPDATE`, every change guarded by status.
  - Success on `PENDING`: amount and currency must equal `total_cents` and EUR, else `NEEDS_FULFILLMENT` (`AMOUNT_MISMATCH`) and reserved keys → `AVAILABLE`. Otherwise reserved keys → `SOLD` in `product_id, id` order; the count must equal the ordered quantity, else roll back to `NEEDS_FULFILLMENT` (`KEY_COUNT_MISMATCH`). `products.sold_count` goes up by each line's quantity in `product_id` order.
  - Success on `EXPIRED` (late payment): fresh `AVAILABLE` keys for every line, `FOR UPDATE SKIP LOCKED`, up to 3 tries; still short → nothing allocated, `NEEDS_FULFILLMENT` (`NO_KEYS`).
  - Every success writes `paid_amount_cents`, `paid_currency`, `provider_payment_id`, `completed_at` in the same transaction, whatever the result. `NEEDS_FULFILLMENT` logs an alert.
  - Success on `COMPLETED` / `NEEDS_FULFILLMENT` and failure on anything but `PENDING` → ignored.
  - Failure on `PENDING` → `EXPIRED`, keys → `AVAILABLE` (the same release code checkout's compensating step uses).
- `cmd/api`: mounts the webhook with the orders service as its `Fulfiller`.

## Why
A payment must turn into sold keys exactly once, and a forged, replayed, underpaid or late webhook must never give away keys or lose a buyer's money (roadmap PR 13; PR 14 adds the sweeper).

## Choices
| Question | Decision |
|:--|:--|
| `Fulfiller` signature | `MarkPaid(ctx, tx, orderID, session)` and `MarkFailed(ctx, tx, orderID)`. The session carries the amount, currency and payment id the success path must check and store. `project-structure.md`'s example is updated to match |
| Keys after `KEY_COUNT_MISMATCH` | Released to `AVAILABLE` like after `AMOUNT_MISMATCH`, so they never stay stuck on an order no sweeper looks at |
| A correctly signed body that isn't a valid event | `400 VALIDATION_FAILED`, logged, nothing stored (a retry would send the same bytes) |
| `200` body | `{ "received": true }` |
| Late-payment retries | 3 tries in the same transaction, 50 ms apart (as checkout's retry) |

## Steps
- [x] Save this plan
- [x] Tests first (real Postgres): invalid HMAC → 403 and no rows; replay → fulfilled once; declined-card event changes nothing; wrong amount → `NEEDS_FULFILLMENT` with evidence; unknown order → 200 + alert; late payment with and without keys (3 tries); expired event; ignored transitions; stock counters hold after every path; mock end to end (checkout → pay → webhook → `COMPLETED`)
- [x] Tests first, then the code: `orders/fulfil.go`, `payment/webhook.go`, `cmd/api` wiring, spec example
- [x] Checks, security reviews, spec-compliance review (fix: alert for every unknown order; orders.md §4 notes the key release on `KEY_COUNT_MISMATCH`)
- [ ] Push, open the PR, changelog, watch CI, merge

## Approval
- 2026-12-12: covered by the standing approval ("always continue": PRs one by one, then commit, watch and merge). No new dependency; the choices above follow the spec's rules.
