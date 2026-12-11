# Eneba Marketplace — Claude Code Guidelines

For coding conventions, directory ownership, testing requirements, and project-wide rules, see [AGENTS.md](./AGENTS.md).

---

## Report First, Then Wait for Approval

Before taking any action that changes something, give a **short report** and **wait for explicit approval** before going ahead. This covers creating, editing, or deleting files, running commands that change state, installing packages, committing, pushing, opening PRs, and spawning subagents.

The report should cover:

- **What** you plan to do (files, commands, or changes).
- **Why**, in one line.
- **Any choices** that need the user's decision.

Reading files, searching, and answering questions need no approval. Approval covers only the plan that was shown. If the plan changes, report again and wait.

### Save the approved plan in `pr-plans/`

Every approved plan is saved, so each PR keeps a record of what was agreed. See [pr-plans/README.md](./pr-plans/README.md) for the template.

- **Save it** to `pr-plans/<branch-name>.md` as soon as the user approves it, before any other work starts.
- **Rename it** to `pr-plans/pr-<number>.md` once the PR is open, and commit it to the same branch.
- **Update it** when the plan changes, after the user approves the change, with a dated line under "Approval".

---

## Specification Writing Style

Specs in `specification/` must be **easy to read** for any team member, not just senior engineers.

- **Plain language first.** Avoid jargon when a simpler word works. If a technical term is necessary, define it on first use.
- **Short paragraphs and bullet points.** Wall-of-text sections are not acceptable — break information into scannable chunks.
- **Lead with the "why."** Each section should open with *what problem it solves* or *why the reader should care*, before diving into how.
- **Use concrete examples.** Don't just describe a flow abstractly — show a sample request/response, a UI state, or a before/after.
- **Tables for comparisons, not prose.** When comparing options, trade-offs, or capabilities, use a table.
- **One idea per heading.** If a section covers two distinct topics, split it.
- **Mermaid diagrams for flows.** Use `mermaid` code blocks for architecture, sequence, and state diagrams instead of describing them in words.
- **No spec longer than ~500 lines.** If a spec grows past that, split it into focused documents and link between them.
- **Design with scalability in mind.** Every approach should work for the MVP *and* describe a clear upgrade path for when traffic or data grows. State the limits of the current solution and name what to switch to when those limits are hit.

---

## Use the Skills When Writing Code

Load the matching skills **before** writing, reviewing, or refactoring code. They live in `.claude/skills/`; [specification/skills.md](./specification/skills.md) explains what each one covers and how to install or restore them.

- **Go (`backend/`, any `.go` file):** load `golang-how-to` first. It picks the relevant `golang-*` skills for the task, for example `golang-database` + `golang-testing` + `golang-error-handling` for a repository change. Always apply `golang-code-style`, `golang-error-handling`, and `golang-security` when touching handlers, SQL, crypto, or user input.
- **React + TypeScript (`frontend/`, any `.ts` / `.tsx` file):** load `typescript-best-practices` **and** `vercel-react-best-practices` together. Our frontend is a Vite SPA, not Next.js, so skip the Next.js-only rules (server components, `server-` rules, `next/dynamic`).
- **These rules and the specs win.** A skill never justifies a new dependency (for example Zod or a `samber/*` library), a new feature, or a design that differs from `specification/`. Those still need a report and approval first.

---

## Test-Driven Development (TDD)

Write the test **before** the code. Tests come from the specs, so the code does what `specification/` says and nothing more.

1. **Red:** write a test for the next small behavior, taken from a user story's acceptance criteria or an `edge-cases.md` row. Run it and **watch it fail** for the expected reason.
2. **Green:** write the least code that makes it pass. Run the tests again.
3. **Refactor:** clean up the code and the test with every test still green.
4. Repeat for the next behavior. Commit at green, not at red.

| Rule | Detail |
|:--|:--|
| Bug fixes start with a failing test | Reproduce the bug in a test first, then fix it. The test stays as a regression guard |
| Backend | Go tests with `go test -race`; anything touching Postgres uses the Testcontainers `dbtest` helper, never mocks of SQL. Follow `golang-testing` (table-driven tests) |
| Critical paths are tested first | Concurrent checkout race, webhook dedup, invalid HMAC, expired or banned session ([ci.md](./specification/ci.md)) |
| Frontend | The frontend has no test runner yet. Adding one (for example Vitest) is a new dependency, so report and get approval first. Until then, keep logic in small pure functions that will be easy to test |
| Never | Skip, disable or delete a failing test to get green. Fix the code or, if the spec changed, the test |

