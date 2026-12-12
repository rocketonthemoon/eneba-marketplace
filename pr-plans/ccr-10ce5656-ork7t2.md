# PR #<number> — Account, settings and home hero on real data (roadmap PR 18b)

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- **Account overview (`/account`, US-6.1):** loads `GET /api/account` and shows:
  - the avatar (Google picture, or initials when there is none)
  - full name, username (or a "Set a username" link), email, and the date the account was made
  - links to `/settings` and `/orders`
  - The prototype's "complete your profile" bar and fake recent purchases go. The balance card stays, view-only inside `MaintenanceZone` (the wallet is out of the MVP).
- **Settings, My Details tab (US-6.2):**
  - Full name and username are editable and saved with `PATCH /api/account`. Only changed fields are sent.
  - The username is lowercased as it is typed.
  - On success there is a toast, and the header shows the new name at once.
  - On `400 VALIDATION_FAILED` each bad field gets an inline error. On `409 USERNAME_TAKEN` the username field shows "Username already taken".
  - The email is shown read-only.
  - The header's avatar menu gets a "Settings" link in place of the removed "complete your profile" bar, which was its only way to `/settings`.
  - The prototype's country, currency, VAT and company fields go, because no spec has them.
- **Settings, other tabs:** Linked accounts, Security (2FA) and Notifications stay visible but view-only behind `MaintenanceZone` (user's choice), like the Wallet and Enebium pages.
- **Wallet page:** moves to `deferred/WalletPage.tsx` with `git mv` (project-structure.md §4). Overview and settings become `features/account/AccountPage.tsx` and `SettingsPage.tsx`.
- **Session:** `Session` gets `updateUser(user)`, so a saved profile updates the header without reloading.
- **Home hero:** the slides are the top 10 most-bought products (`GET /api/products?sort=popular&per_page=10`, ranked by `sold_count`). Each shows its cover, title and price, and links to the product page.
  - It can be swiped. On phones one slide fills the width and the strip snaps from slide to slide (CSS scroll snapping, no new dependency). On desktop the large slide can be dragged left or right, and the next three slides sit beside it as strips.
  - Dots show which of the 10 is current, and pick one.
  - While loading, a skeleton strip shows.
  - On an error or an empty catalogue the hero is left out; the rows below already show their own errors.
- **Static navigation out of mocks:**
  - `shared/mocks/catalog.ts` → `features/catalog/navigation.ts` (quick categories, genre tiles; the hard-coded hero slides go).
  - `shared/mocks/categoryMenu.ts` → `shared/layout/categoryMenu.ts`. Its genre entries now use `?genre=` instead of a text search.
  - `shared/mocks/` is then empty.
- **Prototype leftovers in `AppContext`:** the profile-completion figure, prototype orders, and the linked-account, 2FA and notification toggles all go. Language, wallet and Enebium state stay: the language state moves out in 18c, and wallet and Enebium are deferred.
- **Specs:**
  - implementation.md: 18 split into 18a, 18b and 18c; the graph updated; PR 19 now depends on 18c.
  - project-structure.md: the file moves, and `shared/mocks/` gone.
  - US-6.1: the balance card note.

## Why
`/account` and `/settings` still show prototype data and the home hero is hard-coded; US-6.1, US-6.2 and the roadmap's "no mock data left" need real data.

## Choices
| Question | Decision |
|:--|:--|
| One PR or two | Split: 18b (this) and 18c (en/lt dictionaries and the language switch) (user) |
| Linked accounts, 2FA, notifications tabs | Visible, view-only behind `MaintenanceZone` (user) |
| Language selector in Settings | In 18c with the dictionaries, so picking Lithuanian changes the UI at once (US-6.3) |
| Hero when the API fails or the catalogue is empty | Left out; no fallback images |
| Hero size and behaviour | Top 10, swipeable (user) |
| Where static navigation lives | Next to its only reader: `features/catalog/navigation.ts`, `shared/layout/categoryMenu.ts`; no new folder |

## Steps
- [x] Save this plan; split PR 18 in implementation.md
- [x] Pure functions first: the PATCH body holds only changed fields; username lowercasing; error code → field messages; join date text; hero slides from a product list
- [x] Account API calls, overview page, settings page, `updateUser` in the session
- [x] Wallet to `deferred/`; routes
- [x] Home hero from best-sellers; navigation files moved; menu genre links
- [x] AppContext and header leftovers removed; specs updated
- [ ] Real browser run; screenshots; **show the user and wait for approval before pushing**
- [ ] Checks: frontend lint + tsc + build, Go lint + `go test -race`, Gitleaks, Trivy, Hadolint
- [ ] Security reviews (built-in + Sentry) and spec-compliance review
- [ ] Push, open the PR, rename this plan, changelog with screenshots + index row, watch CI, merge pinned to the head SHA

## Approval
- 2026-12-12: the user chose "Split: 18b + 18c (Recommended)" and "Maintenance zone (Recommended)" for the extra Settings tabs; standing instruction "Approved, continue always".
- 2026-12-12: change approved — after seeing the screenshots the user asked for the hero to be swipeable and to hold the top 10, not four.
