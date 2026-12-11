# Activity Diagrams — Orders & Key Reveal

**Why this matters:** The decrypted key is the product the buyer paid for. These diagrams show the checks that stop anyone else from seeing it, and that stop reveals on unpaid orders.

**Sources:** [05-key-reveal.md](../../specification/userstories/05-key-reveal.md) · [edge-cases.md §6](../../specification/edge-cases.md)

---

## 1. View my orders (US-5.1)

```mermaid
flowchart TD
    start([Buyer opens /orders])
    apiCall[GET /api/orders]
    query[SELECT orders WHERE user_id = authenticated user<br/>ORDER BY created_at DESC]
    list[Show order number, date, total, status, item count]
    badge[Status badge: Completed green, Pending yellow,<br/>Expired grey, Needs Fulfillment orange]
    expand{Buyer expands an order?}
    items([Show items: title, platform, unit price<br/>+ 'Reveal Key' on completed items])
    done([Orders list shown])

    start --> apiCall --> query --> list --> badge --> expand
    expand -- Yes --> items
    expand -- No --> done

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    class start,apiCall,list,badge,expand,items,done buyer
    class query api
```

---

## 2. Reveal a key (US-5.2, US-5.3)

```mermaid
flowchart TD
    start([Buyer clicks 'Reveal Key' on an order item])
    apiCall[POST /api/orders/:id/keys/reveal<br/>with order item ID]
    load[Load order]
    owner{Order exists and<br/>order.user_id = authenticated user?}
    e404([404 — never 403, so the order's<br/>existence is not confirmed])
    status{order.status = COMPLETED?}
    e400([400 ORDER_NOT_COMPLETED])
    decrypt[Decrypt encrypted_code<br/>AES-256-GCM with KEY_ENCRYPTION_SECRET]
    first{revealed_at is null?}
    stamp[Stamp digital_keys.revealed_at]
    ret[Return key + activation steps]
    show[Show key in monospace, grouped<br/>e.g. XXXXX-XXXXX-XXXXX]
    copy{Buyer clicks 'Copy'?}
    clip[Copy raw value to clipboard<br/>button shows 'Copied!' for 2 s]
    done([Buyer activates the key on the platform])

    start --> apiCall --> load --> owner
    owner -- No --> e404
    owner -- Yes --> status
    status -- No: PENDING / EXPIRED / other --> e400
    status -- Yes --> first
    first -- Yes, first reveal --> decrypt --> stamp --> ret
    first -- No, re-reveal --> same[Return the same value<br/>no re-computation, US-5.2 / edge 6.2] --> show
    ret --> show --> copy
    copy -- Yes --> clip --> done
    copy -- No --> done

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class start,apiCall,show,copy,clip,done buyer
    class load,owner,status,decrypt,first,stamp,ret,same api
    class e404,e400 err
```

**Notes**

- `KEY_ENCRYPTION_SECRET` is checked when the server starts — if it is missing, the server refuses to boot, so a reveal can never reach decryption without it (edge case 6.3).
- Plaintext keys are never stored.
