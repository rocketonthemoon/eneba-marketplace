# Deploy Runbook — First Render Deploy (Walking Skeleton)

**Why this exists:** three facts about hosting can only be learned on the real platform, and the auth design depends on them:

1. Does a cookie survive the static site's `/api/*` rewrite?
2. How many proxies add themselves to `X-Forwarded-For`?
3. Is the database on Postgres 18? (Render offers 18.7; everything is pinned to 18, so this is a confirmation.)

This page is the step-by-step for roadmap PR 3 ([implementation.md](./implementation.md)): set up Render once, run the checks, and write down the answers.

**Related docs:** [operations.md §2–3](./operations.md) · [api-conventions.md §3, §5, §9](./api-conventions.md) · [`render.yaml`](../render.yaml)

---

## What gets deployed

A **Blueprint** is Render's name for a `render.yaml` file that describes several services at once. Ours creates three:

| Service | Render type | What it is |
|:--|:--|:--|
| `eneba-web` | Static site | The built SPA (`frontend/dist`) |
| `eneba-api` | Web service (Docker) | The Go API from `backend/Dockerfile`. It applies pending migrations at startup, then serves |
| `eneba-db` | Postgres (free) | The database. **Deleted by Render after 30 days** on the free plan |

The browser only ever talks to `eneba-web`. The static site forwards `/api/*` to the API, so cookies are first-party:

```mermaid
flowchart LR
    B[Browser] -->|"https://eneba-web-jpx2.onrender.com/..."| W[eneba-web<br/>static site]
    W -->|"/api/* rewrite"| A[eneba-api<br/>Go, Docker]
    W -->|"/* → index.html"| B
    A --> D[(eneba-db<br/>Postgres)]
```

---

## Before you start

- This PR is merged and CI is green on `main`.
- You have a Render account connected to the GitHub repo.

---

## Step 1 — Create the services from the Blueprint

1. Render dashboard → **New** → **Blueprint**.
2. Pick the repo `rocketonthemoon/eneba-marketplace`, branch `main`. Render finds `render.yaml`.
3. Render asks for the values marked `sync: false`:

| Variable | What to enter |
|:--|:--|
| `FRONTEND_ORIGIN` | `https://eneba-web-jpx2.onrender.com` — exactly, no trailing slash |
| `DATABASE_URL` | Leave a placeholder for now (e.g. `postgres://pending`). The database doesn't exist yet |
| `KEY_ENCRYPTION_SECRET` · `KEY_HASH_SECRET` | Two **different** values, each from `openssl rand -base64 32`. Save both in the team password manager first: if the encryption secret is lost, every stored key is unreadable |

4. Apply. The static site and the database should come up; the API's first deploy fails until step 2. That is expected.

---

## Step 2 — Point the API at the database

1. Open `eneba-db` → **Connections** → copy the **Internal Database URL**.
2. Add `?sslmode=require` to the end.
   - Example: `postgres://eneba:•••@dpg-xxxx-a/eneba` → `postgres://eneba:•••@dpg-xxxx-a/eneba?sslmode=require`
   - **Why:** in production the API refuses a database URL that doesn't require TLS ([operations.md §1](./operations.md)).
3. Open `eneba-api` → **Environment** → set `DATABASE_URL` to that value → **Save**.
4. `eneba-api` → **Manual Deploy** → **Deploy latest commit**.

**If the API log then says the TLS connection failed:** Render's internal address may not offer TLS. Try the **External Database URL** with `?sslmode=require` instead. Write down which one worked; that is a finding to report.

---

## Step 3 — Confirm the settings Render applied

Render's Blueprint format changes over time, so check by eye that it took our settings:

| Where | Setting | Must be |
|:--|:--|:--|
| `eneba-api` → Settings | Auto-Deploy | **Off** |
| `eneba-web` → Settings | Auto-Deploy | **Off** |
| `eneba-api` → Settings | Health Check Path | `/healthz` (not `/readyz`) |
| `eneba-web` → Redirects/Rewrites | Rules, in this order | `/api/*` → `https://eneba-api-u7y4.onrender.com/api/*` (Rewrite), then `/*` → `/index.html` (Rewrite) |
| Service URLs | Names | `eneba-api-u7y4.onrender.com` and `eneba-web-jpx2.onrender.com` (Render added the suffixes: `eneba-api` and `eneba-web` were taken) |

**If a name was taken** and Render added a suffix (e.g. `eneba-api-x7k2.onrender.com`): fix the rewrite in the dashboard now, and report the real URLs so `render.yaml` and `FRONTEND_ORIGIN` are updated in the next PR.

---

## Step 4 — Run the checks

