# User Stories — Infrastructure & CI/CD

Stories covering developer experience, CI, and deployment reliability.

---

## US-7.1: Health check endpoints

**As a** deployment platform (Render),
**I need** health check endpoints,
**so that** I can tell whether the backend is alive and ready to serve traffic.

### Acceptance Criteria

- [ ] `GET /healthz` returns `200 OK` if the server is running (liveness).
- [ ] `GET /readyz` returns `200 OK` if the server can connect to Postgres (readiness).
- [ ] `GET /readyz` returns `503` if the database connection pool is exhausted or unreachable.
- [ ] Render's health check points at `/healthz`, not `/readyz`: a brief database blip must not make Render restart the instance. `/readyz` is the deploy gate ([operations.md §3](../operations.md)).

---

## US-7.2: CI pipeline catches regressions

**As a** developer pushing code,
**I want** automated checks to run on every PR,
**so that** broken code doesn't reach `main`.

### Acceptance Criteria

- [ ] `ci.yml` runs on every PR and push to `main`.
- [ ] Frontend job: `npm ci` → `npm run lint` → `npm run build` (TypeScript compilation + Vite build) → `npm audit`.
- [ ] Backend job: `golangci-lint` → `go vet ./...` → `go test -race ./...`; integration tests start an ephemeral Postgres container with Testcontainers.
- [ ] Backend tests include:
  - Concurrent 2-buyer last-key race test.
  - Duplicate webhook deduplication test.
  - Invalid HMAC webhook rejection test.
  - Expired session / banned user auth test (`banned_at` set directly in the test database — no ban endpoint exists in the MVP).
- [ ] SQL migration job: applies all migrations to a fresh Postgres to verify they're clean.
- [ ] E2E job: Playwright runs the buyer journey (sign in → browse → checkout with the mock payment → reveal key) against a Testcontainers Postgres ([ci.md §2.6b](../ci.md)).
- [ ] Security job: Gitleaks (full history) and Trivy filesystem scan. Container job: builds each Dockerfile and scans the image with Trivy (passes while no Dockerfile exists). CodeQL analyzes Go and TypeScript ([ci.md](../ci.md)).
- [ ] PR cannot be merged if any check fails.

---

## US-7.3: Seed the database for development

**As a** developer setting up a local environment,
**I want to** run a single command to populate the database with test data,
**so that** I can develop and test without manually inserting rows.

### Acceptance Criteria

- [ ] `go run ./cmd/seed` populates the database with:
  - Sample products (games, DLCs, gift cards, e-gifts) across multiple platforms. The games and DLCs are real titles with their real publisher, developer, release date and genres; descriptions are written for this project and prices are test prices.
  - Games and DLCs use portrait store art committed in `backend/cmd/seed/covers/` and embedded in the seed (from Steam, or eneba.com for titles not on Steam). The art belongs to its publishers and is for this demo only. Gift cards and e-gifts get generated gradient covers.
  - Cover images uploaded to Cloudflare R2 (required in production; a dev or test seed without the `R2_*` variables skips them, [operations.md §1](../operations.md)).
  - AES-256-GCM encrypted test keys (multiple per product, various statuses).
- [ ] The seeder is idempotent — running it twice doesn't create duplicates. A re-run only brings the cover and description of products seeded by an older version up to date.
- [ ] The seeder reads secrets from environment variables (never hardcoded).

---

## US-7.4: Backend handles cold starts gracefully

**As a** buyer visiting the site after a period of inactivity,
**I want** the site to still feel usable during the backend's cold start,
**so that** I don't think the site is broken.

### Acceptance Criteria

- [ ] The frontend SPA shell loads instantly from the CDN (no dependency on the API).
- [ ] API-dependent sections show skeleton loaders.
- [ ] If the API hasn't responded after 5 seconds, a "Retrying…" banner appears.
- [ ] After 20 seconds, a "Retry Connection" fallback with a manual retry button is shown.
- [ ] Once the API responds, the UI hydrates seamlessly — no full page reload needed.

---

## US-7.5: Rate limiting protects the API

**As the** system,
**I need to** limit how many requests a single IP can make,
**so that** bots and aggressive refreshing don't degrade the experience for real users.

### Acceptance Criteria

- [ ] In-process per-IP rate limiter in middleware.
- [ ] Rate limit: configurable (e.g., 60 requests per minute per IP).
- [ ] Exceeding the limit returns `429 RATE_LIMITED` with a `Retry-After` header.
- [ ] Rate limiting does not apply to health check endpoints or the payment webhook ([api-conventions.md §5](../api-conventions.md)).
