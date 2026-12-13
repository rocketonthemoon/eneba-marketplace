# Sequence Diagrams — Infrastructure & Cross-Cutting

**Why this matters:** Shows how platform-level concerns (health probes, rate limiting, cold starts, seeding) interact with the app.

**Sources:** [07-infrastructure.md](../../userstories/07-infrastructure.md) · [edge-cases.md §8](../../edge-cases.md) · [specs.md §4](../../specs.md) · [api-conventions.md §5, §7](../../api-conventions.md)

---

## 1. Health probes (US-7.1)

```mermaid
sequenceDiagram
    autonumber
    participant Render
    participant API as Go API
    participant DB as PostgreSQL

    Note over Render,API: Render's health check uses /healthz only
    Render->>API: GET /healthz
    API-->>Render: 200 OK (process alive)
    Note over Render,API: /readyz is the deploy gate and for manual checks
    Render->>API: GET /readyz (deploy gate)
    API->>DB: Ping via pgxpool (2 s timeout)
    alt DB reachable and pool has capacity
        DB-->>API: OK
        API-->>Render: 200 OK
    else Unreachable or pool exhausted
        API-->>Render: 503
    end
```

---

## 2. Rate limiting (US-7.5, edge case 8.5)

```mermaid
sequenceDiagram
    autonumber
    participant Client as Browser or bot
    participant RL as Rate-limit middleware
    participant H as Handler

    loop Each request
        Client->>RL: GET /api/products
        Note over RL: Client IP = X-Forwarded-For entry<br/>TRUSTED_PROXY_HOPS from the right,<br/>or TRUSTED_RELAY_HOPS further left<br/>when that entry is the store site
        alt Under 60 requests/min for this IP
            RL->>H: Forward
            H-->>Client: 200
        else Over limit
            RL-->>Client: 429 RATE_LIMITED + Retry-After
        end
    end
    Note over Client,RL: /healthz, /readyz and POST /api/webhooks/payment are never limited. Per-user limits: checkout and reveal 10/min, order polling 120/min. Autocomplete 300/min per IP.
```

---

## 3. Cold start (US-7.4, edge case 8.1)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant CDN as Render Static Site
    participant SPA as React SPA
    participant API as Go API (sleeping)

    Buyer->>CDN: Open site
    CDN-->>SPA: SPA shell (instant)
    SPA-->>Buyer: Skeleton loaders
    SPA->>API: GET /api/products
    Note over API: Waking up, 10–50 s
    SPA-->>Buyer: After 5 s: "Retrying…" banner
    alt API answers within 20 s
        API-->>SPA: 200 products
        SPA-->>Buyer: UI hydrates, no reload
    else Still no answer at 20 s (request timed out)
        SPA-->>Buyer: "Retry Connection" button
        loop Automatic retries with backoff, until 60 s
            SPA->>API: GET /api/products
        end
        opt Still nothing at 60 s
            Buyer->>SPA: Click retry
            SPA->>API: GET /api/products
        end
        API-->>SPA: 200 products
        SPA-->>Buyer: UI hydrates, no reload
    end
```

---

## 4. Seeding a dev database (US-7.3)

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Developer
    participant Seed as go run ./cmd/seed
    participant R2 as Cloudflare R2
    participant DB as PostgreSQL

    Dev->>Seed: Run with secrets in env vars
    Seed->>R2: Upload cover images that are missing (skipped in dev/test without R2)
    Seed->>DB: Insert sample products with fixed ids, skip existing (games, DLCs, gift cards, e-gifts)
    Seed->>Seed: Hash each test key (HMAC-SHA256, KEY_HASH_SECRET), encrypt with AES-256-GCM
    Seed->>DB: Insert keys in various statuses (skip existing hash — idempotent)
    Seed-->>Dev: Done (safe to run twice)
```
