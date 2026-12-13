# CI Pipeline

What runs automatically on every pull request, what we add later, and when.

**Related docs:** [specs.md §7](./specs.md) · [userstories/07-infrastructure.md (US-7.2)](./userstories/07-infrastructure.md) · [project-structure.md](./project-structure.md) · [CLAUDE.md pre-push checks](../CLAUDE.md) · [skills.md](./skills.md)

---

## Why this matters

CI (continuous integration) is the robot reviewer that runs on every pull request. It catches mistakes before they reach `main`.

For this project the stakes are concrete:

- **Money and keys.** A broken checkout lock or webhook dedup can hand two buyers the same key or charge someone twice. The race and dedup tests (US-7.2) must run on every change.
- **Secrets.** The app handles payment webhook secrets and `KEY_ENCRYPTION_SECRET`. One leaked key is expensive.
- **Free tier, small team.** CI must be fast and free (GitHub Actions minutes), and must not need paid services.

**Before this setup there was no CI at all.** PR #2 was merged with no automated checks.

---

## 1. The plan at a glance

| Phase | What | Trigger to add it |
|:--|:--|:--|
| **Now** | Build, lint, type check, Go tests with race detector (integration tests via Testcontainers), Playwright end-to-end test, migrations, secret scan, dependency vulnerability scans (incl. Trivy), container build + Trivy image scan, CodeQL, Dependabot, branch protection | Immediately — all of these work on the code that exists today |
| **When code exists** | Vitest, `sqlc diff` (the Playwright test is done, PR 19a) | The first frontend unit test / the first `sqlc.yaml` |
| **Later (scale)** | Backup workflow, path filters, coverage, merge queue (`deploy.yml` is written and waits for its secrets, PR 19b) | Backup secrets exist, CI gets slow, or team grows |

```mermaid
flowchart LR
    pr([Pull request or push to main]) --> fe[frontend job]
    pr --> be[backend job]
    pr --> mig[migrations job]
    pr --> sec[security job]
    pr --> ctr[container job]
    pr --> e2e[e2e job]
    pr --> cql[CodeQL workflow]
    fe --> gate{All green?}
    be --> gate
    mig --> gate
    sec --> gate
    ctr --> gate
    e2e --> gate
    cql --> gate
    gate -- Yes --> merge([Merge allowed])
    gate -- No --> block([Merge blocked<br/>branch protection])
```

---

## 2. Now — `ci.yml`

One workflow file, five jobs that run in parallel (plus the separate CodeQL workflow, §2.7). Each job has one responsibility so a red check tells you immediately *where* the problem is.

### 2.1 `frontend` job

| Step | Command | Why |
|:--|:--|:--|
| Install | `npm ci` | Exact versions from `package-lock.json` |
| Lint | `npm run lint` (ESLint) | Catches unsafe patterns (e.g. `dangerouslySetInnerHTML`) and bugs; required by CLAUDE.md pre-push |
| Type check + build | `npm run build` (`tsc && vite build`) | A type error or broken import fails here (US-7.2) |
| Dependency audit | `npm audit --audit-level=high` | Fails on known high/critical vulnerabilities in npm packages |

ESLint uses a minimal flat config (`frontend/eslint.config.js`): the recommended JavaScript and TypeScript rules plus the React hooks rules.

### 2.2 `backend` job

No database is configured in the job. Integration tests start their own Postgres with **Testcontainers** (§2.3), and GitHub's runners already have Docker.

| Step | Command | Why |
|:--|:--|:--|
| Format check | `test -z "$(gofmt -l .)"` | Unformatted code fails instead of causing noisy diffs later |
| Module tidy check | `go mod tidy && git diff --exit-code -- go.mod go.sum` | `go.mod` matches the imports actually used |
| Lint | `golangci-lint run ./...` | Static analysis (US-7.2) |
| Vet | `go vet ./...` | Compiler-level suspicious-code checks (US-7.2) |
| Vulnerability scan | `govulncheck ./...` | Official Go tool: flags vulnerable dependencies **that our code actually calls** |
| Test | `go test -race ./...` | Runs unit + integration tests: last-key race, webhook dedup, invalid HMAC, expired/banned session (US-7.2) |

### 2.3 Integration tests use Testcontainers

**Testcontainers** is a library that starts a real Docker container from inside a test and removes it afterwards. We use it so integration tests run the **same way on a laptop and in CI**: the only requirement is Docker. There is no shared database to set up, and no test is ever skipped.

How it works (`backend/internal/platform/database/dbtest`):

