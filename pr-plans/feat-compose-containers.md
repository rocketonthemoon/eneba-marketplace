# PR #<number> — Containerize frontend & wire backend + frontend in compose.yaml

**Branch:** `feat/compose-containers` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- Add a multi-stage `frontend/Dockerfile` (digest-pinned `node:26-alpine` build → unprivileged `nginxinc/nginx-unprivileged` static server) and `frontend/nginx.conf` (SPA fallback `/* -> /index.html`, same-origin `/api/` proxy to `http://backend:8080`, security & cache headers matching `render.yaml`).
- Update build-context ignore rules (`.dockerignore` and per-Dockerfile `.dockerignore` files if supported, keeping `backend/Dockerfile` context minimal) so CI's `container` job (`docker build -f <Dockerfile> .`) builds both `backend/Dockerfile` and `frontend/Dockerfile` cleanly.
- Wire `backend` (internal-only, no host port binding) and `frontend` (`127.0.0.1:${FRONTEND_PORT:-5173}:8080`) alongside `postgres` in `compose.yaml`, starting all three by default while keeping `compose up postgres` usable standalone.
- Add Dependabot `docker` coverage for `/frontend` in `.github/dependabot.yml` (matching `/backend`) and update `specification/project-structure.md` / `.env.example` as needed.

## Why
Run the full Postgres 19 + Go API + React SPA stack locally with one `docker compose up` / `podman compose up` command using first-party same-origin `/api/` proxying matching production.

## Choices
| Question | Decision |
|:--|:--|
| Branch separation | New branch `feat/compose-containers` off `main` after PR #36 merged |
| Compose default services | `postgres`, `backend`, and `frontend` all start by default |
| Compose filename & ports | Keep `compose.yaml`; `frontend` on `127.0.0.1:5173`; `backend` internal-only (`expose: ["8080"]`) |

## Steps
- [x] Branch `feat/compose-containers` from updated `main` and record approved plan
- [x] Pin base image digests and create `frontend/Dockerfile` + `frontend/nginx.conf` + context ignore rules
- [x] Wire `backend` and `frontend` services in `compose.yaml` (+ `.github/dependabot.yml` / `.env.example` / spec links)
- [x] Build & verify stack end-to-end with Podman (`compose up`, `/healthz`, `/readyz`, `/api/*` proxy, SPA routes)
- [ ] Run pre-push checks, CodeScene checks, spec compliance check, open PR, watch CI, and generate changelog

## Approval
- 2026-12-13: user approved compose/container plan (`postgres` + `backend` + `frontend` by default, `compose.yaml`, frontend on `localhost:5173`, `backend` exposed internally only).
