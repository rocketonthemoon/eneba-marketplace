# PR #<number> — Seed real games instead of made-up titles

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- `backend/cmd/seed/data.go`: the 7 made-up games and DLCs become real ones, with real publisher, developer, release date and genres, and short descriptions written for this project:

  | Slug | Type | Platform | Region |
  |:--|:--|:--|:--|
  | `cyberpunk-2077` | game | Steam | GLOBAL |
  | `cyberpunk-2077-phantom-liberty` | dlc | Steam | GLOBAL |
  | `elden-ring` | game | PlayStation | GLOBAL |
  | `elden-ring-shadow-of-the-erdtree` | dlc | PlayStation | LITHUANIA |
  | `forza-horizon-5` | game | Xbox | GLOBAL |
  | `stardew-valley` | game | Nintendo | GLOBAL |
  | `sid-meiers-civilization-vi` | game | Steam | LITHUANIA |

- The 5 gift cards stay (Steam, PlayStation, Xbox and Nintendo are real already; the bookshop eGift stays generic).
- Prices are our own test prices; keys stay fake encrypted codes; covers stay generated gradients (the user adds real images later, locally).
- Tests and the e2e journey move from the made-up titles to the new ones.
- Specs: US-7.3 says the seed uses real titles with our own descriptions and prices, and no third-party artwork.

## Why
The user asked for real game details in the seed, so the store looks like a real one in development and demos.

## Choices
| Question | Decision |
|:--|:--|
| Cover images | Generated, as now; the user adds real images later on their machine (user, 2026-12-13) |
| Descriptions | Written for this project, not copied from a store |
| Facts | Only well-known titles whose facts are stable (no recent releases) |
| Every genre filter has a game | Yes: action, adventure, indie, rpg, shooter, simulation, strategy |
| Existing local databases | Seed ids come from slugs, so old made-up products would stay: run `docker compose down -v` once, then the seed |

## Steps
- [ ] Save this plan
- [ ] Tests first (seed test and other tests that name a seed slug), then the data
- [ ] Specs (US-7.3)
- [ ] Browser screenshots of the store with the new games, user approval
- [ ] Pre-push checks, security reviews, spec-compliance review
- [ ] Push, open the PR, rename this plan, changelog + index row, watch CI, merge

## Approval
- 2026-12-13: plan approved (real game details; covers stay generated until the user adds images locally; "Approved, continue always").
