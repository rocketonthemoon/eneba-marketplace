# PR #<number> — Remove the network-status demo page and the network simulation

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- `Footer.tsx`: remove the "Network Status" link.
- `routes.tsx`: remove the `/loading-errors` route; the path falls through to the home page like any unknown path.
- `LoadingErrorPage.tsx`: delete the demo page (simulation toggles, fake "Key Vault 503", Stripe and idempotency banners).
- `AppContext.tsx` and `NetworkOverlay.tsx`: remove the `slowNetwork` and `simulateNetworkError` simulation state, the fake error pop-up and the "slow connection mode" bar. The toast stays.
- `AppContext.tsx` and `Header.tsx`: remove `isCatalogLoading` / `isHeaderLoading` and their setters, which only the demo page turned on (the header spinner they drove could never show).
- `project-structure.md` §4.1: note that the demo page and the simulation were removed later.
- `en.ts`, `lt.ts`: remove `footer.networkStatus` and the `network.*` and `header.loadingAccount` texts used only by the simulation.

## Why
The page exposes design details to buyers, and the user wants no simulation in the UI.

## Choices
| Question | Decision |
|:--|:--|
| Keep the unused page file? | No: "I don't want any simulation" (user, 2026-12-13), so the file and the simulation switches go |

## Steps
- [x] Save this plan
- [x] Code change
- [x] Lint, type check, build, e2e
- [ ] Screenshots before and after, user approval
- [ ] Checks, reviews, push, PR, changelog, watch CI, merge

## Approval
- 2026-12-13: user asked to remove the Network Status section ("we don't want to expose such design details") and then "I don't want any simulation".
- 2026-12-13: the spec review found two more simulation-only switches (catalog and header loading) and a stale spec row; removing them falls under "I don't want any simulation".
