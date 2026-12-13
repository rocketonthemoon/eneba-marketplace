# Operations — Configuration, Migrations, Deploys, Backups, Monitoring

How the app is configured and how the database changes safely over time.

**Related docs:** [ci.md](./ci.md) · [specs.md §3–4](./specs.md) · [project-structure.md](./project-structure.md) · [deploy-runbook.md](./deploy-runbook.md)

---

## Why this matters

A missing secret or a half-applied migration breaks production in ways tests can't catch. Writing the rules down means every developer (and every deploy) does the same thing.

---

## 1. Environment variables

All secrets and settings come from environment variables — never from code ([General.md](./General.md)). The backend's config loader reads them once at startup and **refuses to start** if a required one is missing.

| Variable | Used by | Required | Example / notes |
|:--|:--|:--|:--|
| `APP_ENV` | Backend, seed | Yes | `dev`, `test` or `production`. In `production` the config loader refuses `PAYMENT_PROVIDER=mock` (it would hand out keys for free), any `DATABASE_URL` without `sslmode=require` or stricter, and key secrets that are one repeated byte, like the public fake values in `.env.example` |
| `DATABASE_URL` | Backend, seed | Yes | `postgres://eneba:eneba@localhost:5432/eneba?sslmode=disable` locally; TLS required in production |
| `KEY_ENCRYPTION_SECRET` · `KEY_ENCRYPTION_VERSION` | Backend, seed | Yes | 32 random bytes, base64, and its version number (1–255). Encrypts keys (AES-256-GCM); the version is the first byte of every ciphertext ([ER](./ER/database-schema.md)) |
| `KEY_ENCRYPTION_SECRET_PREVIOUS` | Backend, seed | Only during a rotation | The old secret, used to decrypt keys that still carry the old version byte. It decrypts version `KEY_ENCRYPTION_VERSION − 1`, so it needs version 2 or more |
| `KEY_HASH_SECRET` | Backend, seed | Yes | 32 random bytes, base64. HMAC-SHA256 for duplicate-key detection. Separate from the encryption secret |
| `GOOGLE_CLIENT_ID` · `GOOGLE_CLIENT_SECRET` | Backend | Yes | Google OAuth app |
| `OAUTH_STATE_SECRET` | Backend | Yes | 32 random bytes, base64. Signs the short-lived OAuth `state` cookie ([api-conventions.md §4](./api-conventions.md)). Production refuses one repeated byte, like the fake value in `.env.example` |
| `TRUSTED_PROXY_HOPS` | Backend | Yes | How many proxies append to `X-Forwarded-For` in front of the API. Measured on Render: `3`. `0` locally ([api-conventions.md §5](./api-conventions.md)) |
| `TRUSTED_RELAY_CIDRS` · `TRUSTED_RELAY_HOPS` | Backend | Both or neither; need `TRUSTED_PROXY_HOPS` ≥ 1 | The store site's outbound ranges as network addresses (`74.220.48.0/24` on Render, comma-separated) and how many more entries its path adds (`3`, at least 1). Lets the API find the visitor behind the store site's `/api/*` rewrite ([api-conventions.md §5](./api-conventions.md)) |
| `OAUTH_CALLBACK_URL` | Backend | Yes | `https://<frontend>/api/auth/google/callback`; an absolute URL, `https` in production |
| `FRONTEND_ORIGIN` | Backend | Yes | Exact origin for the CSRF `Origin` check ([api-conventions.md §4](./api-conventions.md)) |
| `PAYMENT_PROVIDER` | Backend | Yes | `stripe` or `mock` (tests and local dev). `mock` also serves the dev payment page ([Payment-provider.md §4](./Payment-provider.md)) |
| `PAYMENT_WEBHOOK_SECRET` | Backend | Yes | Verifies the webhook HMAC for **both** adapters. With `stripe` it is Stripe's webhook signing secret; with `mock` any random string, which the mock also signs with |
| `STRIPE_SECRET_KEY` | Backend | If `stripe` | Test-mode key only in the MVP |
| `R2_ACCOUNT_ID` · `R2_ACCESS_KEY_ID` · `R2_SECRET_ACCESS_KEY` · `R2_BUCKET` | Seed | In `production`; optional in `dev` and `test` | Product cover images. Set all four or none. Without them, `dev` and `test` seeds skip the upload and log it; `cover_key` is still stored |
| `R2_PUBLIC_BASE_URL` | Backend | Yes | Base URL the frontend uses for cover images. The API sends `coverUrl` = this URL + `/` + `cover_key`. An absolute URL with no query, `https` in production |
| `R2_BACKUP_BUCKET` · `BACKUP_ENCRYPTION_PUBLIC_KEY` | `backup.yml` | When backups exist | A **separate, private** bucket, and the `age` public key the dump is encrypted with (section 4) |
| `PORT` | Backend | No | Default `8080` |
| `RATE_LIMIT_PER_MINUTE` | Backend | No | Default `60`. Requests per minute per client IP on `/api` routes ([api-conventions.md §5](./api-conventions.md)) |
| `VITE_API_URL` | Frontend build | No | Default `/api` (same origin via the Render rewrite) |
| `POSTGRES_USER` · `POSTGRES_PASSWORD` · `POSTGRES_DB` · `POSTGRES_PORT` | `compose.yaml` | No | Local Docker Postgres only |

