# PR #<number> — Orders page and key reveal (roadmap PR 18a)

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- **Roadmap split** (user's choice "Two PRs"): implementation.md splits PR 18 into:
  - **18a** (this PR): the orders page and key reveal.
  - **18b**: account, settings, the en/lt language switch across the MVP screens, and the home page's hero slides from the most-bought products (`sort=popular`).
- **`features/orders`** on real data (US-5.1–5.3, edge cases 6.4 and 6.5):
  - **List:** `/orders` lists `GET /api/orders`, newest first, with "Load more" on the cursor. Each order shows its number, date, total, status badge (Completed green, Pending yellow, Expired grey, Needs fulfillment orange) and key count.
  - **Order details:** opening an order loads `GET /api/orders/:id` for its lines (cover, title, platform, quantity, unit price).
  - **Reveal Key:** one button per line, only on `COMPLETED` orders. It calls `POST /api/orders/:id/keys/reveal`.
    - The codes are shown in a monospace font, grouped in blocks of 5 when they have no dashes. Each has a **Copy** button that copies the raw value and says "Copied!" for 2 s. The activation steps are shown alongside.
    - Codes stay in the page's memory only, never in storage.
  - **Errors:** pending, expired and needs-fulfillment orders explain why there is no key yet. Errors map by code: `ORDER_NOT_COMPLETED`, `ORDER_NOT_FOUND`, `RATE_LIMITED` (wait a minute), and network.
  - **Types:** `OrderStatus` covers all four states from orders.md, and order, order line and product ids are branded types (the PR 18 review fix).
- **Prototype pages:**
  - The prototype orders page in `PortalPages.tsx` is replaced.
  - The prototype `KeyRevealPage.tsx` is moved (`git mv`) into the real reveal component, `RevealedKeys.tsx`. Its content is rewritten, so git shows the move as a delete and an add.
  - `/key-reveal` redirects to `/orders`.
  - No file is deleted.
- **Specs:** implementation.md (the 18a/18b split), project-structure.md (files).

## Why
Buyers who paid can find their orders and get their keys in the browser.

## Choices
| Question | Decision |
|:--|:--|
| One PR or two | Two (user) |
| i18n scope (18b) | MVP screens with a small en/lt dictionary, no new dependency (user) |
| Home hero slides (18b) | Most-bought products via the existing `sort=popular` (user's idea, no backend change) |
| Where are codes kept | Only in the open order's component state; they are gone when you leave the page. Re-reveal decrypts again (edge case 6.2) |
| Sign-in note (edge case 7.3) | Already on the login page ("Sign in with Google to see your … orders and keys") |

## Steps
- [ ] Save this plan; record the split in implementation.md
- [ ] Pure functions first (status badge, code grouping, reveal error copy), then api, page and reveal component
- [ ] Real browser run with the mock provider: list, load more, open an order, reveal, copy, a pending order; screenshots; **show the user and wait for approval before pushing**
- [ ] Checks: frontend lint + tsc + build, Go tests, Gitleaks, Trivy, Hadolint
- [ ] Security reviews (built-in + Sentry) and spec-compliance review
- [ ] Push, open the PR, rename this plan, changelog with screenshots + index row, watch CI, merge pinned to the head SHA

## Approval
- 2026-12-12: split and scope chosen by the user ("Two PRs", "MVP screens", hero slides from most-purchased products); plan under the standing instruction "Continue always".
