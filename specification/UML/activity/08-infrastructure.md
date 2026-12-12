# Activity Diagrams — Infrastructure & Cross-Cutting

**Why this matters:** On Render's free tier the backend sleeps after 15 minutes idle. These flows keep the site usable during cold starts and protect it from bots and broken deploys.

**Sources:** [07-infrastructure.md](../../userstories/07-infrastructure.md) · [edge-cases.md §8](../../edge-cases.md) · [specs.md §4, §7](../../specs.md) · [api-conventions.md](../../api-conventions.md) · [ci.md](../../ci.md)

---

## 1. Request through middleware — rate limit and Origin check (US-7.5)

```mermaid
flowchart TD
    start([HTTP request arrives])
    exempt{"Path is /healthz, /readyz<br/>or POST /api/webhooks/payment?"}
    skipRl[Skip rate limiter]
    rl{Per-IP limit exceeded?<br/>60 req/min, configurable}
    e429([429 RATE_LIMITED + Retry-After])
    method{Non-GET request<br/>and not the webhook?}
    origin{Origin header =<br/>FRONTEND_ORIGIN?}
    e403([403 ORIGIN_NOT_ALLOWED])
    next[Request ID, session auth<br/>webhook: HMAC instead of session]
    checkout{POST /api/orders/checkout<br/>over 10/min for this user?}
    pool{Free DB connection in pgxpool?}
    e503([503 — pool exhausted, edge 8.2])
    handler[Handler]
    done([Response])

    start --> exempt
    exempt -- Yes --> skipRl --> method
    exempt -- No --> rl
    rl -- Yes --> e429
    rl -- No --> method
    method -- Yes --> origin
    method -- No --> next
    origin -- No --> e403
    origin -- Yes --> next
    next --> checkout
    checkout -- Yes --> e429
    checkout -- No --> pool
    pool -- No --> e503
    pool -- Yes --> handler --> done

    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class start,exempt,skipRl,rl,method,origin,next,checkout,pool,handler,done api
    class e429,e403,e503 err
```

> The exact order in which middleware runs is an implementation choice; the order above is illustrative. Limits and exemptions come from [api-conventions.md §4–5](../../api-conventions.md).

---

## 2. Health checks (US-7.1)

```mermaid
flowchart TD
    start([Render probes the service])
    which{Endpoint}
    live(["/healthz → 200 if the process is running"])
    ping["/readyz: try Postgres via pgxpool"]
    dbOk{DB reachable and<br/>pool not exhausted?}
    ready([200 OK])
    notReady([503])

    start --> which
    which -- /healthz --> live
    which -- /readyz --> ping --> dbOk
    dbOk -- Yes --> ready
    dbOk -- No --> notReady

    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class start,which,live,ping,dbOk,ready api
    class notReady err
```

---

## 3. Cold start in the browser (US-7.4, edge case 8.1)

```mermaid
flowchart TD
    start([Buyer opens the site after 15+ min idle])
    shell[SPA shell loads instantly from CDN]
    skel[API sections show skeleton loaders]
    apiCall[API requests sent — backend waking up<br/>each request times out after 20 s]
    t5{No response after 5 s?}
    banner[Show 'Retrying…' banner]
    t20{No response after 20 s?}
    fallback[Banner adds 'Retry Connection' button<br/>automatic retries continue with backoff]
    t60{Still nothing at 60 s?}
    stopAuto[Stop automatic retries<br/>keep the button]
    manual([Buyer clicks retry])
    hydrate([API responds → UI hydrates, no full reload])

    start --> shell --> skel --> apiCall --> t5
    t5 -- No --> hydrate
    t5 -- Yes --> banner --> t20
    t20 -- No --> hydrate
    t20 -- Yes --> fallback --> t60
    t60 -- No --> hydrate
    t60 -- Yes --> stopAuto --> manual --> apiCall

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    class start,shell,skel,apiCall,t5,banner,t20,fallback,t60,stopAuto,manual,hydrate buyer
```

