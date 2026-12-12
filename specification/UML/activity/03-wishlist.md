# Activity Diagrams — Wishlist

**Why this matters:** The wishlist lives in Postgres, so it survives across devices. The diagrams show how double-clicks and deactivated products are handled without errors.

**Sources:** [03-wishlist.md](../../userstories/03-wishlist.md) · [edge-cases.md §3](../../edge-cases.md)

---

## 1. Toggle the wishlist heart (US-3.1, US-3.2)

```mermaid
flowchart TD
    start([Buyer clicks heart on a product card or detail page])
    signed{Signed in?}
    prompt([Show 'Sign in to save your wishlist' prompt<br/>no API call])
    filled{Heart already filled?}
    fillUI[Fill heart immediately<br/>optimistic UI]
    post[POST /api/wishlist productId]
    active{Product exists and is active?}
    nf[404 PRODUCT_NOT_FOUND<br/>SPA unfills the heart]
    full{Already saved? If not, 100 items saved?}
    full400[400 VALIDATION_FAILED, details.limit 100<br/>SPA unfills the heart]
    insert[INSERT INTO wishlists ... ON CONFLICT DO NOTHING<br/>under a per-user lock]
    ok200[Return 200 — even if it was already there]
    unfillUI[Unfill heart immediately<br/>optimistic UI]
    del[DELETE /api/wishlist/:product_id]
    remove[DELETE row for user_id + product_id<br/>204 — even if it was not there]
    done([Wishlist updated])

    start --> signed
    signed -- No --> prompt
    signed -- Yes --> filled
    filled -- No --> fillUI --> post --> active
    active -- No --> nf --> done
    active -- Yes --> full
    full -- "already saved" --> ok200
    full -- "100 saved" --> full400 --> done
    full -- "room left" --> insert --> ok200 --> done
    filled -- Yes --> unfillUI --> del --> remove --> done

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    class start,signed,prompt,filled,fillUI,post,unfillUI,del,done buyer
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class active,full,insert,ok200,remove api
    class nf,full400 err
```

**Notes**

- `ON CONFLICT DO NOTHING` makes a double-click harmless (edge case 3.1).
- The count and the insert run under a per-user Postgres advisory lock, so two adds racing at 99 items can't both pass the 100-item limit.
- The spec lists saving the product ID in `localStorage` and syncing after sign-in as **optional**, so it is not drawn here.

---

## 2. View my wishlist (US-3.3)

```mermaid
flowchart TD
    start([Buyer opens /wishlist])
    apiCall[GET /api/wishlist]
    query[Read the user's wishlist rows, newest first<br/>then their active products through the catalog]
    excl[Deactivated products are silently excluded]
    any{Any items?}
    empty([Show 'Your wishlist is empty' + link to store])
    cards[Render cards: current price, stock status,<br/>Add to Cart button]
    oos{available_count = 0?}
    badge[Show 'Out of stock' — keep the card visible]
    done([Wishlist shown])

    start --> apiCall --> query --> excl --> any
    any -- No --> empty
    any -- Yes --> cards --> oos
    oos -- Yes --> badge --> done
    oos -- No --> done

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    class start,apiCall,any,empty,cards,oos,badge,done buyer
    class query,excl api
```
