# PR #<number> — Account backend (roadmap PR 17)

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- **`backend/internal/account`**: `GET /api/account` and `PATCH /api/account`, both behind sign-in. They return `{ "user": User }`, the same `User` as `/api/auth/me` (api-contracts.md).
- **`PATCH` rules** (api-contracts.md "Account", US-6.2, US-6.3):
  - Any of `fullName`, `username` and `language`. Fields left out are unchanged. `email`, `avatarUrl` and unknown fields are ignored.
  - `username` must match `^[a-z0-9_]{3,30}$`. A name another buyer has in any letter case gives `409 USERNAME_TAKEN`. The database's `UNIQUE (lower(username))` decides, so there is no check-then-update race (edge case 7.1). Keeping your own name is fine.
  - `fullName` is trimmed. It must be 1–100 characters, with no `<` or `>` (no HTML, US-6.2 and edge case 7.1), no control characters such as newlines, and no invisible format characters (Unicode Cf, such as a right-to-left override or a zero-width space).
  - `language` is `en` or `lt`.
  - Every bad field is listed in `VALIDATION_FAILED` `details.fields` with reason `format` (api-conventions.md §2). Error bodies carry codes only, never text (edge case 7.2).
  - One `UPDATE … RETURNING`, so the answer is the saved row.
- **`cmd/api`**: mount the routes. The serve test checks they are behind sign-in.
- **Specs**: implementation.md PR 17 and project-structure.md if a file name changes; api-contracts.md gets the two rules below.

## Why
The account and settings pages (roadmap PR 18) need real data to read and save.

## Choices
| Question | Decision |
|:--|:--|
| `"username": "KeyHunter"` (capitals) | `400 VALIDATION_FAILED`. The contract's pattern is lowercase only, and the browser can lowercase as you type |
| A field sent as `null` | `400 VALIDATION_FAILED`. The contract has no way to clear a field, and a null is never "unchanged" by accident |
| Empty `{}` body | `200` with the user unchanged |

## Steps
- [ ] Save this plan
- [ ] Tests first (real Postgres): read, each field alone, fields left out unchanged, taken username in any case → 409, own username → 200, bad username/fullName/language → 400 listing every field, null → 400, HTML and newlines in the name → 400, email/avatarUrl ignored, signed out → 401, another session's user untouched
- [ ] Code until green; wire `cmd/api`
- [ ] Checks: gofmt, golangci-lint, `go test -race`, frontend lint + tsc, Gitleaks, Trivy, Hadolint
- [ ] Security reviews (built-in + Sentry) and spec-compliance review
- [ ] Push, open the PR, rename this plan, changelog + index row, watch CI, merge pinned to the head SHA

## Approval
- 2026-12-12: plan approved under the standing instruction "Continue always". Backend only, so no screenshots.
- 2026-12-12: added under the same standing instruction, from the security review's hardening note: `fullName` also refuses invisible format characters (Unicode Cf), so one name can't be made to look like another (edge case 7.1). The user approved it ("Approved").