---

## 4. Server startup — fail fast on config (edge case 6.3)

```mermaid
flowchart TD
    start([Process starts])
    load[Config loader reads environment variables]
    missing{Any required variable missing?<br/>e.g. KEY_ENCRYPTION_SECRET, KEY_HASH_SECRET}
    crash([Exit immediately with an error])
    pool[Open pgxpool, small max connections<br/>e.g. 10 on free tier]
    migrate[Apply pending migrations<br/>under a Postgres advisory lock]
    migFail([Exit — Render keeps the old version])
    sweep[Run one sweep now, then every 60 s:<br/>provider check, order expiry,<br/>session and webhook cleanup]
    serve([Serve HTTP])

    start --> load --> missing
    missing -- Yes --> crash
    missing -- No --> pool --> migrate
    migrate -- Failed --> migFail
    migrate -- OK --> sweep --> serve

    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class start,load,missing,pool,migrate,sweep,serve api
    class crash,migFail err
```

---

## 5. CI pipeline (US-7.2)

```mermaid
flowchart TD
    start([PR opened or push to main])
    subgraph FE [frontend job]
        fe1[npm ci] --> fe2[npm run lint] --> fe3[npm run build<br/>tsc + Vite] --> fe4[npm audit]
    end
    subgraph BE [backend job]
        be1[gofmt + go mod tidy check] --> be2[golangci-lint] --> be3[go vet + govulncheck] --> be4[go test -race ./...<br/>Postgres via Testcontainers]
    end
    subgraph MG [migrations job]
        mg1[Apply all migrations to fresh Postgres]
    end
    subgraph SEC [security job]
        sec1[Gitleaks — full history] --> sec2[Trivy fs — vulns, secrets, misconfig]
    end
    subgraph CT [container job]
        ct1{Any Dockerfile?} -- Yes --> ct2[docker build] --> ct3[Trivy image scan]
        ct1 -- No --> ct4[Skip — pass]
    end
    subgraph CQ [CodeQL workflow]
        cq1[Analyse Go + TypeScript<br/>security-extended]
    end
    all{All jobs green?}
    merge([PR can be merged])
    block([Merge blocked])

    start --> fe1
    start --> be1
    start --> mg1
    start --> sec1
    start --> ct1
    start --> cq1
    fe4 --> all
    be4 --> all
    mg1 --> all
    sec2 --> all
    ct3 --> all
    ct4 --> all
    cq1 --> all
    all -- Yes --> merge
    all -- No --> block
```

> Required backend tests: concurrent 2-buyer last-key race, duplicate webhook dedup, invalid HMAC rejection, expired session / banned user auth. Details: [ci.md](../../ci.md).

---

## 6. Seeding a dev database (US-7.3)

```mermaid
flowchart TD
    start([Developer runs go run ./cmd/seed])
    env{DATABASE_URL, KEY_ENCRYPTION_SECRET,<br/>KEY_HASH_SECRET and R2_* set?}
    crash([Exit with an error — secrets are never hardcoded])
    products[Insert sample products, skip existing<br/>games, DLCs, gift cards, e-gifts]
    covers[Upload missing cover images to R2<br/>skipped in dev/test without R2;<br/>cover_key is always stored]
    keys[For each test key: HMAC-SHA256 with KEY_HASH_SECRET<br/>encrypt with AES-256-GCM]
    exists{Hash already stored?}
    skip[Skip — idempotent]
    insert[Insert key in a test status]
    done([Done — safe to run twice])

    start --> env
    env -- No --> crash
    env -- Yes --> products --> covers --> keys --> exists
    exists -- Yes --> skip --> done
    exists -- No --> insert --> done

    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    classDef ext fill:#fef3c7,stroke:#b45309,color:#0f172a
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class start,env,products,keys,exists,skip,insert,done api
    class covers ext
    class crash err
```
