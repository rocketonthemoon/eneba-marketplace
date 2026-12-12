# PR #<number> — Frontend cart, checkout and return page (roadmap PR 15)

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- **`features/cart`**: the cart.
  - The cart is client-side (edge case 4.3). It is saved in `localStorage` per signed-in user. The saved data is validated on load (review fix).
  - Lines merge by product (edge case 4.4).
  - Quantity is capped at the smaller of 10 and the stock. The buyer sees "Only X left" when capped. The cart holds at most 50 products (US-4.1).
  - `CartPage`: lines, quantity, remove, EUR total, empty state. Prices and stock are refreshed from `GET /api/products?ids=…`. A line whose stock dropped shows "Only X available" or "Out of stock — remove to proceed". A deactivated product shows "No longer available". "Proceed to checkout" waits until every line can be bought (US-4.2).
- **`shared/cart`**: a small interface the shared header and `ProductCard` use (count, lines, add, remove). It is provided by `features/cart`, the same shape as `shared/session` (project-structure.md §3.3 rule 1).
- **`features/checkout`**:
  - `CheckoutPage`:
    - an order summary
    - the mandatory EU 14-day withdrawal-waiver checkbox
    - "Pay now", disabled after the first click (edge case 5.2)
    - `POST /api/orders/checkout`, with the `Idempotency-Key` handled by the rules of orders.md §3. The key is kept in `sessionStorage`. The same key is reused for a network retry, which happens automatically (api-conventions.md §7). A new key is made after any 4xx, a 503, a cart change, or the redirect to the payment page.
  - Every checkout error is shown:
    - price changed: the cart is updated
    - out of stock: the line shows what is left
    - product not found: the line is removed
    - pending-order limit: link to `/orders`
    - order already finalized: open that order, or start over if it is `EXPIRED`
    - provider down: retry later
  - `ConfirmationPage` at `/orders/:id/confirmation`. It polls `GET /api/orders/:id` every 2 s for up to 60 s, and its timer is cleared on unmount (review fix). It shows the five states of orders.md §6, always with a link to `/orders` (edge case 5.8). A `COMPLETED` or `NEEDS_FULFILLMENT` order empties the cart. Cancelling keeps the cart.
- **`shared/api/client.ts`**: an opt-in automatic retry for `POST /api/orders/checkout` with the same key (api-conventions.md §7). No other POST changes.
- **The prototype `AppContext`** loses its cart, promo code and `placeOrderStripeTest` (project-structure.md §4.2). The old `CartCheckoutPages.tsx` is split into the new files. The prototype `KeyRevealPage` moves as-is and waits for roadmap PR 18.
- **Dev mock payment page** (user's choice "Dev mock payment page (Recommended)"):
  - It is served only when `PAYMENT_PROVIDER=mock`, which config already refuses in production: `GET /api/dev/mock-checkout/{sessionId}`.
  - The page has two buttons, **Pay** and **Cancel**. Both require sign-in, and the session must belong to the caller's order (otherwise 404).
  - Pay marks the mock session paid and sends the signed `checkout.session.completed` event through our own webhook handler, in-process. It then redirects to `/orders/:id/confirmation`.
  - Cancel redirects to the same page with `?cancelled=1`.
  - The mock checkout URL points at the page.
- **Specs**:
  - Payment-provider.md §4 and api-conventions.md §1 describe the mock page.
  - implementation.md PR 15 lists the page.
  - project-structure.md lists `shared/cart` and the split files.

## Why
Buyers can buy in the browser end to end. With the mock provider, the whole purchase works locally without Stripe.

## Choices
| Question | Decision |
|:--|:--|
| How to pay with the mock provider in the browser | Dev mock payment page (user: "Dev mock payment page (Recommended)") |
| Header and product cards (in `shared/`) need the cart | `shared/cart` interface provided by `features/cart`, as `shared/session` is provided by `features/auth` |
| A line over its stock, or out of stock | "Proceed" stays disabled until the buyer fixes the line, matching "remove to proceed" (US-4.2) |
| One browser, two accounts | The cart is saved per user id, so one buyer never sees another's cart |
| When the cart empties | When the confirmation page sees `COMPLETED` or `NEEDS_FULFILLMENT` for the order. A cancel or an expiry keeps it ("Your items are back in your cart") |
| Wallet, cashback, promo code and PayPal/Apple Pay options on the prototype checkout | Removed from the checkout. They are not in the MVP scope (scope.md), and the server charges only the cart |

## Steps
- [ ] Save this plan
- [ ] Backend (TDD): mock checkout page and routes, mock checkout URL, wiring in `cmd/api`
- [ ] Frontend: cart rules and storage as pure functions, cart provider, cart page, checkout page and idempotency rules, confirmation page, client retry option, header and product card wiring
- [ ] Run the full mock purchase in a real browser; take screenshots of each screen and state; **show them to the user and wait for approval before pushing**
- [ ] Checks: Go (gofmt, vet, golangci-lint, `go test -race`), frontend lint + tsc + build, Gitleaks, Trivy, Hadolint
- [ ] Security reviews (built-in + Sentry) and spec-compliance review
- [ ] Push, open the PR, rename this plan, changelog with screenshots + index row, watch CI, merge pinned to the head SHA

## Approval
- 2026-12-12: plan approved under the standing instruction "Continue always"; mock page and build order chosen by the user earlier.
