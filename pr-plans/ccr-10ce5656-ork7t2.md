# PR #<number> — Frontend: catalog and wishlist on real data (roadmap PR 10)

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- `shared/money`: `formatCents()` (EUR from integer cents) and `discountPercent()`. Every price on these pages is integer cents from the API.
- `shared/types`: `ProductSummary` and `ProductDetail` exactly as api-contracts.md. The mock `Product`, `Offer` and `SortOption` types go (sellers, cashback, "watching" counts are deferred features).
- `features/catalog`:
  - `api.ts`: `GET /api/products`, `/api/products/autocomplete`, `/api/products/:slug`.
  - `storeQuery.ts`: pure functions from the URL to API filters and back. Unknown values are dropped (US-2.3); prices in the URL are euros, sent as cents.
  - Store page: filters, search and sort live only in the URL (`?q=witcher&type=game&platform=Steam&in_stock=true&sort=price_asc`). It fetches 24 at a time with **Load more** (cursor); any change starts again from page one (US-2.1–2.5). Skeletons while loading; "No products found" with ways out (edge case 2.1).
  - Header search: autocomplete after 250 ms, up to 5 suggestions with cover, title and price; Enter goes to `/store?q=` (US-2.2).
  - Home page: three API-driven rows (popular, top games, gift cards).
  - Product page: every field of US-2.6 with live stock, activation steps, discount; unknown or inactive slug → "This product is no longer available" (edge cases 2.3, 2.5).
- `features/wishlist`: `api.ts`, a provider holding the saved ids, `WishlistHeart` (optimistic add and remove, rolled back on error, US-3.1–3.2), and the `/wishlist` page on `GET /api/wishlist` (US-3.3; empty-state message).
- Signed out: the heart and **Add to Cart** open a "Sign in to continue" prompt that comes back to the same page (edge case 3.2).
- Out of stock: badge on the card and a disabled **Add to Cart** (edge case 2.6).
- Review fixes: `loading="lazy"` on product images; the wallet and settings tabs read the URL instead of copying it into state with an effect.

## Why
US-2.x and US-3.x: buyers browse, search and save real products.

## Choices
| Question | Decision |
|:--|:--|
| New dependency? | None. No test runner (not approved); the rules sit in pure functions and are checked in a real browser with screenshots |
| `ProductCard` is needed by catalog and wishlist | It moves to `shared/ui` (project-structure §3.3 rule 3: a second feature needs it). The wishlist heart is passed in, so `shared/` still imports no feature and catalog and wishlist don't import each other in a loop |
| Header search needs catalog's autocomplete | The header (shared) takes the search box through a slot that `app/` fills from `features/catalog`, the same shape as `shared/session` |
| Header wishlist count | Dropped: the count lives in `features/wishlist` and the header can't read it. The heart still links to `/wishlist` |
| Cart | Still the prototype mock until the cart PR. **Add to Cart** keeps calling it, now built from a `ProductSummary` |
| Static home content (hero slides, quick categories, genres) | Kept in `shared/mocks/catalog.ts` as marketing content, not product data; quick-category platforms fixed to the API's list (`PlayStation`, `Xbox`, …) |
| Region filter | The API's `LITHUANIA` / `GLOBAL` list |

## Steps
- [ ] Save this plan
- [ ] Money, types, catalog API and the URL helpers
- [ ] Shared card, sign-in prompt, wishlist provider and heart
- [ ] Store, home, product and wishlist pages; header search; tab fixes
- [ ] Browser check against the real backend; screenshots saved and shown
- [ ] Checks: frontend lint, `tsc`, build; backend race tests; Gitleaks, Trivy, actionlint, Hadolint
- [ ] Security reviews (built-in and Sentry) and the spec-compliance review
- [ ] Push, open the PR, changelog, watch CI, merge

## Approval
- 2026-12-12: plan covered by the standing approval ("always continue": PRs one by one, then commit, watch and merge). No new dependency and no spec divergence.
