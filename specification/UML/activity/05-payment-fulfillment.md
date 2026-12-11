# Activity Diagrams — Payment, Fulfillment & Reservation Expiry

**Why this matters:** Once the buyer leaves for the payment page, the order is finished by events we don't control — webhooks that can arrive late, twice, or forged, and buyers who simply walk away. These diagrams show how each case ends safely.

**Sources:** [04-cart-checkout.md](../../userstories/04-cart-checkout.md) (US-4.4 – US-4.6) · [edge-cases.md §5](../../edge-cases.md) · [orders.md §4–6](../../orders.md) · [database-schema.md — Key Lifecycle](../../ER/database-schema.md)

---

## 1. Payment webhook `POST /api/webhooks/payment` (US-4.4, US-4.5)

The route has **no session auth, no Origin check and no rate limit** — the HMAC signature is its only authentication ([orders.md §5](../../orders.md)).

```mermaid
flowchart TD
    start([Provider sends webhook])
    hmac{HMAC signature valid?<br/>checked before any DB write}
    e403([Log attempt → 403])
    begin[BEGIN — one transaction for dedup + fulfilment]
    dedup["INSERT INTO webhook_events (provider, event_id)<br/>ON CONFLICT DO NOTHING"]
    dup{Row inserted?}
    skip([Duplicate → COMMIT, 200])
    kind{Event type}
    other([Other type → COMMIT, 200 — stored, ignored])
    find{Order found?<br/>lock FOR UPDATE}
    unknown([COMMIT, 200 — log 'unknown order'])
    status{Order status}
    ignore([Ignore → COMMIT, 200])
    fail[Order PENDING → EXPIRED<br/>RESERVED keys → AVAILABLE]
    amt{Amount = total_cents<br/>and currency = EUR?}
    sold[Reserved keys → SOLD, stamp sold_at]
    realloc[Late payment: lock fresh AVAILABLE keys<br/>for every line, FOR UPDATE SKIP LOCKED]
    enough{Every line filled?}
    soldNew[Mark fresh keys SOLD]
    nf[Order → NEEDS_FULFILLMENT<br/>allocate nothing, RESERVED keys → AVAILABLE<br/>log alert]
    complete[Order → COMPLETED]
    commit[COMMIT]
    ok([200 OK])
    err([Any error → ROLLBACK, 500<br/>provider retries])

    start --> hmac
    hmac -- No --> e403
    hmac -- Yes --> begin --> dedup --> dup
    dup -- No --> skip
    dup -- Yes --> kind
    kind -- Other --> other
    kind -- Success / failure --> find
    find -- No --> unknown
    find -- Yes --> status
    status -- Failure event, PENDING --> fail --> commit
    status -- Failure event, any other status --> ignore
    status -- Success, COMPLETED or NEEDS_FULFILLMENT --> ignore
    status -- Success, PENDING or EXPIRED --> amt
    amt -- No --> nf
    amt -- Yes, PENDING with keys reserved --> sold --> complete
    amt -- Yes, EXPIRED --> realloc --> enough
    enough -- Yes --> soldNew --> complete
    enough -- No --> nf
    complete --> commit
    nf --> commit
    commit --> ok
    begin -.-> err

    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    classDef ext fill:#fef3c7,stroke:#b45309,color:#0f172a
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class hmac,begin,dedup,dup,skip,kind,other,find,unknown,status,ignore,fail,amt,sold,realloc,enough,soldNew,complete,commit,ok api
    class start ext
    class e403,nf,err err
```

**Notes**

- A replayed webhook is a no-op thanks to `webhook_events` (edge case 5.6). Dedup and fulfilment share one transaction, so a failed fulfilment rolls back the dedup row and the retry is processed.
- A forged webhook never touches the database (edge case 5.7).
- A wrong amount or currency never completes an order (edge case 5.7a); unknown orders and other event types return 200 so the provider stops retrying (edge case 5.7b).
- A failure event never undoes a payment (edge case 5.7c).
- The buyer's money is never silently lost: if no keys are left, the order is flagged `NEEDS_FULFILLMENT` (edge case 5.5). In the MVP a person fixes it with SQL; the admin console is deferred.
- If the backend is cold-starting, the provider retries on `502`, so no payment is lost ([specs.md §4.1](../../specs.md)).

---

## 2. Order expiry sweeper (US-4.5, edge case 5.3)

```mermaid
flowchart TD
    tick([Every 60 seconds])
    find["SELECT orders WHERE status = PENDING<br/>AND expires_at &lt; now()<br/>LIMIT 100 FOR UPDATE SKIP LOCKED"]
    any{Any found?}
    idle([Nothing to do])
    each[For each order, one transaction]
    expire[Order → EXPIRED]
    release[Its RESERVED keys → AVAILABLE]
    count[Trigger adjusts products.available_count]
    done([Keys buyable again])

    tick --> find --> any
    any -- No --> idle
    any -- Yes --> each --> expire --> release --> count --> done

    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    class tick,find,any,idle,each,expire,release,count,done api
```

---

## 3. Order state lifecycle (MVP)

```mermaid
stateDiagram-v2
    [*] --> PENDING : Checkout Tx 1, keys RESERVED
    PENDING --> COMPLETED : Success webhook, keys still reserved
    PENDING --> NEEDS_FULFILLMENT : Success webhook, amount mismatch
    PENDING --> EXPIRED : Failure webhook / sweeper / provider error
    EXPIRED --> COMPLETED : Late success webhook, fresh keys found
    EXPIRED --> NEEDS_FULFILLMENT : Late success webhook, no fresh keys
    COMPLETED --> [*]
    NEEDS_FULFILLMENT --> [*]
```

> `REFUNDED` is deferred with the admin console and is not used in the MVP ([orders.md §4](../../orders.md)).

---

## 4. Return from the payment page (US-4.6)

```mermaid
flowchart TD
    start([Provider redirects to /orders/:id/confirmation])
    link[Link to /orders always visible]
    check[GET /api/orders/:id]
    status{Order status}
    success([Payment successful + 'View your keys'])
    cancelled{"?cancelled=1"}
    cancel([Payment cancelled. Your items are back in your cart.<br/>+ 'Back to cart'])
    pending[Processing your payment…]
    timeout{Polled for 60 s?}
    wait[Wait 2 s]
    stop([Stop polling, keep the message and the /orders link])
    expired([Payment was not completed.<br/>Your keys have been released.])
    nf([Payment received — we're preparing your keys.<br/>We'll email you within 24 hours.])

    start --> link --> check --> status
    status -- COMPLETED --> success
    status -- PENDING --> cancelled
    cancelled -- Yes --> cancel
    cancelled -- No --> pending --> timeout
    timeout -- No --> wait --> check
    timeout -- Yes --> stop
    status -- EXPIRED --> expired
    status -- NEEDS_FULFILLMENT --> nf

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    class start,link,check,status,success,cancelled,cancel,pending,timeout,wait,stop,expired,nf buyer
```
