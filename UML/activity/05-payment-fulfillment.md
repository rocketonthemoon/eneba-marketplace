# Activity Diagrams — Payment, Fulfillment & Reservation Expiry

**Why this matters:** Once the buyer leaves for the payment page, the order is finished by events we don't control — webhooks that can arrive late, twice, or forged, and buyers who simply walk away. These diagrams show how each case ends safely.

**Sources:** [04-cart-checkout.md](../../specification/userstories/04-cart-checkout.md) (US-4.4 – US-4.6) · [edge-cases.md §5](../../specification/edge-cases.md) · [event-sourcing.md §4](../../specification/event-sourcing.md) · [database-schema.md — Key Lifecycle](../../specification/ER/database-schema.md)

---

## 1. Payment webhook `POST /api/webhooks/payment` (US-4.4, US-4.5)

```mermaid
flowchart TD
    start([Provider sends webhook])
    hmac{HMAC signature valid?<br/>checked before any DB write}
    e403([Log attempt → 403])
    begin[BEGIN transaction]
    dedup[INSERT INTO webhook_events event_id<br/>ON CONFLICT DO NOTHING]
    dup{Row inserted?}
    skip([Duplicate → 200, nothing processed])
    kind{Event type}
    fail[Order PENDING → EXPIRED]
    release[Release the order's RESERVED keys → AVAILABLE]
    still{Order's keys still<br/>RESERVED for this order?}
    sold[Promote keys RESERVED → SOLD<br/>link to order, stamp sold_at]
    realloc[Late payment: lock replacement AVAILABLE keys<br/>FOR UPDATE SKIP LOCKED]
    enough{Enough replacement keys?}
    soldNew[Mark replacement keys SOLD]
    nf[Order → NEEDS_FULFILLMENT<br/>admin resolves manually]
    complete[Order → COMPLETED]
    commit[COMMIT]
    ok([200 OK])

    start --> hmac
    hmac -- No --> e403
    hmac -- Yes --> begin --> dedup --> dup
    dup -- No --> skip
    dup -- Yes --> kind
    kind -- Payment failed / cancelled --> fail --> release --> commit
    kind -- Payment succeeded --> still
    still -- Yes --> sold --> complete --> commit
    still -- No, reservation expired --> realloc --> enough
    enough -- Yes --> soldNew --> complete
    enough -- No --> nf --> commit
    commit --> ok

    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    classDef ext fill:#fef3c7,stroke:#b45309,color:#0f172a
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class hmac,begin,dedup,dup,skip,kind,fail,release,still,sold,realloc,enough,soldNew,complete,commit,ok api
    class start ext
    class e403,nf err
```

**Notes**

- A replayed webhook is a no-op thanks to `webhook_events` (edge case 5.6).
- A forged webhook never touches the database (edge case 5.7).
- The buyer's money is never silently lost: if no keys are left, the order is flagged `NEEDS_FULFILLMENT` (edge case 5.5). Resolving it is an admin flow and **out of MVP scope**.
- If the backend is cold-starting, the provider retries on `502`, so no payment is lost ([specs.md §4.1](../../specification/specs.md)).

---

## 2. Reservation expiry sweeper (US-4.5, edge case 5.3)

```mermaid
flowchart TD
    tick([Every 60 seconds])
    find[Find keys WHERE status = RESERVED<br/>AND reserved_until &lt; NOW]
    any{Any found?}
    idle([Nothing to do])
    release[Set keys → AVAILABLE<br/>clear reserved_order_id, reserved_until]
    count[Trigger refreshes products.available_count]
    done([Keys buyable again])

    tick --> find --> any
    any -- No --> idle
    any -- Yes --> release --> count --> done

    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    class tick,find,any,idle,release,count,done api
```

---

## 3. Order state lifecycle (MVP)

```mermaid
stateDiagram-v2
    [*] --> PENDING : Checkout committed, keys RESERVED
    PENDING --> COMPLETED : Success webhook, keys SOLD
    PENDING --> EXPIRED : Failure / cancel webhook
    PENDING --> NEEDS_FULFILLMENT : Late success webhook, no replacement keys
    COMPLETED --> [*]
```

> The specs don't say how an **abandoned** order (no webhook at all) moves to `EXPIRED` — the sweeper only releases keys. See [README gap 3](../README.md#spec-gaps--conflicts-found-while-drawing).
>
> `REFUNDED` exists in the schema but is only reached through admin/dispute flows, which are out of MVP scope.

---

## 4. Return from the payment page (US-4.6)

```mermaid
flowchart TD
    start([Provider redirects to /orders/:id/confirmation])
    check[Frontend checks order status]
    status{Order status}
    success([Success page + 'View Your Keys' button])
    pending[Show 'Processing your payment…']
    wait[Auto-refresh after a short wait]
    expired([Show 'Payment was not completed.<br/>Your keys have been released.'])
    link[Link to /orders always visible]

    start --> link --> check --> status
    status -- COMPLETED --> success
    status -- PENDING, webhook not yet arrived --> pending --> wait --> check
    status -- EXPIRED --> expired

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    class start,check,status,success,pending,wait,expired,link buyer
```