- Local defaults live in the root [`.env.example`](../.env.example). Copy it to `.env` (gitignored).
- **Rotating `KEY_ENCRYPTION_SECRET`** (not in the MVP, but the format allows it): set the new secret with the next version number and move the old one to `_PREVIOUS`. New keys use the new version; a small job re-encrypts old keys in batches. Once no ciphertext carries the old version byte, drop `_PREVIOUS` ([edge-cases.md 6.3](./edge-cases.md)). Rotating `KEY_HASH_SECRET` needs every `key_hash` recomputed.
- **Where the secrets live:** in Render's environment settings **and** in the team password manager. Render is not a backup: if `KEY_ENCRYPTION_SECRET` is lost, every stored key becomes unreadable.
- **Limit and upgrade path:** the database URL and the key secret sit in the same Render environment, so one platform compromise exposes both. Before real buyers, move key encryption to a managed key service (envelope encryption: a cloud KMS encrypts per-key data keys).

---

## 2. Migrations

A migration is a SQL file that changes the database schema.

### Rules

| Rule | Example | Why |
|:--|:--|:--|
| Name files `NNN_short_name.sql`, three digits, no gaps | `001_init.sql`, `002_search.sql` | Filename order is apply order |
| **Never edit a file once it is on `main`** | Fix a mistake with `003_fix_x.sql` | Databases that already ran it would silently diverge |
| Forward-only | No "down" files | Simpler; fix forward with a new file. Before backups exist, the fallback is a rebuild from migrations + seed (section 4) |
| **Works with the previous release** | Add a column in release N; drop or rename the old one in release N+1 ("expand, then contract") | While the new instance migrates, the old one keeps serving — and a rollback runs old code on the new schema |
| One transaction per file | `psql --single-transaction -v ON_ERROR_STOP=1 -f 003_x.sql` | A failing file changes nothing |
| Escape hatch | A first line `-- migrate:no-transaction` runs that file outside a transaction | Needed for `CREATE INDEX CONCURRENTLY`, which can't run inside one. Such a file holds one statement only |
| Don't block live traffic | The runner sets `lock_timeout = '5s'` | A schema change stuck behind a long transaction fails fast instead of queueing every checkout behind it |
| Track what ran | Table `schema_migrations(version text PK, checksum text, applied_at timestamptz)` | Re-running the runner is safe. The runner stops if a file's SHA-256 no longer matches its stored checksum — that enforces "never edit" |

### Who applies them

| Where | How |
|:--|:--|
| CI | The `migrations` job runs `api migrate` on a fresh Postgres, and fails if a file that is already on `main` was changed ([ci.md §2.4](./ci.md)) |
| Tests | `dbtest` applies every file with the same runner when the container starts ([ci.md §2.3](./ci.md)) |
| Local | Run `api migrate` against the `compose.yaml` database after the first start and whenever a new migration arrives. It applies only new files, so local data is kept |
| Render (free plan) | Free web services have no pre-deploy command, so the backend runs the migration step **at startup, before it serves traffic**, holding a Postgres advisory lock so two instances can't both migrate. If a migration fails the process exits, the health check fails, and Render keeps the old version running |

The migration step is a small subcommand of the backend binary (`api migrate`) that applies unapplied files in order and records them in `schema_migrations`. It reads the database from `DATABASE_URL` and the files from `-dir` (default `db/migrations`, relative to the working directory). Serving (`api` with no subcommand) runs the same step first and takes the same `-dir` flag; if it fails, `api` logs `"alert": true` and exits before it listens. The Docker image keeps the files at `/app/db/migrations`, its working directory, so the default works there. A version recorded in the database but missing from the folder is ignored, so an older release (a rollback) still starts.

**Upgrade path:** on a paid Render plan, move the step to a **pre-deploy command** so a failed migration stops the deploy before any new instance starts. If migrations get complex (data backfills, zero-downtime column changes), adopt a dedicated tool such as `goose` with the same file layout.

---

## 3. Deploys