```mermaid
sequenceDiagram
    participant T as Test
    participant H as dbtest helper
    participant D as Docker
    T->>H: dbtest.NewDatabase(t)
    alt first call in this package
        H->>D: start postgres:18, apply db/migrations with the migrate package
        D-->>H: ready (a broken migration fails here)
    end
    H->>D: CREATE DATABASE test_N TEMPLATE eneba
    H-->>T: connection string for test_N
    T->>T: run the test against its own database
    T->>H: test ends → DROP DATABASE test_N
```

**Example — an integration test:**

```go
func TestMain(m *testing.M) { dbtest.Main(m) } // removes the container at the end

func TestCheckoutLastKeyRace(t *testing.T) {
    t.Parallel()
    dsn := dbtest.NewDatabase(t) // fresh, fully migrated database just for this test
    // open a pgx pool with dsn and run two checkouts at once…
}
```

| Property | Result |
|:--|:--|
| One container per Go package | Startup cost (~2–5 s) is paid once, not per test |
| One database per test, copied from a migrated template | Tests don't see each other's rows and can run with `t.Parallel()` |
| Real Postgres 18, same major as production | Row locks (`FOR UPDATE SKIP LOCKED`) and constraints behave exactly as on Render |

**The e2e test (Playwright) uses Testcontainers too**, through its Node library (`testcontainers`, added in PR 19a). See §2.6b.

### 2.4 `migrations` job

| Step | Why |
|:--|:--|
| On pull requests: fail if a file under `db/migrations/` that is already on `main` was modified, renamed or deleted | Merged migrations are never edited ([operations.md §2](./operations.md)) |
| Run `go run ./cmd/api migrate -dir ../db/migrations` on a **fresh** Postgres | Proves a brand-new database can be built from scratch (specs.md §7) with the same runner, advisory lock and checksums as production |
| Run it a second time | Proves a re-run applies nothing |

### 2.5 `security` job

| Step | Tool | Why |
|:--|:--|:--|
| Secret scan | **Gitleaks** over the full git history, using `.gitleaks.toml` (default rules plus one allowlisted file of fake example keys in a vendored skill — [skills.md §5](./skills.md)) | Blocks commits containing API keys, tokens, private keys |
| Filesystem scan | **Trivy** `fs .` — vulnerabilities, secrets, misconfigurations; `HIGH`/`CRITICAL` with a fix available | One scanner for Go modules, npm packages and config files (Compose, workflows, later Dockerfiles). Overlaps `govulncheck` and `npm audit` on purpose: different vulnerability databases catch different things |

Both tools are downloaded from their GitHub releases and **checked against a pinned SHA-256** before running, like the actions themselves are pinned.

### 2.6 `container` job

Lints every Dockerfile in the repo with **Hadolint**, builds it, and scans the resulting image with **Trivy** (`trivy image`, `HIGH`/`CRITICAL`, fixable only).

| Situation | What happens |
|:--|:--|
| No Dockerfile | The job finds none, says so, and passes |
| `backend/Dockerfile` (since roadmap PR 3) | Hadolint lints it, then the image is built as `ci/backend:<sha>` and scanned. A lint error or a vulnerable base image fails the PR |
| A build error | The PR fails — catches a broken Dockerfile before deploy |

Details:

- **Build context is the repo root.** The backend image needs `db/migrations` as well as `backend/`. The root `.dockerignore` is an allowlist, so only those two folders (minus tests) reach the build, and never `.env` files or `node_modules`.
- **Hadolint and Trivy binaries are checksum-pinned** in the workflow, like every other downloaded tool.
- **Base images are pinned by digest** in the Dockerfile; Dependabot's `docker` entry proposes updates (§2.9).

### 2.6b `e2e` job

**Why:** unit and integration tests check the parts; this checks that a buyer can really get from sign-in to a key in a browser.

- **Steps:** `npm ci` → `npm run e2e:typecheck` → `npx playwright install --with-deps chromium` → `npm run e2e`.
- **The journey** (`frontend/e2e/journey.spec.ts`): Google sign-in start → signed in → store → product → cart → checkout with the mock payment → confirmation → reveal the key.
- **Global setup** (`frontend/e2e/global-setup.ts`): starts `postgres:18` with Testcontainers, builds the API and the seed from `backend/`, runs `api migrate` and the seed, and starts the API on `:8080`. Playwright's `webServer` builds the app and serves it with `vite preview` on `:5173`, which proxies `/api` as `vite dev` does. The production build, because a cold dev server re-bundles dependencies while the first pages load and a lazy route can fail to load (seen once in CI).
- **Sign-in:** Google's half runs between the API and Google, so the test checks the API's redirect to Google (`client_id`, `redirect_uri`, `state`, `nonce`, the state cookie) without contacting Google, then uses a session row like the one the callback creates. The API has no setting to trust a fake Google.
- **On failure only:** the trace and HTML report are uploaded (kept 7 days). No retries, so a flaky step shows up.
- **Timeout:** 15 minutes.

