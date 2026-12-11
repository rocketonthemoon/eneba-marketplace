# Activity Diagrams — Cart & Checkout

**Why this matters:** Checkout is where money and keys change hands. The diagrams show how the three checkout guarantees from [specs.md §5](../../specification/specs.md) are enforced: **no double charges, no duplicate keys, no lost money**.

**Sources:** [04-cart-checkout.md](../../specification/userstories/04-cart-checkout.md) · [edge-cases.md §4–5](../../specification/edge-cases.md) · [scope.md — Checkout flow](../../specification/scope.md) · [specs.md §5](../../specification/specs.md)

---

## 1. Add to cart (US-4.1)

The cart lives in client state for the MVP (edge case 4.3).

```mermaid
flowchart TD
    start([Buyer clicks 'Add to Cart'])
    inCart{Product already in cart?}
    inc[Increment quantity<br/>merge by product_id]
    add[Add new cart line, quantity 1]
    stock{Requested quantity<br/>above available_count?}
    cap[Cap quantity at available_count<br/>show 'Only X left']
    badge[Update header cart counter]
    done([Cart updated])

    start --> inCart
    inCart -- Yes --> inc --> stock
    inCart -- No --> add --> stock
    stock -- Yes --> cap --> badge
    stock -- No --> badge
    badge --> done

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    class start,inCart,inc,add,stock,cap,badge,done buyer
```

---

## 2. Manage the cart (US-4.2)

```mermaid
flowchart TD
    start([Buyer opens /cart])
    fetch[Re-fetch current price and available_count<br/>for each cart line from the API — endpoint not specified]
    priceChg{Price changed<br/>since added?}
    newPrice[Show the current price — never the stale one]
    stockChk{Stock dropped<br/>below quantity?}
    warn[Warning badge: 'Only X available'<br/>or 'Out of stock — remove to proceed']
    show[Show lines: cover, title, platform,<br/>unit price, quantity, line total + EUR total]
    act{Buyer action}
    qty[Change quantity — minimum 1]
    rm[Remove line]
    empty{Cart empty?}
    emptyMsg([Show 'Your cart is empty' + store link])
    go([Proceed to Checkout → /checkout])

    start --> fetch --> priceChg
    priceChg -- Yes --> newPrice --> stockChk
    priceChg -- No --> stockChk
    stockChk -- Yes --> warn --> show
    stockChk -- No --> show
    show --> act
    act -- Change quantity --> qty --> show
    act -- Remove --> rm --> empty
    empty -- Yes --> emptyMsg
    empty -- No --> show
    act -- Proceed --> go

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    class start,fetch,priceChg,newPrice,stockChk,warn,show,act,qty,rm,empty,emptyMsg,go buyer
```

---

## 3. Checkout — frontend (US-4.3)

```mermaid
flowchart TD
    start([Buyer opens /checkout])
    summary[Show order summary: items, quantities, prices, total]
    waiver{EU 14-day withdrawal<br/>waiver checked?}
    blocked[Pay Now stays disabled]
    payClick[Buyer clicks 'Pay Now']
    disable[Disable Pay Now button<br/>prevents double submit]
    idem[Reuse or create Idempotency-Key UUID<br/>stored in sessionStorage]
    post[POST /api/orders/checkout<br/>product_id + quantity pairs — payload open, README gap 2]
    resp{Response}
    redirect([Redirect to provider's hosted checkout page])
    oos[409 OUT_OF_STOCK:<br/>highlight items that need updating]
    price[409 PRICE_CHANGED:<br/>update summary with new prices]
    bad[400: waiver missing]
    down[503: 'Payment service temporarily<br/>unavailable, please try again']
    fix([Buyer fixes cart / retries])

    start --> summary --> waiver
    waiver -- No --> blocked --> waiver
    waiver -- Yes --> payClick --> disable --> idem --> post --> resp
    resp -- 201 orderId + checkoutUrl --> redirect
    resp -- Existing order, same checkoutUrl --> redirect
    resp -- 409 --> oos --> fix
    resp -- 409 --> price --> fix
    resp -- 400 --> bad --> fix
    resp -- 503 --> down --> fix

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class start,summary,waiver,blocked,payClick,disable,idem,post,resp,redirect,fix buyer
    class oos,price,bad,down err
```

---

## 4. Checkout — backend `POST /api/orders/checkout` (US-4.3)

```mermaid
flowchart TD
    start([Request arrives with Idempotency-Key])
    waiver{Waiver accepted?<br/>validated server-side}
    e400([400 — reject])
    begin[BEGIN transaction]
    idem{Order exists for<br/>user_id + idempotency_key?}
    existing([Return the existing order + checkout URL<br/>no new reservation])
    prices[Fetch current prices from DB<br/>compute total_cents server-side]
    priceChg{Price differs from<br/>what the buyer saw?}
    e409p([ROLLBACK → 409 PRICE_CHANGED + new prices])
    lock[SELECT keys WHERE status = AVAILABLE<br/>ORDER BY product_id ASC, id ASC<br/>FOR UPDATE SKIP LOCKED]
    enough{Enough keys for<br/>every line?}
    e409s([ROLLBACK → 409 OUT_OF_STOCK + failing items])
    reserve[Mark keys RESERVED<br/>reserved_until = now + 15 min]
    order[INSERT order PENDING with waiver_accepted_at<br/>+ order_items]
    pay[Create checkout session with payment provider<br/>10 s timeout]
    payOk{Provider answered OK?}
    e503([ROLLBACK → 503 SERVICE_UNAVAILABLE<br/>keys stay AVAILABLE])
    commit[COMMIT]
    ok([201 orderId + checkoutUrl])

    start --> waiver
    waiver -- No --> e400
    waiver -- Yes --> begin --> idem
    idem -- Yes --> existing
    idem -- No --> prices --> priceChg
    priceChg -- Yes --> e409p
    priceChg -- No --> lock --> enough
    enough -- No --> e409s
    enough -- Yes --> reserve --> order --> pay --> payOk
    payOk -- Timeout or 5xx --> e503
    payOk -- Yes --> commit --> ok

    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    classDef ext fill:#fef3c7,stroke:#b45309,color:#0f172a
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class start,waiver,begin,idem,existing,prices,priceChg,lock,enough,reserve,order,payOk,commit,ok api
    class pay ext
    class e400,e409p,e409s,e503 err
```

**Notes**

- **No duplicate keys:** `FOR UPDATE SKIP LOCKED` — when two buyers race for the last key, one locks it and the other sees no rows and gets `409` (edge case 5.1).
- **No deadlocks:** keys are always locked in `product_id ASC, id ASC` order.
- **No double charges:** `UNIQUE (user_id, idempotency_key)` (edge case 5.2).
- **Crash safety:** if the server dies before `COMMIT`, Postgres rolls back and the keys are still `AVAILABLE` (edge case 5.11).
- The provider call sits **inside** the transaction so that a provider timeout releases the keys right away (edge case 5.12, US-4.3).
