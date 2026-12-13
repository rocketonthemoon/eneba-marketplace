# PR #<number> — Pin Postgres to 18, Render's major

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- `postgres:19` → `postgres:18` in the CI `migrations` job, `compose.yaml`, `dbtest` (Go integration tests) and the e2e global setup.
- `render.yaml`: the database asks for `postgresMajorVersion: "18"` instead of Render's default.
- Specs: `ci.md` open decision 1 settled (Render offers 18.7), the versions row and the "Postgres 19" mentions; `implementation.md` (the live-services table and 19b); `deploy-runbook.md` (check 3 answered); `reviews/system-design-review.md` (M12); `project-structure.md`.

## Why
Tests and `pg_dump` must run on the same Postgres major as production. The user confirmed Render offers Postgres 18 (18.7).

## Choices
| Question | Decision |
|:--|:--|
| Tag | `postgres:18`: the major is pinned, minor updates come with the image (Render applies minors itself) |
| When | Now, out of 19b, because the user supplied the version |
| Schema | No change: migrations 001–003 and the seed were checked on 18.7 before this plan |

## Steps
- [ ] Save this plan
- [ ] Change the images, `render.yaml` and the specs
- [ ] `go test -race ./...` and the e2e journey on Postgres 18
- [ ] Pre-push checks, security reviews, spec-compliance review
- [ ] Push, open the PR, rename this plan, changelog + index row, watch CI, merge

## Approval
- 2026-12-13: plan approved ("Approved, continue always", after the user gave Render's version: 18.7).