### 2.7 CodeQL — `codeql.yml`

CodeQL is GitHub's static security analysis: it reads the code and looks for injection, unsafe data flows and similar bugs. It is **free because the repo is public**.

| Setting | Value | Why |
|:--|:--|:--|
| Languages | `javascript-typescript` (no build needed) and `go` (built with `go build ./...`) | Both halves of the app |
| Query suite | `security-extended` | More security rules than the default, still low noise |
| Triggers | Pull requests, push to `main`, weekly (Monday) | The weekly run catches newly published rules on unchanged code |
| Permissions | `security-events: write` and `actions: read` on the job only | Upload results to the Security tab; read workflow run info |

Findings appear on the PR and in **Security → Code scanning**.

### 2.8 Shared settings for every job

| Setting | Value | Why |
|:--|:--|:--|
| Triggers | `pull_request` + `push` to `main` | US-7.2 |
| Permissions | `contents: read` only | A compromised step can't push or change the repo |
| Concurrency | Cancel older runs on the same branch | A new push makes the old run useless; saves free minutes |
| Timeouts | 10 minutes per job (15 for `backend`, which pulls the Postgres image, and for `container`, which builds images; 20 for CodeQL) | A hung job fails fast instead of burning minutes |
| Action pinning | Every third-party action pinned to a full commit SHA | A hijacked action tag can't inject code (supply-chain safety) |
| Versions | **Latest stable everywhere, except Postgres, which follows Render**: Node 26 LTS · Go 1.27 (from `backend/go.mod`) · **Postgres 18** (Render's major, open decision 1) · latest golangci-lint, govulncheck, Gitleaks and Trivy | Dependabot bumps actions, npm and Go modules. Tool versions pinned inside `ci.yml` (golangci-lint, govulncheck, Gitleaks, Trivy) and the Postgres image tag are bumped by hand. Postgres 18 appears in `ci.yml`, `compose.yaml`, `dbtest.Image`, `frontend/e2e/global-setup.ts` and `render.yaml` (`postgresMajorVersion`) — change all five together, to Render's major |
| Caching | npm cache, Go module + build cache | Faster runs |

### 2.9 Dependabot — `.github/dependabot.yml`

Opens small PRs weekly to update dependencies. Each PR goes through the same CI.

| Ecosystem | Folder |
|:--|:--|
| GitHub Actions | `/` (keeps the pinned SHAs current) |
| npm | `/frontend` |
| Go modules | `/backend` |
| Docker base images | `/backend` (the digests in `backend/Dockerfile`) |

**Paused update: TypeScript 6.1 and newer.**

- **Why:** `typescript-eslint`, which lets ESLint check TypeScript, only works with TypeScript below 6.1 (its 8.75.0 peer range is `>=4.8.4 <6.1.0`). An upgrade past that breaks `npm ci`, so the PR can never pass. For example, Dependabot's PR #4 (TypeScript 7.0.2) failed this way and was closed.
- **Rule:** `dependabot.yml` ignores `typescript` versions `>= 6.1.0`. 6.0.x patch updates still arrive.
- **When to remove it:** once a `typescript-eslint` release accepts the newer TypeScript. Check with `npm view typescript-eslint peerDependencies`, then delete the rule and upgrade both packages in one PR.

### 2.10 Branch protection on `main`

CI only *reports*; branch protection *enforces*. US-7.2 says "PR cannot be merged if any check fails" — that only becomes true with this repo setting:

| Rule | Value |
|:--|:--|
| Require a pull request before merging | On |
| Required status checks | `frontend`, `backend`, `migrations`, `e2e`, `security`, `container`, `analyze (javascript-typescript)`, `analyze (go)` |
| Require branch to be up to date before merging | On |

Turn it on **after** `ci.yml` has passed once, so the check names exist.

---

## 3. When the code exists

Each of these is wired in by the PR that creates its trigger.

| Add | Trigger | What it checks | Job |
|:--|:--|:--|:--|
| **Vitest** (`npm test`) | First frontend unit test | Hooks and components (e.g. optimistic wishlist, cart merge) | `frontend` |
| **`sqlc diff`** | First `backend/sqlc.yaml` | Generated Go code matches each feature's `queries.sql` — no hand edits, no stale code | `backend` |
| ~~**Playwright smoke test**~~ | Backend has the mock payment adapter + seed data | **Done in roadmap PR 19a** (§2.6b) | `e2e` |
| ~~**Hadolint**~~ | First Dockerfile | **Done in roadmap PR 3** — now part of the `container` job (§2.6) | `container` |

---

## 4. Later — when scale or deployment demands it

| Add | Trigger | Notes |
|:--|:--|:--|
| **`deploy.yml`** | **Written in roadmap PR 19a**; active once the Render deploy hook URLs are secrets of the `production` environment (19b) | Runs after `CI` succeeds for a push to `main`; checks `main` is still the green commit before each hook; calls the API hook, waits for `/readyz` = 200, then the static-site hook ([operations.md §3](./operations.md)). Skips with a notice until its secrets exist |
| **`backup.yml`** | R2 credentials + `DATABASE_URL` stored as secrets | Nightly `pg_dump \| gzip` → R2 `backups/pg-YYYY-MM-DD.sql.gz` (specs.md §7). Stretch goal in [scope.md](./scope.md) |
| **Path filters** | CI takes more than ~5 minutes | Run only the `frontend` or `backend` job when only that side changed |
| **Coverage report** | Team agrees on a coverage target | Upload `go test -coverprofile` / Vitest coverage as an artifact or PR comment |
| **Merge queue** | Several PRs merge per day and "update branch" becomes a bottleneck | GitHub re-tests the combined result before each merge |

---

## 5. Where each check runs

Some checks need Claude and can't run in GitHub Actions; some are too slow or need secrets locally. This table is the full picture.

| Check | Local pre-push ([CLAUDE.md](../CLAUDE.md)) | CI |
|:--|:--|:--|
| Lint, type check, build, unit tests | ✅ | ✅ |
| Go race + integration tests | ✅ needs Docker running (Testcontainers) | ✅ always |
| CodeQL | — | ✅ |
| Migrations on fresh DB | — | ✅ |
| Playwright end-to-end test | ✅ `npm run e2e` in `frontend/` (needs Docker and Go) | ✅ `e2e` job |
| Gitleaks | ✅ | ✅ |
| Dependency vulnerabilities | Trivy `fs` | Trivy `fs` + `govulncheck` + `npm audit` |
| Container image scan | Trivy `image` (when a Dockerfile exists) | ✅ `container` job |
| Dockerfile lint | Hadolint (when a Dockerfile exists) | ✅ `container` job |
| CodeScene | ✅ if the MCP is available | — |
| Local Postgres for running the app | `docker compose up -d` ([compose.yaml](../compose.yaml)) — not used by tests | — |
| Spec-compliance subagent | ✅ | — needs Claude |
| Built-in `/security-review` + `/sentry-security-review` | ✅ | — needs Claude |
| UI screenshots for approval | ✅ | — needs the user |

---

## 6. Limits and upgrade path

| Limit of this setup | What to switch to |
|:--|:--|
| GitHub free minutes (2,000/month on private repos) | Path filters first; then self-hosted runner or paid minutes |
| One Postgres version tested | Matrix over two versions only if Render's version changes |
| Each Go package starts its own Postgres container | Fine for a handful of packages. If startup time adds up, share one container across packages (Testcontainers reuse) or move integration tests into one package |
| Anonymous Docker Hub pulls are rate-limited | Log in to Docker Hub in CI, or pull the image from a mirror such as `public.ecr.aws/docker/library/postgres` |
| One e2e journey on every PR | Fine while it takes seconds. When more journeys are added and the job slows PRs, run the full suite nightly and keep the one journey per PR |
| Single repo-wide `ci.yml` grows long | Split into reusable workflows (`frontend.yml`, `backend.yml`) called from `ci.yml` |

---

## Open decisions

1. ~~**Postgres version**~~ — **settled 2026-12-13:** Render offers Postgres 18 (18.7). CI, `compose.yaml`, `dbtest`, the e2e test and `render.yaml` are pinned to major 18, so tests and `pg_dump` match production. Revisit when Render offers a newer major: bump all of them in one PR.
2. **Branch protection** — the repo owner turns it on in GitHub settings (§2.10); this session's GitHub access can't change it.