- `main` is always deployable. Render deploys the frontend (static site) and backend (web service) from it.
- **Render auto-deploy is off.** Otherwise Render would deploy every push to `main` before CI is green. Deploys are started by [`deploy.yml`](../.github/workflows/deploy.yml) (or by hand from the dashboard until its secrets exist, [deploy-runbook.md](./deploy-runbook.md)):
  1. It runs only after the `CI` workflow succeeds for a push to `main`, one deploy at a time.
  2. A deploy hook deploys the newest commit on `main`, so before each hook it checks that `main` is still the green commit. If not, it skips: the newer commit's own CI run deploys it.
  3. It calls the API's hook, waits 90 s, then polls `/readyz` for up to 10 minutes and fails loudly if it never returns 200. Then it calls the static site's hook.
  - **Limit:** Render keeps the old instance serving until the new one is healthy, so a 200 from `/readyz` shows the service is up, not which commit answered. **Upgrade path:** read the deploy's status from Render's API (needs a Render API key as a secret), or have `/healthz` report the commit.
- Order on each backend deploy (free plan): **build → start → `api` runs the migrate step before it listens (section 2) → `/readyz` returns 200** → traffic switches.
- **Render's health-check path is `/healthz`**, not `/readyz`. A brief database blip makes `/readyz` return 503, and Render would then restart a healthy instance.
- **Rollback:** redeploy the previous commit from the dashboard. It works because every migration stays compatible with the previous release (section 2).
- The static site has two rewrite rules: `/api/*` → backend URL (same-origin cookies, [api-conventions.md §3](./api-conventions.md)), and `/*` → `/index.html` (client-side routing). It also sets the security and cache headers in [api-conventions.md §9](./api-conventions.md).
- **First deploy is early:** the walking-skeleton PR (roadmap PR 3, [implementation.md](./implementation.md)) deploys health checks, migrations, the SPA shell and the rewrite, and checks cookies, `TRUSTED_PROXY_HOPS` and the Postgres version Render offers. CI, `compose.yaml` and `dbtest` are then pinned to that same Postgres major ([ci.md, open decision 1](./ci.md)).
- **Where it is written down:** [`render.yaml`](../render.yaml) (a Render Blueprint) holds the three services, the rewrites and the headers. [deploy-runbook.md](./deploy-runbook.md) lists the dashboard steps and the live checks.

---

## 4. Backups (stretch goal)

Render's free Postgres is deleted after 30 days ([specs.md §4.2](./specs.md)). For the MVP, a nightly backup is a **stretch goal** ([scope.md](./scope.md)):

- `backup.yml` runs `pg_dump` with a **read-only** database role, compresses it, **encrypts it with `age`** (the private key lives only in the password manager), and uploads `backups/pg-YYYY-MM-DD.sql.gz.age` to the **private** `R2_BACKUP_BUCKET` — never the public cover bucket. The dump holds emails, key ciphertext and session hashes.
- **Restore is tested** once when the job is added, by restoring into a scratch database and running the stock-counter invariant check ([search.md](./search.md)).
- **Targets:** lose at most one day of data (RPO 24 h); restore by hand within a few hours (RTO).

### The 30-day rebuild (until backups exist)

The MVP holds only seed and test data, so nothing real is lost — but the date is certain, so it is planned:

| Step | Detail |
|:--|:--|
| 1. Calendar reminder | Set when the database is created, for day 25 |
| 2. Create the new database | Render dashboard; copy its internal `DATABASE_URL` |
| 3. Update the backend's `DATABASE_URL` and redeploy | Startup runs the migrate step (`api` applies pending files before serving) |
| 4. Re-seed | `go run ./cmd/seed` with the **same** `KEY_ENCRYPTION_SECRET` from the password manager. The seed also adds a buyer that can't sign in and one completed mock order holding the sold test keys; remove both before real buyers |
| 5. Check | `/readyz` is 200, the catalog loads, a test checkout works |

**Before real buyers:** backups become **required**, along with a paid Postgres plan.

### Running the seed

**Why a script:** the seed needs ten variables (table in section 1), and typing them by hand is easy to get wrong. Two scripts read them from an env file and run `go run ./cmd/seed` in `backend/`:

```text
scripts/seed.sh   [--env-file .env] [--yes]   # macOS, Linux, Git Bash
scripts\seed.ps1  [-EnvFile .env] [-Yes]      # Windows PowerShell
```

- **Default file:** `.env.prod` in the repo root, the production values. Pass `.env` for a local database. Both are git-ignored; never commit them.
- **Only the seed's variables** are read. The file is parsed, never run as a script.
- **The shell wins:** a variable already set in the terminal is not replaced by the file.
- **Confirms first:** it prints `APP_ENV`, the database host and the R2 bucket (no passwords or secrets) and asks `Seed this database? [y/N]`. `--yes` / `-Yes` skips the question.
- **External database URL:** from your computer, use the Render database's **External** URL plus `?sslmode=require`. The internal URL only works inside Render.
- **Same secrets as the API:** for production, the `KEY_*` values must match the Render `eneba-api` service, or the keys it seeds can't be decrypted.

