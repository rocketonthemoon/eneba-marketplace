# PR #<number> — Add the exported prompt threads

**Branch:** `chore/prompt-threads` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- Commit `Prompts/` (Claude, Zed and Antigravity prompt threads, 1.1 MB).
- `.gitleaks.toml`: one allowlist entry for Render host names inside `Prompts/` only; documented in `specification/skills.md` §5.
- Deleted the two stray `NUL` files (untracked, never committed).

## Why
The user wants the prompt history in the repo; CI's gitleaks would otherwise fail on a false positive.

## Choices
| Question | Decision |
|:--|:--|
| Secret check | gitleaks + pattern counts with values masked; the files were not read. Only finding: a false positive on host names |
| Personal details (name, email, host names) in the threads | Committed as the user asked |

## Steps
- [x] Secret scan
- [ ] Commit, PR, changelog, merge when green

## Approval
- 2026-12-14: plan approved ("delete NUL and … commit and push the prompts directory … check if it contains any sensitive keys").
