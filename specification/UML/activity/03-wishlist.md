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
    post[POST /api/wishlist product_id]
    insert[INSERT INTO wishlists ... ON CONFLICT DO NOTHING]
    ok200[Return 200 — even if it was already there]
    unfillUI[Unfill heart immediately<br/>optimistic UI]
    del[DELETE /api/wishlist/:product_id]
    remove[DELETE row for user_id + product_id<br/>204 — even if it was not there]
    done([Wishlist updated])

    start --> signed
    signed -- No --> prompt
    signed -- Yes --> filled
    filled -- No --> fillUI --> post --> insert --> ok200 --> done
    filled -- Yes --> unfillUI --> del --> remove --> done

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    class start,signed,prompt,filled,fillUI,post,unfillUI,del,done buyer
    class insert,ok200,remove api
```

**Notes**

- `ON CONFLICT DO NOTHING` makes a double-click harmless (edge case 3.1).
- The spec lists saving the product ID in `localStorage` and syncing after sign-in as **optional**, so it is not drawn here.

---

## 2. View my wishlist (US-3.3)

```mermaid
flowchart TD
    start([Buyer opens /wishlist])
    apiCall[GET /api/wishlist]
    query[Join wishlists with products<br/>WHERE is_active = true]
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
