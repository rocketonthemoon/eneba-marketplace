# Activity Diagrams — Cart & Checkout

**Why this matters:** Checkout is where money and keys change hands. The diagrams show how the three checkout guarantees from [specs.md §5](../../specs.md) are enforced: **no double charges, no duplicate keys, no lost money**.

**Sources:** [04-cart-checkout.md](../../userstories/04-cart-checkout.md) · [orders.md §1–3](../../orders.md) · [edge-cases.md §4–5](../../edge-cases.md) · [api-conventions.md](../../api-conventions.md)

---

## 1. Add to cart (US-4.1)

The cart lives in client state for the MVP (edge case 4.3).

```mermaid
flowchart TD
    start([Buyer clicks 'Add to Cart'])
    signed{Signed in?}
    prompt([Show 'Sign in to continue'<br/>return here after sign-in])
    inCart{Product already in cart?}
    inc[Increment quantity<br/>merge by product_id]
    add[Add new cart line, quantity 1]
    stock{Quantity above available_count<br/>or above 10?}
    cap[Cap at the lower limit<br/>show 'Only X left' or 'Max 10']
    badge[Update header cart counter]
    done([Cart updated])

    start --> signed
    signed -- No --> prompt
    signed -- Yes --> inCart
    inCart -- Yes --> inc --> stock
    inCart -- No --> add --> stock
    stock -- Yes --> cap --> badge
    stock -- No --> badge
    badge --> done

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    class start,signed,prompt,inCart,inc,add,stock,cap,badge,done buyer
```

---

## 2. Manage the cart (US-4.2)

```mermaid
flowchart TD
    start([Buyer opens /cart])
    fetch[GET /api/products?ids=… for all cart lines<br/>current price + available_count]
    gone{Product missing<br/>from the answer?}
    goneMsg[Mark line 'No longer available — remove to proceed']
    priceChg{Price changed<br/>since added?}
    newPrice[Show the current price — never the stale one]
    stockChk{Stock dropped<br/>below quantity?}
    warn[Warning badge: 'Only X available'<br/>or 'Out of stock — remove to proceed']
    show[Show lines: cover, title, platform,<br/>unit price, quantity, line total + EUR total]
    act{Buyer action}
    qty[Change quantity — 1 to 10]
    rm[Remove line]
    empty{Cart empty?}
    emptyMsg([Show 'Your cart is empty' + store link])
    go([Proceed to Checkout → /checkout])

    start --> fetch --> gone
    gone -- Yes --> goneMsg --> priceChg
    gone -- No --> priceChg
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
    class start,fetch,gone,goneMsg,priceChg,newPrice,stockChk,warn,show,act,qty,rm,empty,emptyMsg,go buyer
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
    idem[Use the Idempotency-Key in sessionStorage<br/>or create one if none]
    post["POST /api/orders/checkout<br/>items: productId, quantity, unitPriceCents"]
    resp{Response}
    newKey[Drop the stored Idempotency-Key]
    redirect([Redirect to provider's hosted checkout page])
    final{409 ORDER_ALREADY_FINALIZED:<br/>status EXPIRED?}
    openOrder([Open that order])
    dropKey[Drop the stored key —<br/>the next click makes a new one]
    oos[409 OUT_OF_STOCK:<br/>highlight items that need updating]
    price[409 PRICE_CHANGED:<br/>update summary with new prices]
    bad[400 WAIVER_REQUIRED / VALIDATION_FAILED]
    down[503 SERVICE_UNAVAILABLE: 'Payment service<br/>temporarily unavailable, please try again']
    net[Network error / timeout:<br/>keep the key, allow retry]
    fix([Buyer fixes cart / retries])

    start --> summary --> waiver
    waiver -- No --> blocked --> waiver
    waiver -- Yes --> payClick --> disable --> idem --> post --> resp
    resp -- "201 / 200: orderId + checkoutUrl" --> newKey --> redirect
    resp -- 409 ORDER_ALREADY_FINALIZED --> final
    final -- No --> openOrder
    final -- Yes --> dropKey
    resp -- 409 OUT_OF_STOCK --> oos --> dropKey
    resp -- 409 PRICE_CHANGED --> price --> dropKey
    resp -- 400 --> bad --> dropKey
    resp -- 503 --> down --> dropKey
    dropKey --> fix
    resp -- no answer --> net --> fix

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class start,summary,waiver,blocked,payClick,disable,idem,post,resp,newKey,redirect,final,openOrder,dropKey,net,fix buyer
    class oos,price,bad,down err
```

