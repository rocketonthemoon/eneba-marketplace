# PR plans

**Why this folder exists:** every change starts with a short plan that the user approves ("Report First" in [CLAUDE.md](../CLAUDE.md)). Saving that plan here keeps a record of *what was agreed* next to *what was shipped* (the changelog in [`changelogs/`](../changelogs/index.html)).

## When to write one

- **Save it** as soon as the user approves the plan, before any other work starts.
- **Update it** whenever the plan changes, after the user approves the change.
- One plan per PR.

## Naming

The PR number does not exist until the PR is opened, so the file is renamed once:

| Stage | File name | Example |
|:--|:--|:--|
| Plan approved, no PR yet | `pr-plans/<branch-name>.md` | `pr-plans/feat-search-api.md` |
| PR opened | `pr-plans/pr-<number>.md` | `pr-plans/pr-11.md` |

Slashes in a branch name become dashes (`feat/search-api` → `feat-search-api.md`).

## Template

Copy this into a new file:

```markdown
# PR #<number> — <short title>

**Branch:** `<branch-name>` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- Files, commands or changes planned.

## Why
One line.

## Choices
| Question | Decision |
|:--|:--|
| ... | ... (user's answer) |

## Steps
- [ ] Step 1
- [ ] Step 2

## Approval
- YYYY-MM-DD: plan approved.
- YYYY-MM-DD: change approved — what changed and why.
```
