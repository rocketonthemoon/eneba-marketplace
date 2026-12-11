# Activity Diagrams — Infrastructure & Cross-Cutting

**Why this matters:** On Render's free tier the backend sleeps after 15 minutes idle. These flows keep the site usable during cold starts and protect it from bots and broken deploys.

**Sources:** [07-infrastructure.md](../../specification/userstories/07-infrastructure.md) · [edge-cases.md §8](../../specification/edge-cases.md) · [specs.md §4, §7](../../specification/specs.md)

---

## 1. Request through middleware — rate limit (US-7.5)

```mermaid
flowchart TD
    start([HTTP request arrives])
    health{Path is /healthz or /readyz?}
    skipRl[Skip rate limiter]
    rl{Per-IP limit exceeded?<br/>e.g. 60 req/min}
    e429([429 Too Many Requests + Retry-After])
    cors{Origin in allowlist?}
    corsNo([Browser blocks the response<br/>no wildcard origin with credentials])
    next[Request ID, session auth]
    pool{Free DB connection in pgxpool?}
    e503([503 — pool exhausted, edge 8.2])
    handler[Handler]
    done([Response])

    start --> health
    health -- Yes --> skipRl --> next
    health -- No --> rl
    rl -- Yes --> e429
    rl -- No --> cors
    cors -- No --> corsNo
    cors -- Yes --> next
    next --> pool
    pool -- No --> e503
    pool -- Yes --> handler --> done

    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class start,health,skipRl,rl,cors,next,pool,handler,done api
    class e429,corsNo,e503 err
```

> The order in which middleware runs is not specified ([specs.md §1](../../specification/specs.md) only lists them). The order above is illustrative.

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
    apiCall[API requests sent — backend waking up]
    t5{No response after 5 s?}
    banner[Show 'Retrying…' banner]
    t20{No response after 20 s?}
    fallback[Show 'Retry Connection' fallback<br/>with manual retry button]
    manual([Buyer clicks retry])
    hydrate([API responds → UI hydrates, no full reload])

    start --> shell --> skel --> apiCall --> t5
    t5 -- No --> hydrate
    t5 -- Yes --> banner --> t20
    t20 -- No --> hydrate
    t20 -- Yes --> fallback --> manual --> apiCall

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    class start,shell,skel,apiCall,t5,banner,t20,fallback,manual,hydrate buyer
```

---

## 4. Server startup — fail fast on config (edge case 6.3)

```mermaid
flowchart TD
    start([Process starts])
    load[Config loader reads environment variables]
    missing{Any required variable missing?<br/>e.g. KEY_ENCRYPTION_SECRET}
    crash([Exit immediately with an error])
    pool[Open pgxpool, small max connections<br/>e.g. 10 on free tier]
    sweep[Start 60 s reservation sweeper]
    serve([Serve HTTP])

    start --> load --> missing
    missing -- Yes --> crash
    missing -- No --> pool --> sweep --> serve

    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class start,load,missing,pool,sweep,serve api
    class crash err
```

---

## 5. CI pipeline (US-7.2)

```mermaid
flowchart TD
    start([PR opened or push to main])
    subgraph FE [Frontend job]
        fe1[npm ci] --> fe2[npm run build<br/>tsc + Vite]
    end
    subgraph BE [Backend job]
        be1[golangci-lint] --> be2[go vet ./...] --> be3[go test -race ./...<br/>with ephemeral Postgres]
    end
    subgraph MG [Migrations job]
        mg1[Apply all migrations to fresh Postgres]
    end
    all{All jobs green?}
    merge([PR can be merged])
    block([Merge blocked])

    start --> fe1
    start --> be1
    start --> mg1
    fe2 --> all
    be3 --> all
    mg1 --> all
    all -- Yes --> merge
    all -- No --> block
```

> Required backend tests: concurrent 2-buyer last-key race, duplicate webhook dedup, invalid HMAC rejection, expired session / banned user auth.
