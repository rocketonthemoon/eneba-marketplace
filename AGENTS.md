# Agent Guidelines

Read [CLAUDE.md](./CLAUDE.md) and the specs in `specification/` before writing any code. All project rules, conventions, and constraints are defined there.

## CodeScene

After changing code, run `code_health_review` on the changed files. If Code Health drops, fix the issues, run the review again, and use `code_health_score` to confirm the result. Before finishing, run `pre_commit_code_health_safeguard` and only stop when it passes.