A new Idempotency-Key is made after any `4xx`, a `503`, any cart change, and every redirect to the payment page. Only a network error keeps the key, so the retry can't create a second order ([orders.md §3](../../orders.md)).

---

## 4. Checkout — backend `POST /api/orders/checkout` (US-4.3)

```mermaid
flowchart TD
    start([Request arrives with Idempotency-Key])
    waiver{Waiver accepted?<br/>validated server-side}
    e400([400 WAIVER_REQUIRED])
    idem{Order exists for<br/>user_id + idempotency_key?}
    replay[Replay rules — orders.md §3:<br/>different body → 422, finished order → 409,<br/>PENDING → same checkout URL]
    begin[Tx 1: BEGIN]
    prices[Fetch current prices from DB<br/>compute total_cents server-side]
    priceChg{Any line's unitPriceCents<br/>differs from the DB price?}
    e409p([ROLLBACK → 409 PRICE_CHANGED + new prices])
    lock[SELECT keys WHERE status = AVAILABLE<br/>ORDER BY product_id ASC, id ASC<br/>FOR UPDATE SKIP LOCKED]
    enough{Enough keys for<br/>every line? retry once}
    e409s([ROLLBACK → 409 OUT_OF_STOCK + failing items])
    reserve[Keys → RESERVED, order_item_id set<br/>reserved_until = now + 15 min]
    order[INSERT order PENDING: waiver_accepted_at,<br/>expires_at, request_hash + order_items]
    commit[COMMIT]
    pay[Create checkout session with payment provider<br/>10 s timeout, provider idempotency key = order id]
    payOk{Provider answered OK?}
    comp[Tx 2: order → EXPIRED<br/>its keys → AVAILABLE]
    e503([503 SERVICE_UNAVAILABLE])
    save[Tx 2: save provider_checkout_id + checkout_url]
    ok([201 orderId + checkoutUrl])

    start --> waiver
    waiver -- No --> e400
    waiver -- Yes --> idem
    idem -- Yes --> replay
    idem -- No --> begin --> prices --> priceChg
    priceChg -- Yes --> e409p
    priceChg -- No --> lock --> enough
    enough -- No --> e409s
    enough -- Yes --> reserve --> order --> commit --> pay --> payOk
    payOk -- Timeout or 5xx --> comp --> e503
    payOk -- Yes --> save --> ok

    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    classDef ext fill:#fef3c7,stroke:#b45309,color:#0f172a
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class start,waiver,idem,replay,begin,prices,priceChg,lock,enough,reserve,order,commit,payOk,comp,save,ok api
    class pay ext
    class e400,e409p,e409s,e503 err
```

**Notes**

- **No duplicate keys:** `FOR UPDATE SKIP LOCKED` — when two buyers race for the last key, one locks it and the other gets `409` (edge case 5.1).
- **No deadlocks:** keys are always locked in `product_id ASC, id ASC` order.
- **No double charges:** `UNIQUE (user_id, idempotency_key)` plus the stored request hash (edge cases 5.2, 5.8a).
- **No long locks:** the provider call happens **after** `COMMIT`, so locks and the pooled connection are held only for the short Tx 1 ([orders.md §1](../../orders.md)).
- **Crash between Tx 1 and Tx 2:** the order stays `PENDING` without a checkout URL; the sweeper expires it after 15 minutes, or a retry with the same key resumes it (edge case 5.11).
