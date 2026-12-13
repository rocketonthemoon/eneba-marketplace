# PR #<number> — Seed: real cover art and a bigger catalog

**Branch:** `feat/seed-real-covers` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- `backend/cmd/seed/data.go`: add a Steam app id per game/DLC (where its cover art came from), fuller real descriptions, and more real games, DLC, gift cards and eGift cards (like eneba.com's catalog).
- `backend/cmd/seed/covers/<slug>.jpg`: Steam store art for every game and DLC, downloaded once and committed. `go:embed` puts it in the seed, which uploads it to R2 (no network at seed time). Gift cards and eGift cards keep the generated covers.
- Tests: every game/DLC has an embedded JPEG ≤ 2 MB; gift cards get the generated PNG; a re-run uploads nothing.
- Specs: `operations.md` §5 and `project-structure.md` describe the committed covers; a note says the art belongs to its publishers.

## Why
The demo catalog should look like a real store: real cover art and more products.

## Choices
| Question | Decision |
|:--|:--|
| Image source | Steam's store art CDN; eneba.com for titles not on Steam and for DLC whose Steam art is landscape only (user's request) |
| More products | Yes: more games, DLC, gift cards and eGift cards, like on eneba.com |
| Update existing live rows | Yes, cover and description only (`cover_key`, `description`), and only when they differ. Prices, stock, keys and orders are untouched |
| Where covers live | In the repo (`backend/cmd/seed/covers/`), embedded in the seed |
| Run seed / checks now | No, later |

## Steps
- [ ] Download the covers into the repo
- [ ] Tests + embed wiring
- [ ] Bigger catalog with real details
- [ ] Pre-push checks (lint, tests, gitleaks, trivy, security reviews, spec compliance)
- [ ] PR, changelog page, rename this plan

## Approval
- 2026-12-13: plan approved.
- 2026-12-13: change approved — covers are downloaded once and committed to the repo instead of downloaded at seed time.
- 2026-12-13: change approved — the seed also refreshes the cover and description of products it seeded earlier (the 7 original games). R2 was never seeded, so no old covers need removing.
- 2026-12-13: change approved — 104 products covering every product type, platform, genre (incl. FPS/TPS) and region, including GTA VI, PlayStation/Xbox/Nintendo titles, more gaming eCards (subscriptions, game currencies) and eGift cards (Google Play, Apple, Uber, …). All covers are portrait; landscape Steam DLC banners were replaced with eneba.com art.
