# PR #<number> — Orders and key reveal backend (roadmap PR 16)

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- `backend/internal/orders`: three new routes behind sign-in.
  - `GET /api/orders` — the buyer's order history, newest first, keyset cursor (`created_at DESC, id DESC`), `per_page` default 20, max 50 ([api-contracts.md](../specification/api-contracts.md), US-5.1).
  - `GET /api/orders/:id` — one order with its lines and a `revealed` flag per line; never any codes. Limit 120 / minute / user ([api-conventions.md §5](../specification/api-conventions.md)).
  - `POST /api/orders/:id/keys/reveal` — decrypts every key of one line ([orders.md §7](../specification/orders.md), US-5.2). Limit 10 / minute / user, one audit log line per reveal (never the codes), `revealed_at` stamped only the first time.
- `orders.Config` gets the `keyvault.Vault`; `cmd/api` builds it from the key secrets the config already checks.
- `specification/implementation.md`: PR 15 depends on 16 (table row and graph). The dev mock payment page is specified and added to the roadmap in PR 15 itself.
- `specification/api-contracts.md`: one line saying `itemCount` is the number of keys bought (sum of quantities).

## Why
Buyers need to see their orders and reveal their keys, and the PR 15 return page polls `GET /api/orders/:id`.

## Choices
| Question | Decision |
|:--|:--|
| Build order (PR 15 needs `GET /api/orders/:id`) | Build PR 16 first, then PR 15 on top of it (user: "Do PR 16 first (Recommended)") |
| How to pay with the mock provider in the browser | Dev mock payment page (user: "Dev mock payment page (Recommended)"). It is built in **PR 15**, next to the frontend that uses it, so this PR stays as the roadmap describes |
| Unknown, malformed or someone else's order id, or a line not in the order | `404 ORDER_NOT_FOUND` for all of them (edge case 6.1) |
| `itemCount` in `OrderSummary` | Sum of quantities (2 × one game = 2 items); the spec named the field without saying |
| `GET /api/orders` rate limit | The global per-IP limit; the spec gives no per-user one |
| Bad `cursor` or `per_page` | `400 VALIDATION_FAILED`, like the catalog; `per_page` over 50 is capped |

## Steps
- [ ] Save this plan; fix the roadmap dependency line
- [ ] TDD: list (owner only, newest first, paging, bad cursor), one order (IDOR 404, no codes, `revealed`), reveal (IDOR, wrong line, not completed for each status, codes + steps, `revealed_at` first time only, re-reveal same codes, 11th → 429, `no-store`, audit line without codes, decrypt failure → 500 without the code)
- [ ] Wire the vault in `cmd/api`
- [ ] Checks: gofmt, vet, golangci-lint, `go test -race ./...`, Gitleaks, Trivy, Hadolint, frontend lint + tsc
- [ ] Security reviews (built-in + Sentry) and spec-compliance review
- [ ] Push, open the PR, rename this plan, changelog + index row, watch CI, merge pinned to the head SHA

## Approval
- 2026-12-12: plan approved under the standing instruction to continue the roadmap PR by PR; build order and mock page chosen by the user.
- 2026-12-12: spec review fixes — the mock page mention moves to PR 15 with its own spec section; the wiring snippet, reveal's `VALIDATION_FAILED`, `completedAt` null, the `per_page` cap and the decrypt alert are written into the specs.
