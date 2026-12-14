# Claude Code Skills

**Related docs:** [ci.md](./ci.md) · [project-structure.md](./project-structure.md) · [CLAUDE.md](../CLAUDE.md)

---

## Why this matters

A **skill** is a folder of instructions that Claude Code loads when a task matches it. One example is "how to write table-driven Go tests". Skills make Claude follow the same practices every time, for every team member.

Skills are **instructions that run with the agent's full permissions**. That's why we:

- keep them **in the repo** (`.claude/skills/`), so everyone gets the same ones;
- **pin** each one to an exact commit in `skills-lock.json`, so nobody gets a silently changed version;
- **read** every new or updated skill before committing it.

---

## 1. What is installed

| Source | Skills | Used for |
|:--|:--|:--|
| [`getsentry/skills`](https://github.com/getsentry/skills) | `sentry-security-review` (1) | OWASP-based security review before every push ([CLAUDE.md](../CLAUDE.md)) |
| [`samber/cc-skills-golang`](https://github.com/samber/cc-skills-golang) | All `golang-*` skills (46) | Go code style, errors, concurrency, database, testing, security, CI, performance, debugging |
| [`vercel-labs/agent-skills`](https://github.com/vercel-labs/agent-skills) | `vercel-react-best-practices` (1) | React performance: avoiding request waterfalls, bundle size, re-renders |
| [`0xbigboss/claude-code`](https://github.com/0xbigboss/claude-code) | `typescript-best-practices` (1) | TypeScript idioms: discriminated unions, branded ids, exhaustive switches, runtime validation |

`sentry-security-review` is the upstream `security-review` skill, renamed so it doesn't clash with Claude Code's built-in `/security-review`.

**React skill and our stack:** our frontend is a React SPA built with **Vite, not Next.js**. The skill's client-side, re-render, bundle and JavaScript rules apply. Its Next.js-only rules (server components, `server-` rules, `next/dynamic`) don't, so ignore them. Use plain `React.lazy` for code splitting instead.

**TypeScript skill notes:**

- It says to pair with `react-best-practices`. Ours is named **`vercel-react-best-practices`**.
- It recommends **Zod** and **type-fest**. Neither is a project dependency. Adding one is a new package, so it needs a report and approval first ([CLAUDE.md](../CLAUDE.md)). Until then, the type-level patterns (unions, branded ids, `never` checks) apply on their own.

### The Go skills, grouped

| Group | Skills |
|:--|:--|
| Router | `golang-how-to` (picks the right skills for a Go task) |
| Writing code | `golang-code-style`, `golang-naming`, `golang-structs-interfaces`, `golang-error-handling`, `golang-context`, `golang-concurrency`, `golang-data-structures`, `golang-design-patterns`, `golang-modernize`, `golang-refactoring`, `golang-documentation` |
| Our stack | `golang-database`, `golang-testing`, `golang-security`, `golang-safety`, `golang-lint`, `golang-project-layout`, `golang-observability`, `golang-continuous-integration`, `golang-dependency-management` |
| Performance and debugging | `golang-performance`, `golang-benchmark`, `golang-troubleshooting`, `golang-gopls` |
| Libraries we don't use yet | `golang-cli`, `golang-dependency-injection`, `golang-google-wire`, `golang-graphql`, `golang-grpc`, `golang-swagger`, `golang-spf13-cobra`, `golang-spf13-viper`, `golang-stretchr-testify`, `golang-uber-dig`, `golang-uber-fx`, `golang-samber-do`, `golang-samber-hot`, `golang-samber-lo`, `golang-samber-mo`, `golang-samber-oops`, `golang-samber-ro`, `golang-samber-slog` |
| Reference | `golang-popular-libraries`, `golang-pkg-go-dev`, `golang-stay-updated` |

Skills for libraries we don't use only load when a task mentions that library, so they cost nothing day to day.

**When they must be used:** [CLAUDE.md](../CLAUDE.md) ("Use the Skills When Writing Code") requires the Go skills for backend code and the TypeScript + React skills for frontend code.

---

## 2. Getting the skills on a new machine

**You usually don't need to do anything.** The skills are committed in `.claude/skills/`, so a `git clone` already includes them. Claude Code picks them up when it starts in the repo.

To **re-download** them exactly as pinned (for example after deleting the folder):

```bash
npx skills install --agent claude-code
```

This reads `skills-lock.json` and restores every skill at its pinned commit. Use `--frozen-lockfile` in scripts to fail instead of changing the lock file.

**Requirements:** Node.js (any version that runs `npx`) and network access to `github.com`.

---

## 3. Adding skills

```bash
# See what a package offers, without installing
npx skills add samber/cc-skills-golang --list

# Install every skill from a package into this project, for Claude Code
npx skills add samber/cc-skills-golang --skill '*' --agent claude-code --yes

# Install just one
npx skills add samber/cc-skills-golang --skill golang-testing --agent claude-code --yes

# The React skill (a full GitHub URL works too)
npx skills add https://github.com/vercel-labs/agent-skills --skill vercel-react-best-practices --agent claude-code --yes

# The TypeScript skill
npx skills add https://github.com/0xbigboss/claude-code --skill typescript-best-practices --agent claude-code --yes
```

**Example:** the command that installed the Go skills:

```text
$ npx skills add samber/cc-skills-golang --skill '*' --agent claude-code --yes
  ✓ golang-benchmark (copied)  → ./.claude/skills/golang-benchmark
  ✓ golang-cli (copied)        → ./.claude/skills/golang-cli
  …
  Done!  Review skills before use; they run with full agent permissions.
```

Every install writes the files to `.claude/skills/<name>/` and adds an entry to `skills-lock.json`:

```json
"golang-testing": {
  "source": "samber/cc-skills-golang",
  "sourceType": "github",
  "skillPath": "skills/golang-testing/SKILL.md",
  "commit": "545e9d9a…",
  "computedHash": "…"
}
```

---

## 4. Updating and removing

| Task | Command |
|:--|:--|
| Update all project skills | `npx skills update --project --yes` |
| Update one source only | `npx skills update --project --source samber/cc-skills-golang --yes` |
| Update the React skill | `npx skills update vercel-react-best-practices --project --yes` |
| Remove a skill | `npx skills remove golang-grpc` |
| List what's installed | `npx skills list` |

Every update follows the same rules as a new install (section 5). Before committing, check the `git diff` of `.claude/skills/` and `skills-lock.json`.

---

## 5. Rules for every install or update

| Rule | Why |
|:--|:--|
| Do it on a feature branch and open a PR | Same flow as code ([CLAUDE.md](../CLAUDE.md) — Git Workflow) |
| Read the new or changed `SKILL.md` files and scan for risky instructions: piping downloads into a shell, editing settings or hooks, sending data out | A skill runs with the agent's permissions |
| Run Gitleaks and Trivy on `.claude/skills/` | Skills can ship example code and configs |
| Commit `skills-lock.json` with the files | Pins the exact commit everyone uses |
| Our `CLAUDE.md` rules win over any skill | For example `golang-how-to` and `golang-project-layout` can add an "always load" line to `CLAUDE.md`. Like any other change, that still needs a report and approval first |

**Known false positive:** `golang-security/references/secrets.md` contains fake secrets in a "don't do this" example, including AWS's published example key. `.gitleaks.toml` allowlists **only that file**, and the default Gitleaks rules still apply everywhere else.

**Second known false positive:** the exported prompt threads in `Prompts/` contain code that swaps in the Render service host names (`eneba-api-u7y4.onrender.com`), which the generic API-key rule mistakes for a key. The second allowlist entry needs **both**: a file under `Prompts/` **and** a line holding one of those host names. Everything else in `Prompts/` is still scanned.

---

## 6. Limits and upgrade path

| Today | Limit | When it hurts, switch to |
|:--|:--|:--|
| Skills vendored into the repo (~4 MB) | Repo grows with each update; diffs are large | Commit only `skills-lock.json` and run `npx skills install` in a setup step |
| Updates are manual | Fixes from upstream arrive only when someone runs `update` | A scheduled job that opens an update PR, reviewed like Dependabot |
| All 46 Go skills installed | Unused library skills add noise to the skill list | Remove the ones we never use with `npx skills remove` |
