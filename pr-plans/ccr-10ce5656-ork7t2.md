# PR #<number> — English and Lithuanian across the MVP screens (roadmap PR 18c)

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- **Dictionaries in `shared/i18n`:**
  - `en.ts` is the source.
  - `lt.ts` has the same keys. The compiler refuses a missing or extra key, so the two can't drift.
  - Values may hold `{name}` placeholders.
  - There is no new dependency: a small typed `t(key, params)`.
- **The language is in the URL:** every page lives under `/en/…` or `/lt/…`, for example `/lt/store` or `/en/product/elden-ring`.
  - A path with no prefix (an old bookmark, a backend redirect such as the Google sign-in return) gets one: the account's language if signed in, else this browser's choice, else English.
  - Switching language swaps the prefix in place (`/en/cart` → `/lt/cart`), with no reload.
  - Links stay written as app paths (`/cart`): small wrappers around the router's `Link`, `Navigate`, `useNavigate` and `useLocation` add and strip the prefix, so pages don't change.
- **`I18nProvider` and `useI18n()`:** give `lang`, `t` and `setLang`.
  - **Signed in:** the language comes from the account (`users.language`). Switching changes the UI at once, with no reload, then saves with `PATCH /api/account { language }` (US-6.3).
  - **If the save fails:** the UI keeps the new language and a toast says it couldn't be saved.
  - **Signed out:** the choice is kept in this browser only. After sign-in the account's saved language wins.
- **Where to switch:**
  - the header's region/language modal, now real (region Lithuania and currency EUR stay locked)
  - a Language selector on Settings › My Details (US-6.3: "header or /settings")
- **Error codes to text (edge case 7.2):** the messages chosen from API error codes now come from the dictionaries, in both languages. This covers login errors, checkout outcomes, the wishlist, key reveal and My Details. The pure functions return dictionary keys, not sentences.
- **Screens translated:** every MVP screen and shared piece:
  - header, footer, category menu, search box, product card
  - home, store and filters, product page
  - wishlist, cart, checkout, confirmation
  - orders and keys, account, settings, login
  - the network and error modals, and the maintenance notice
- **Dates:** order dates and the join date follow the language.
- **`<html lang>`** follows the language, for screen readers.
- **`AppContext`:** the prototype `user` (country, currency, language), `updateUserProfile` and `triggerBriefReload` leave it (project-structure.md §4.2).
- **Specs:** project-structure.md (i18n done, AppContext split), US-6.3 notes, implementation.md (18c's details).

## Why
US-6.3 and edge case 7.2: a buyer can use the whole MVP in Lithuanian, the choice is saved on the account, and API errors show in the buyer's language.

## Choices
| Question | Decision |
|:--|:--|
| i18n library | None: a typed dictionary and `t()` (no new dependency) |
| Where the language lives | The URL prefix `/en` or `/lt` (the user asked for it), so a link opens in the same language |
| Language when signed out | Kept in this browser; the account's language wins after sign-in |
| Translating product text | Not in 18c. If wanted later, database translation tables (one row per product and language, English fallback) are the scalable path; that is a schema change and needs its own approval |
| Save fails | The UI keeps the choice; a toast says it wasn't saved |
| Money format | Unchanged (`€39.99`) in both languages; dates follow the language |
| Product data (titles, descriptions, activation steps) | Not translated: it is catalogue data with one language in the database |
| Deferred pages (wallet, Enebium) and out-of-MVP Settings tabs | Stay English: out of the MVP, view-only |
| Lithuanian wording | Written here; a native speaker should review the dictionary before launch |

## Steps
- [x] Save this plan
- [ ] Pure functions first: `t()` with placeholders and the fallback for an unknown key; the starting language (account, browser, default); error code → message key maps
- [ ] `I18nProvider`, the language switch in the header modal and in Settings, the PATCH and its failure toast, `<html lang>`
- [ ] Move every MVP screen's text into the dictionaries
- [ ] AppContext leftovers removed; specs updated
- [ ] Real browser run in both languages; screenshots; **show the user and wait for approval before pushing**
- [ ] Checks: frontend lint + tsc + build, Go lint + `go test -race`, Gitleaks, Trivy, Hadolint
- [ ] Security reviews (built-in + Sentry) and spec-compliance review
- [ ] Push, open the PR, rename this plan, changelog with screenshots + index row, watch CI, merge pinned to the head SHA

## Approval
- 2026-12-12: the user chose to split PR 18 ("Split: 18b + 18c (Recommended)"); 18c is the en/lt dictionaries and the language switch. Standing instruction "Continue always".
- 2026-12-12: change approved — the user asked for the language in the URL: "Also the url should /en and /lt".
