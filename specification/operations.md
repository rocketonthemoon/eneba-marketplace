# Operations — Configuration, Migrations, Deploys, Backups

How the app is configured and how the database changes safely over time.

**Related docs:** [ci.md](./ci.md) · [specs.md §3–4](./specs.md) · [project-structure.md](./project-structure.md)

---

## Why this matters

A missing secret or a half-applied migration breaks production in ways tests can't catch. Writing the rules down means every developer (and every deploy) does the same thing.

---

## 1. Environment variables

All secrets and settings come from environment variables — never from code ([General.md](./General.md)). The backend's config loader reads them once at startup and **refuses to start** if a required one is missing.

| Variable | Used by | Required | Example / notes |
|:--|:--|:--|:--|
| `DATABASE_URL` | Backend, seed | Yes | `postgres://eneba:eneba@localhost:5432/eneba?sslmode=disable` locally |
| `KEY_ENCRYPTION_SECRET` | Backend, seed | Yes | 32 random bytes, base64. Encrypts keys (AES-256-GCM) |
| `KEY_HASH_SECRET` | Backend, seed | Yes | 32 random bytes, base64. HMAC-SHA256 for duplicate-key detection. Separate from the encryption secret |
| `GOOGLE_CLIENT_ID` · `GOOGLE_CLIENT_SECRET` | Backend | Yes | Google OAuth app |
| `OAUTH_CALLBACK_URL` | Backend | Yes | `https://<frontend>/api/auth/google/callback` |
| `FRONTEND_ORIGIN` | Backend | Yes | Exact origin for the CSRF `Origin` check ([api-conventions.md §4](./api-conventions.md)) |
| `PAYMENT_PROVIDER` | Backend | Yes | `stripe` or `mock` (tests and local dev) |
| `PAYMENT_WEBHOOK_SECRET` | Backend | Yes | Verifies the webhook HMAC for **both** adapters. With `stripe` it is Stripe's webhook signing secret; with `mock` any random string, which the mock also signs with |
| `STRIPE_SECRET_KEY` | Backend | If `stripe` | Test-mode key only in the MVP |
| `R2_ACCOUNT_ID` · `R2_ACCESS_KEY_ID` · `R2_SECRET_ACCESS_KEY` · `R2_BUCKET` | Seed | Yes for seed | Product cover images |
| `R2_PUBLIC_BASE_URL` | Backend | Yes | Base URL the frontend uses for cover images |
| `PORT` | Backend | No | Default `8080` |
| `VITE_API_URL` | Frontend build | No | Default `/api` (same origin via the Render rewrite) |
| `POSTGRES_USER` · `POSTGRES_PASSWORD` · `POSTGRES_DB` · `POSTGRES_PORT` | `compose.yaml` | No | Local Docker Postgres only |

- Local defaults live in the root [`.env.example`](../.env.example). Copy it to `.env` (gitignored).
- **Secret rotation:** rotating `KEY_ENCRYPTION_SECRET` needs a one-off re-encryption job ([edge-cases.md 6.3](./edge-cases.md)). Rotating `KEY_HASH_SECRET` needs every `key_hash` recomputed. Neither is in the MVP.

---

## 2. Migrations

A migration is a SQL file that changes the database schema.

### Rules

| Rule | Example | Why |
|:--|:--|:--|
| Name files `NNN_short_name.sql`, three digits, no gaps | `001_init.sql`, `002_search.sql` | Filename order is apply order |
| **Never edit a file once it is on `main`** | Fix a mistake with `003_fix_x.sql` | Databases that already ran it would silently diverge |
| Forward-only | No "down" files | Simpler; restore from backup if something goes very wrong |
| One transaction per file | `psql --single-transaction -v ON_ERROR_STOP=1 -f 003_x.sql` | A failing file changes nothing |
| Track what ran | Table `schema_migrations(version text PK, applied_at timestamptz)` | Re-running the runner is safe |

### Who applies them

| Where | How |
|:--|:--|
| CI | The `migrations` job applies every file to a fresh Postgres ([ci.md §2.4](./ci.md)) |
| Tests | Testcontainers runs every file when the container starts ([ci.md §2.3](./ci.md)) |
| Local | `compose.yaml` runs them on an empty volume; later runs use the migration command |
| Render (free plan) | Free web services have no pre-deploy command, so the backend runs the migration step **at startup, before it serves traffic**, holding a Postgres advisory lock so two instances can't both migrate. If a migration fails the process exits, the health check fails, and Render keeps the old version running |

The migration step is a small subcommand of the backend binary (`api migrate`) that applies unapplied files in order and records them in `schema_migrations`.

**Upgrade path:** on a paid Render plan, move the step to a **pre-deploy command** so a failed migration stops the deploy before any new instance starts. If migrations get complex (data backfills, zero-downtime column changes), adopt a dedicated tool such as `goose` with the same file layout.

---

## 3. Deploys

- `main` is always deployable. Render deploys the frontend (static site) and backend (web service) from it.
- Order on each backend deploy: **build → pre-deploy migrations → start → `/readyz` must return 200** before traffic switches.
- The static site has two rewrite rules: `/api/*` → backend URL (same-origin cookies, [api-conventions.md §3](./api-conventions.md)), and `/*` → `/index.html` (client-side routing).
- Automating deploys from CI (`deploy.yml`) is a later step ([ci.md §4](./ci.md)).

---

## 4. Backups (stretch goal)

Render's free Postgres is deleted after 30 days ([specs.md §4.2](./specs.md)). For the MVP, a nightly backup is a **stretch goal** ([scope.md](./scope.md)):

- `backup.yml` runs `pg_dump | gzip` and uploads `backups/pg-YYYY-MM-DD.sql.gz` to R2.
- Until it exists, recreate the database from migrations + `cmd/seed`. The MVP holds only seed data, so nothing real is lost.

**Before real buyers:** backups become **required**, along with a paid Postgres plan.

---

## 5. File storage (R2)

| Use | MVP? | How |
|:--|:--|:--|
| Product cover images | Yes | Uploaded by `cmd/seed`; the backend stores only `cover_key` |
| Avatars | **No upload** | We show the Google profile picture URL (`users.avatar_url`) |
| Browser uploads via presigned URLs | Deferred | Needed for avatar upload and the merchant portal. The design is kept in [specs.md §4.4](./specs.md) |