**Done on 2026-12-13** ([results](#results-2026-12-13)). The temporary `/api/diag/*` endpoints that Checks 1 and 2 use were removed afterwards (roadmap PR 19b). To measure again, for example after a hosting change, restore `backend/internal/platform/diag` from git history on a branch, deploy it, and remove it again when done.

Replace the URLs if yours differ. Free services sleep when idle, so **the first request can take up to a minute** (a cold start).

### Check 0 — It's alive

```bash
curl -s https://eneba-api-u7y4.onrender.com/healthz   # {"status":"ok"}
curl -s https://eneba-api-u7y4.onrender.com/readyz    # {"status":"ready"}
```

- In `eneba-api` → **Logs**, there is a line `"msg":"migrations applied","versions":"001"`. On later deploys it says `"versions":"none"`.
- Open `https://eneba-web-jpx2.onrender.com` and `https://eneba-web-jpx2.onrender.com/search` in a browser. Both show the SPA. The second proves the `/*` rewrite.

### Check 1 — The cookie survives the rewrite

**In a real browser** (the check is about browser cookie rules, so `curl` alone isn't enough):

1. Open `https://eneba-web-jpx2.onrender.com/api/diag/cookie`. It shows `{"cookieReceived":false}`.
2. Reload. It must now show `{"cookieReceived":true}`.
3. DevTools → Application → Cookies → `https://eneba-web-jpx2.onrender.com`: a cookie `__Host-diag` is listed with **HttpOnly**, **Secure** and **SameSite Lax**.

| Result | Meaning |
|:--|:--|
| `true` on the reload | Pass: same-origin cookies work through the rewrite ([api-conventions.md §3](./api-conventions.md)) |
| Still `false`, or the cookie is missing or blocked in DevTools | Fail: the custom domain becomes an MVP requirement ([implementation.md](./implementation.md), PR 3 "Done when") |

### Check 2 — Count the proxies (`TRUSTED_PROXY_HOPS`)

Send a fake entry so it's easy to see where your own address lands:

```bash
curl -s -H 'X-Forwarded-For: 198.51.100.1' https://eneba-web-jpx2.onrender.com/api/diag/forwarded
```

Example answer:

```json
{"remoteAddr":"10.201.3.4:51234","xForwardedFor":["198.51.100.1","84.15.22.7","10.200.1.9"]}
```

How to read it:

- `198.51.100.1` is the fake entry: a client can write anything there, which is why we never trust the left side.
- Find **your own public IP** in the list (`84.15.22.7` above). Search "what is my IP" if unsure.
- `TRUSTED_PROXY_HOPS` = your IP's position **counted from the right**, starting at 1. In the example the list ends `…, 84.15.22.7, 10.200.1.9`, so your IP is 2nd from the right → `TRUSTED_PROXY_HOPS=2`.

Run it **twice more** and write down both answers:

```bash
# 1. Without the fake entry: the count from the right must be the same.
curl -s https://eneba-web-jpx2.onrender.com/api/diag/forwarded
# 2. Straight to the API, skipping the static site.
curl -s -H 'X-Forwarded-For: 198.51.100.1' https://eneba-api-u7y4.onrender.com/api/diag/forwarded
```

**Why the second one matters:** if calling the API directly gives a *smaller* count, a client could skip the static site and have the fake entry treated as their IP, which would let them dodge the rate limiter (handled with PR 19b, see "What happens next").

Then set the measured values in `eneba-api` → Environment (or `render.yaml`): `TRUSTED_PROXY_HOPS` is the **direct** count. If the count through the static site is higher, the static site is a relay: set `TRUSTED_RELAY_CIDRS` to the range of the address found at position `TRUSTED_PROXY_HOPS` from the right in the static-site answer, and `TRUSTED_RELAY_HOPS` to the difference between the two counts ([api-conventions.md §5](./api-conventions.md)). Set all three together: hops alone would put every store visitor in one rate-limit bucket.

### Check 3 — The Postgres version

`eneba-db` → **Info** shows the PostgreSQL version. Write down the **major** number. It should be **18**: `render.yaml` asks for it, and CI, `compose.yaml`, `dbtest` and the e2e test are pinned to it ([ci.md, open decision 1](./ci.md)). If it differs, stop and bump them all in one PR.

### Check 4 — Response headers

```bash
curl -sI https://eneba-web-jpx2.onrender.com/                 # the SPA shell
curl -sI https://eneba-web-jpx2.onrender.com/fonts/120f092d.woff2
curl -sI 'https://eneba-web-jpx2.onrender.com/api/products?limit=1'
```

| Response | Must have |
|:--|:--|
| `/` | `content-security-policy`, `strict-transport-security`, `x-content-type-options: nosniff`, `referrer-policy`, `cache-control: no-cache` |
| `/fonts/...` (and `/assets/...`) | `cache-control: public, max-age=31536000, immutable` — and **only** that value |
| `/api/...` | `cache-control: no-store` from the API. Note it if the static site's `no-cache` or CSP were added too |

---

## Step 5 — Report back

Paste this table, filled in, into the conversation. The next PRs use it.

| Finding | Value |
|:--|:--|
| Service URLs (web, api) | |
| `DATABASE_URL` that worked (internal or external, with `sslmode=require`) | |
| Check 1: cookie returned through the rewrite? | yes / no |
| Check 2: count via the static site, with and without the fake entry | |
| Check 2: count calling the API directly | |
| Check 3: Postgres major | |
| Check 4: any header missing or doubled | |

### Results (2026-12-13)

| Finding | Value |
|:--|:--|
| Service URLs (web, api) | `https://eneba-web-jpx2.onrender.com`, `https://eneba-api-u7y4.onrender.com` |
| `DATABASE_URL` that worked | Internal URL with `sslmode=require` for the API; the **external** URL for the seed run from a laptop |
| Check 0 | `/healthz` ok, `/readyz` ready; `/` and `/search` serve the SPA |
| Check 1: cookie returned through the rewrite? | **yes** (`false`, then `true`; `__Host-diag; HttpOnly; Secure; SameSite=Lax`). No custom domain needed |
| Check 2: count via the static site, with and without the fake entry | **6** both times; the 3rd from the right is the static site's egress `74.220.48.2` |
| Check 2: count calling the API directly | **3** → `TRUSTED_PROXY_HOPS=3`, `TRUSTED_RELAY_CIDRS=74.220.48.0/24`, `TRUSTED_RELAY_HOPS=3` |
| Check 3: Postgres major | 18 (`render.yaml`, `postgresMajorVersion: "18"`) |
| Check 4: any header missing or doubled | `/` and `/api/` correct. `/assets/*` and `/fonts/*` were served `no-cache`: the `/*` rule listed first won. Fixed by listing them before `/*` (PR 19b). Render also replaces our HSTS with its own, stronger `max-age=315360000; includeSubdomains; preload` |

**What happens next:**

| PR | Uses |
|:--|:--|
| The deploy work with roadmap PR 19b (live services come last, [implementation.md](./implementation.md)) | **Done (2026-12-13):** `TRUSTED_PROXY_HOPS=3` plus the store site as a relay (`TRUSTED_RELAY_*`); `/api/diag/*` removed; asset cache headers fixed (the Postgres major is already pinned to 18) |
| Auth (roadmap PR 6, already built against a fake Google) | The cookie result; if it failed, the custom domain becomes a requirement |

---

## Turning on `deploy.yml` (roadmap PR 19b)

[`deploy.yml`](../.github/workflows/deploy.yml) skips with a notice until these exist. Create a GitHub environment first: repository **Settings → Environments → New environment** `production`, with **Deployment branches** limited to `main`. Then add, in that environment:

| Name | Kind | Where it comes from |
|:--|:--|:--|
| `RENDER_DEPLOY_HOOK_API` | Secret | `eneba-api` → Settings → **Deploy Hook** |
| `RENDER_DEPLOY_HOOK_WEB` | Secret | `eneba-web` → Settings → **Deploy Hook** |
| `API_PUBLIC_URL` | Variable | `https://eneba-api-u7y4.onrender.com` (or the API's custom domain), used for the `/readyz` check |

- A deploy hook URL is a credential: anyone who has it can start a deploy. Keep it only in the `production` environment's secrets (so only the deploy job on `main` can read it) and the team password manager; if it leaks, regenerate it in Render.
- Leave Render's **Auto-Deploy** off, so only green `main` deploys.

## Day-to-day deploys (by hand, until `deploy.yml` is on)

1. Merge to `main` and wait for CI to go green.
2. `eneba-api` → **Manual Deploy** → **Deploy latest commit**. Watch the log for `migrations applied`, then check `/readyz`.
3. `eneba-web` → **Manual Deploy** → **Deploy latest commit**.

**Rollback:** Manual Deploy → pick the previous commit. Safe because every migration stays compatible with the previous release ([operations.md §2](./operations.md)).

---

## Limits and upgrade path

| Limit (free plan) | Effect | When it hurts → what to switch to |
|:--|:--|:--|
| Services sleep after ~15 min idle | First request after idle takes up to a minute | Real buyers → a paid instance (always on) |
| No pre-deploy command | Migrations run at startup instead ([operations.md §2](./operations.md)) | Paid plan → move `api migrate` to the pre-deploy command |
| Free Postgres deleted after 30 days | Data loss unless rebuilt from migrations + seed | Before real data → paid Postgres, plus the nightly backup ([operations.md §4](./operations.md)) |
| Deploy hooks start a deploy of the newest commit, not a chosen one | `deploy.yml` checks `main` is still the green commit right before each hook; a push in the seconds between that check and the hook could still deploy an untested commit | More than one deploy a day → Render's API with an API key, which can deploy a given commit and report its status |