---

## 5. File storage (R2)

| Use | MVP? | How |
|:--|:--|:--|
| Product cover images | Yes | Uploaded by `cmd/seed`, only when the bucket doesn't have it yet; the backend stores only `cover_key`. Games and DLC use portrait store art (Steam, or eneba.com for titles not on Steam), committed in `backend/cmd/seed/covers/` and embedded in the seed (`covers/<slug>.jpg`); the art belongs to its publishers and is for this demo only. Gift cards get a placeholder drawn in code (`covers/<slug>.png`). A re-run adds no rows; it only updates `cover_key` and `description` of products seeded by an older version |
| Avatars | **No upload** | We show the Google profile picture URL (`users.avatar_url`) |
| Browser uploads via presigned URLs | Deferred | Needed for avatar upload and the merchant portal. The design is kept in [specs.md §4.4](./specs.md) |

---

## 6. Monitoring and alerts

**Why:** on the free tier nobody watches a dashboard, and some failures cost money (`NEEDS_FULFILLMENT`, a payment for an unknown order). They are logged with `"alert": true` and their facts are kept in the database, so they can always be found; telling a person in real time waits for an error tracker (see Alerts below).

### Logs

- One **JSON** line per request (Go `log/slog`): `request_id`, `user_id`, method, route pattern, status, latency in ms, client IP.
- **Never logged:** request or response bodies, cookies, the `Authorization` header, decrypted key codes, OAuth tokens.
- Events that need a human carry `"alert": true` (table below).
- Render keeps logs only briefly on the free tier, which is why the money-relevant facts are also stored in the database (`orders.paid_*`, `webhook_events.payload`).

### Alerts

**The MVP has no error-tracking service** (decision of 2026-12-13: Sentry was dropped because it needs a subscription). Events that need a human are JSON log lines with `"alert": true`, and every `5xx` and panic is logged too. The money-relevant facts are also in the database, so nothing is lost when Render drops old logs.

- **Where to look:** `eneba-api` → **Logs** on Render, searching for `"alert":true`.
- **How often:** after each deploy, and at least daily while there are test buyers. The `NEEDS_FULFILLMENT` runbook query below finds the stuck orders even if the log line is gone.
- **Limit:** nobody is told in real time; a stuck order waits until someone looks.
- **Upgrade path:** before real buyers, send `alert: true` events and `5xx` to an error tracker or alerting service that emails or pages the team (for example Sentry, Grafana Cloud or Better Stack, after comparing their free tiers then). The `alert` field stays the switch.

| Alert | Raised by |
|:--|:--|
| Order became `NEEDS_FULFILLMENT` | Webhook / sweeper ([orders.md §4](./orders.md)) |
| Valid webhook for an unknown order | Webhook ([orders.md §5](./orders.md)) |
| Webhook handler returned `5xx` | Webhook |
| Sweeper run failed, or the provider was unreachable for an order past `expires_at + 32 min` | Sweeper |
| Migration failed at startup | `api` (startup migrate step) |
| A sold key cannot be decrypted on reveal (the line returns `500`; key id only, never a code) | Reveal ([orders.md §7](./orders.md)) |

### Uptime

An external free uptime monitor calls `/healthz` **every 30 minutes** and emails on failure. Not more often: a pinger every few minutes keeps the free instance awake all month and uses up the free instance hours.

### Targets (draft, checked once there is traffic)

| What | Target when the instance is awake |
|:--|:--|
| `GET /api/products` | 99% under 500 ms |
| `POST /api/orders/checkout` | 99% under 3 s (includes the provider call) |
| Webhook to `COMPLETED` | 99% within 5 s of the provider sending it |

### Fixing a `NEEDS_FULFILLMENT` order (runbook)

1. Find them: `SELECT id, order_number, status_reason, paid_amount_cents, provider_payment_id FROM orders WHERE status = 'NEEDS_FULFILLMENT'`.
2. Check the payment in the Stripe dashboard using `provider_payment_id`, and the raw event in `webhook_events.payload`.
3. If keys are now available, allocate them with the checked-in repair script (one transaction, keys locked in `product_id, id` order, order → `COMPLETED`). Otherwise refund in the Stripe dashboard and note it in the order (the `REFUNDED` status is deferred).

**Upgrade path:** metrics (`/metrics` for Prometheus) and tracing (OpenTelemetry) once there is more than one instance or real traffic.