---

## Git Workflow

Never commit directly to `main`. Every change follows this flow:

1. **Create a feature branch** from `main` (e.g., `feat/search-api`, `fix/session-expiry`).
2. **Commit to the branch** — small, logical commits with clear messages.
3. **Push the branch** and **open a PR** against `main`.
4. **Wait for CI to pass** — check the GitHub Actions status on the PR.
5. **Merge to `main`** only after CI is green. For PRs Claude opens, this is automatic and needs no extra approval:
   - **Watch** the PR right after opening it (subscribe to its activity), and schedule a one-off check about 15 minutes later in case the "CI finished" notice never arrives.
   - **Merge** as soon as every check is green on the PR's **latest commit** and GitHub reports it mergeable. Pin the merge to that commit's SHA so a newer, untested push is never merged by mistake.
   - **If a check fails,** investigate and report the fix first (it changes code, so "Report First" applies), then push it and keep watching.
   - **Afterwards,** stop watching the PR, delete the scheduled check, and tell the user the merge commit.
   - **Never auto-merge** PRs Claude did not open (Dependabot, other people). Those need the user's explicit go-ahead.
6. **Pre-push checks.** Before every `git push`, run all of the following. Do not push if any check fails — fix first.
   - **Lint:** `golangci-lint run ./...` (backend), `npm run lint` (frontend).
   - **Type check:** `npx tsc --noEmit` (frontend).
   - **Unit tests:** `go test -race ./...` (backend), `npm test` (frontend, if tests exist).
   - **Integration tests:** Run any integration tests that exist (e.g., concurrent checkout race test, webhook dedup test).
   - **Gitleaks:** `gitleaks detect --source .` — scan for leaked secrets in the commit history.
   - **Trivy:** `trivy fs .` — scan for known vulnerabilities in dependencies.
   - **Hadolint:** `hadolint Dockerfile` — lint any Dockerfiles (skip if none exist).
   - **CodeScene:** Run `code_health_review` and `pre_commit_code_health_safeguard` via the CodeScene MCP if available. Do not block the push if CodeScene is unavailable.
   - **Code security check:** Run both security reviews on the changed files. Report every finding to the user, and fix confirmed ones before pushing.
     - **Claude Code's built-in `/security-review`**, which reviews the branch's pending changes.
     - **Sentry's security-review skill**, invoked as `/sentry-security-review`. It comes from `getsentry/skills`, is installed in `.claude/skills/sentry-security-review/`, and is pinned in `skills-lock.json`. It was renamed from `security-review` to avoid clashing with the built-in skill. It is an OWASP-based review that reports only high-confidence findings.
   - **Spec compliance check:** Spawn a subagent (Sonnet or Haiku, high effort) to review every commit on the branch against the specs in `specification/`. The subagent must verify: no features were added beyond what the specs define, no architectural changes diverge from the specs, and no edge cases are handled differently than `edge-cases.md` describes. If the subagent finds a divergence, it messages the parent agent to fix it — do not push until the code matches the specification. The `specification/` folder is the single source of truth.
7. **Screenshot UI and behavior changes before pushing.** If the push changes anything visible or any user-facing behavior, do the following:
   - Take screenshots of each affected screen or state in a real browser (for example, before and after, or each new modal and page).
   - Save them to `changelogs/screenshots/<branch-name>/` while you wait for approval. Once the PR is open, move them to `changelogs/screenshots/pr-<number>/` and embed them in the changelog page.
   - **Show them to the user and wait for approval before pushing.**
   - Skip this step only when nothing user-facing changed (docs, config, or backend-only work).
8. **Generate a changelog page for each PR** — a standalone HTML+CSS file (no JS frameworks) summarizing what changed and why, with Mermaid diagrams where relevant (use the Mermaid CDN script to render them).
   - Save it to `changelogs/pr-<number>.html`. Open the PR first to get its number, then commit the page to the same branch.
   - Add a row for it at the top of `changelogs/index.html` (newest first), and a "← All changelogs" link back to the index on the page.
   - If the PR gets more pushes, add a "Push N" section to the same page instead of making a new file.
   - Link the page to the PR's plan in `pr-plans/pr-<number>.md`.
