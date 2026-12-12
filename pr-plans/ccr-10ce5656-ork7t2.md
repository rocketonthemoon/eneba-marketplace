# PR #<number> — Payment adapters (roadmap PR 11)

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- `backend/internal/payment`: one `PaymentProvider` interface in `provider.go` ([Payment-provider.md §4](../specification/Payment-provider.md), [project-structure.md](../specification/project-structure.md)):
  - `CreateCheckoutSession(ctx, req)`: card payments only, `client_reference_id` = order id, provider idempotency key = order id, lifetime 30 min + 1 min margin (the provider minimum, [orders.md §2](../specification/orders.md)), success URL `/orders/:id/confirmation`, cancel URL the same with `?cancelled=1` ([US-4.3](../specification/userstories/04-cart-checkout.md)).
  - `GetCheckoutSession(ctx, id)` and `ExpireCheckoutSession(ctx, id)` for the sweeper ([orders.md §2, §4](../specification/orders.md)).
  - `VerifyWebhook(payload, signatureHeader)`: HMAC on the raw bytes, 5-minute tolerance, before any JSON decoding ([orders.md §5](../specification/orders.md), edge case 5.7). Returns the event id, type and, for `checkout.session.*`, the session (order id, status, payment status, amount, currency, payment id).
  - Every provider call has a **10 s timeout**; a timeout, network error, 429 or 5xx is `ErrUnavailable`, so checkout can answer `503` (edge case 5.12). An unknown session is `ErrNotFound`.
- `payment/mock` adapter (tests and local runs): sessions in memory, the same `t=…,v1=…` signature as Stripe, and test helpers to mark a session paid and to sign an event.
- `payment/stripetest` adapter on the official SDK `github.com/stripe/stripe-go/v87` (`webhook.ConstructEventWithOptions` for the signature).
- `payment/stripefake`: a small fake Stripe server (create, retrieve, expire a Checkout Session) so the Stripe adapter is tested without a network, and later PRs can reuse it.
- One **shared contract test suite** (`payment/paymenttest`) run against both adapters.
- [orders.md](../specification/orders.md): §2 notes the 1-minute margin; §4's sweeper skips the provider only after `expires_at + 17 min` (was 15).

## Why
PR 12 (checkout), PR 13 (webhook) and the sweeper need one way to talk to the payment provider that works the same in tests, locally and against Stripe Test mode.

## Choices
| Question | Decision |
|:--|:--|
| New dependency | `github.com/stripe/stripe-go/v87` v87.2.0 (approved by the user on 2026-12-12; it pulls in `github.com/shopspring/decimal`) |
| SDK retries | Turned off (`MaxNetworkRetries = 0`). The 10 s budget covers one attempt; checkout answers 503 and the buyer retries, and the sweeper retries on its next run. Keeps the timeout exact |
| Stripe API version mismatch on webhooks | Ignored (`IgnoreAPIVersionMismatch`). The signature is still checked; we read only stable fields. Otherwise every webhook would fail with 403 the day the account's API version changes, and paid orders would wait for the sweeper |
| Config (`PAYMENT_WEBHOOK_SECRET`, `STRIPE_SECRET_KEY`) | Not read by config yet. The adapters take them as constructor arguments; PR 12 adds them to config ([operations.md](../specification/operations.md)) with the checkout route |
| Card only | stripe-go v87 has no `payment_method_types`; `allowed_payment_method_types = [card]` limits the page to cards |
| Session lifetime | `expires_at` = now + 30 min + 1 min, so latency or clock skew can't fall under Stripe's 30-minute minimum. The sweeper rule in orders.md §4 moves from +15 to +17 min to match (approved by the user) |
| Layout and names | As [project-structure.md](../specification/project-structure.md): `PaymentProvider` and `CreateCheckoutSession` in `provider.go`, adapters in `payment/mock` and `payment/stripetest`. The shared suite lives in `payment/paymenttest` so both adapter packages can run it |
| Mock checkout URL | The success URL: there is no fake payment page in the spec. Paying in mock mode is a signed webhook (test helper) |

## Steps
- [x] Save this plan
- [x] Contract test suite (red), then the mock adapter (green)
- [x] Fake Stripe server and the Stripe adapter (green on the same suite)
- [x] Signature (bad, stale, unsigned) and timeout tests on both adapters
- [x] Match the spec's layout and names; update orders.md for the 31-minute session
- [ ] Checks: gofmt, vet, golangci-lint, `go test -race`; Gitleaks, Trivy, actionlint, Hadolint; frontend lint/tsc/build
- [ ] Security reviews (built-in and Sentry) and the spec-compliance review
- [ ] Push, open the PR, changelog, watch CI, merge

## Approval
- 2026-12-12: the user approved adding the Stripe Go SDK. The rest is covered by the standing approval ("always continue": PRs one by one, then commit, watch and merge).
- 2026-12-12: the user chose to keep the 31-minute session and update the spec: the sweeper skips the provider only after `expires_at + 17 min`.
