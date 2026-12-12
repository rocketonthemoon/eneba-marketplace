# PR #<number> — Expiry sweeper and housekeeping (roadmap PR 14)

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- `backend/internal/orders/sweeper.go` ([US-4.5](../specification/userstories/04-cart-checkout.md), [orders.md §2, §4](../specification/orders.md), edge cases 5.3, 5.7d).
  - `RunSweeper(ctx)`: one run at once (startup), then every 60 s until shutdown.
  - `Sweep(ctx)`: one run. Takes `pg_try_advisory_lock` on its own connection; another instance holding it → the run is skipped. Reads up to 100 `PENDING` orders with `expires_at < now()`, oldest first, without locking, and handles each on its own:
    - **Ask the provider first** (outside any transaction, 10 s), only when the order has a `provider_checkout_id` and `now() ≤ expires_at + 32 min`:
      - paid → the success path (`MarkPaid`, the same code the webhook runs) → `COMPLETED`
      - open → expire the session at the provider, then the order
      - expired, or unknown to the provider → expire the order
      - unreachable → skip the order until the next run
    - **One short transaction per order:** guarded `PENDING → EXPIRED`, keys released in `product_id, id` order (the code checkout's compensating step and the webhook already use).
    - Past `expires_at + 32 min`: expire without asking the provider.
  - **Housekeeping in the same run:** delete `sessions` past `expires_at`, and `webhook_events` older than 90 days.
- `cmd/api`: starts the sweeper with the server, and stops it before the pool closes.

## Why
Abandoned checkouts must give their keys back within a minute of expiry, even right after the free instance wakes up. A payment whose webhook never came must still complete the order (roadmap PR 14).

## Choices
| Question | Decision |
|:--|:--|
| Expiring the session fails because it is no longer open (paid in that instant) | Read the session again: paid → the success path; otherwise skip until the next run |
| Session `complete` but not `paid` | Skip and log (cards only in the MVP, so it should not happen) |
| Alert "provider unreachable for an order past `expires_at + 32 min`" (operations.md §6) | Raised when the sweeper expires an order that has a session without asking the provider, because 32 min have passed |
| A run that fails | Logged with `"alert": true`; the next run tries again |
| Connections | The run holds one connection for the lock, the reads and each order's transaction (the pool has 10) |

## Steps
- [x] Save this plan
- [x] Tests first (real Postgres): open session → expired at the provider, keys released; paid session, no webhook → `COMPLETED`; provider down → skipped, then expired after `expires_at + 32 min` with an alert; two sweepers at once → one runs; old sessions and webhook rows deleted, fresh ones kept; not-yet-expired orders untouched; the startup run frees keys at once; the "paid while expiring" race
- [x] Code: `orders/sweeper.go`, `cmd/api` wiring (with a serve test: the startup run cleans up at once)
- [ ] Checks, security reviews, spec-compliance review
- [ ] Push, open the PR, changelog, watch CI, merge

## Approval
- 2026-12-12: covered by the standing approval ("always continue": PRs one by one, then commit, watch and merge). No new dependency; the choices follow the spec's rules.
