# PR #<number> — Roadmap PR 5, part 2: R2 client and seed CLI

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
The second half of roadmap PR 5 (part 1, keyvault, was PR #18).

- **`internal/platform/storage`**: a small Cloudflare R2 client, standard library only (no AWS SDK).
  - R2 speaks the S3 API. Requests are signed with AWS Signature Version 4 (SigV4), region `auto`.
  - `Exists(key)` sends a `HEAD` request; `Put(key, contentType, body)` sends a `PUT`.
  - Errors never include the secret key or the signature.
- **`platform/config`**: `LoadSeed`, the seed's own, smaller config.
  - Reads `APP_ENV`, `DATABASE_URL` and the `KEY_*` secrets with the same rules and production guards as the API.
  - Reads the four `R2_*` variables. They must be set all together or not at all.
  - In `production` they are required. In `dev` and `test` they are optional; without them the seed skips the upload and logs it.
  - The shared rules move into helpers, so the API and the seed can't drift apart.
- **`cmd/seed`** (`go run ./cmd/seed`, US-7.3):
  - **Products:** 12 across every type (`game`, `dlc`, `giftcard`, `egift`), the platform list `Steam`, `PlayStation`, `Xbox`, `Nintendo`, `Other` (shops that aren't a gaming platform), both regions, some discounted, with activation steps. Game titles are made up; gift cards name the platform they top up.
  - **Covers:** a small PNG made in code from the slug (no third-party images), stored as `covers/<slug>.png`. It is uploaded only when R2 doesn't already have it.
  - **Keys:** 6 per product. Most are `AVAILABLE`, one is `REVOKED`, and two products have one `SOLD` key. A sold key belongs to one completed `mock` order of a seed buyer (`seed-buyer@example.invalid`), because the schema requires an order line for a sold key.
  - Keys are encrypted with keyvault; the AAD is the key id and product id.
  - **Idempotent:** every id is a fixed UUID made from a name, and every code is made from the product and a number. A second run inserts nothing (`ON CONFLICT DO NOTHING`), so it changes nothing.
  - One transaction. At the end it runs the repair statement from search.md, so `available_count` is exact even after an interrupted run.
- **Specs and files:**
  - `operations.md` §1: the R2 row says "required in production, optional in dev and test".
  - `implementation.md`: R2 joins the "Live services come last" table (bucket and keys made in PR 19).
  - `.env.example`: empty `R2_*` lines with a comment.
  - `render.yaml`: no change, because the seed runs from a laptop, not on Render.

## Why
US-7.3: one command fills a database with realistic, encrypted test data, and running it again changes nothing.

## Choices (made by Claude; the user asked to proceed without waiting)
| Question | Decision |
|:--|:--|
| SDK or own signer | Own SigV4, standard library: two request types don't justify a new dependency |
| How to test the R2 client | The AWS SigV4 published test vector, plus an `httptest` server that checks the signature and stores objects. MinIO's Docker Hub images are no longer maintained, so they aren't used |
| R2 missing | `dev` and `test`: skip upload and log it. `production`: refuse to start (operations.md §4 re-seeds production) |
| Cover images | Generated PNGs, so the repo ships no third-party artwork |
| Statuses seeded | `AVAILABLE`, `SOLD`, `REVOKED`. `RESERVED` is skipped: it would be a stale reservation that the sweeper releases |
| Where the seed buyer comes from | A plain `users` row with no Google account, so nobody can sign in as it |

## Steps
- [ ] Tests first: SigV4 vector; `Put` and `Exists` against a fake R2; `LoadSeed` rules; seed run twice gives the same rows and exact `available_count`; seeded keys decrypt; each cover uploaded once; production without R2 refused
- [ ] Code, specs, env file
- [ ] Checks, reviews, push, PR, changelog, watch, merge

## Approval
- 2026-12-12: standing approval ("Dont wait for me continue prs one by one then commit watch and merge"; "Continue").
- 2026-12-12: added during the work (Claude, within the standing approval). `Other` joins the platform list for the eGift card. The seed sets `sold_count` to the product's sold keys, so `sort=popular` has data. Production Stripe is test mode only (scope.md), so a seeded fake key can never be bought for real money.
