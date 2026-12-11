# PR #<number> — Apply the system-design review to the specs

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- Save the 5-reviewer system-design review as `specification/reviews/system-design-review.md`.
- Fix every **High** (H1–H8) and **Medium** (M1–M12) finding in the specs, plus cheap **Low** items in files already being edited. GDPR stays deferred with a note.
- Files: `orders.md`, `ER/database-schema.md`, `search.md`, `api-conventions.md`, `operations.md`, `edge-cases.md`, `implementation.md`, `scope.md`, `event-sourcing.md`, user stories and UML diagrams where they contradict.

## Why
Close design gaps (lost payments, proxy IPs, key format, missing constraints and timeouts, contradictions) before roadmap PR 1 writes the schema.

## Choices
| Question | Decision |
|:--|:--|
| Scope | All High and Medium findings |
| Number of PRs | One PR (user: "fix all in one pr") |
| Save the review | Yes, `specification/reviews/system-design-review.md` |
| Reviewers | 5 Sonnet subagents, high effort, read-only |

## Steps
- [x] Run the 5 reviews, remove duplicates, verify the Highs against the spec text
- [ ] Save the review
- [ ] Payments and data: H1, H3, H4, M1, M2, M9, M11, M12
- [ ] API and security: H2, H5, H6, H7, M3–M8
- [ ] Plan and operations: H8, M10, plan fixes
- [ ] Check every spec stays under ~500 lines and cross-links still resolve
- [ ] Open the PR, rename this file to `pr-<number>.md`, add the changelog page
- [ ] Merge automatically once CI is green

## Approval
- 2026-12-11: review run approved ("Yes go ahead with Sonnet").
- 2026-12-11: fix plan approved ("1 fix all in one pr, 2 yes").
