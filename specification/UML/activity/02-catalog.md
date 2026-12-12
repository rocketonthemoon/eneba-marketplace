# Activity Diagrams — Catalog & Search

**Why this matters:** Search is how most buyers find a product. These diagrams show how a search request is cleaned up, which query runs, and what the buyer sees when nothing matches.

**Sources:** [02-catalog.md](../../userstories/02-catalog.md) · [search.md](../../search.md) · [edge-cases.md §2](../../edge-cases.md)

---

## 1. Browse, search, filter, sort (US-2.1 – US-2.4)

```mermaid
flowchart TD
    start([Buyer opens /store or changes q / filters / sort])
    url[Frontend writes state to URL query string<br/>e.g. ?q=witcher&platform=Steam&in_stock=true]
    reset[Reset pagination: drop cursor]
    skel[Show skeleton loaders]
    apiCall[GET /api/products?...&per_page=24]
    slow{No response after 5 s?<br/>cold start}
    banner[Show 'Retrying…' banner]
    trunc[Backend truncates q to 200 chars]
    bad{Malformed price, per_page, ids<br/>or a cursor from another search?}
    reject([400 VALIDATION_FAILED])
    enums[Validate filter values type / platform<br/>against allowed enums — ignore unknown values]
    hasQ{q present?}
    fts[Full-text search on search_vector, 'simple' dictionary<br/>title A, publisher+developer B, description C]
    few{First page and fewer than 3<br/>full-text hits?}
    trgm[Trigram fallback: q &lt;% title<br/>ORDER BY word_similarity, ignores sort<br/>catches typos like 'witchre', hasMore = false<br/>used only if it finds more rows than full text]
    filters[Apply WHERE filters: is_active, type, platform,<br/>region, min/max price in cents,<br/>available_count &gt; 0 only when in_stock=true]
    sort[Order by sort param, default relevance when q present<br/>typo fallback: word_similarity instead]
    page[LIMIT per_page + 1 to compute hasMore<br/>build nextCursor]
    any{Any products?}
    empty[Show 'No products found'<br/>+ clear filters / try other keywords / browse categories]
    grid[Render cards: cover, title, platform,<br/>EUR price, stock status]
    oos{available_count = 0?}
    badge[Show 'Out of stock' badge<br/>disable Add to Cart]
    done([Buyer sees results])

    start --> url --> reset --> skel --> apiCall --> slow
    slow -- Yes --> banner --> trunc
    slow -- No --> trunc
    trunc --> bad
    bad -- Yes --> reject
    bad -- No --> enums --> hasQ
    hasQ -- Yes --> fts --> few
    few -- Yes --> trgm --> filters
    few -- No --> filters
    hasQ -- No --> filters
    filters --> sort --> page --> any
    any -- No --> empty --> done
    any -- Yes --> grid --> oos
    oos -- Yes --> badge --> done
    oos -- No --> done

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    class start,url,reset,skel,apiCall,slow,banner,any,empty,grid,oos,badge,done buyer
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class trunc,bad,enums,hasQ,fts,few,trgm,filters,sort,page api
    class reject err
```

**Notes**

- All user input goes into `pgx` parameterized queries (`$1`, `$2`) — never string-concatenated into SQL (edge case 2.2).
- Stock comes from the denormalized `products.available_count` column, kept in sync by a trigger — no `JOIN` on `digital_keys`.

---

## 2. Load more — keyset pagination (US-2.5)

```mermaid
flowchart TD
    start([Buyer clicks 'Load more'<br/>previous response had hasMore = true])
    apiCall[GET /api/products with same params<br/>+ cursor=nextCursor]
    decode[Backend decodes cursor<br/>last row's sort value + id]
    match{Cursor's sort and filter hash<br/>match this request?}
    reject([400 VALIDATION_FAILED])
    where[WHERE sort_value, id is past the cursor<br/>ORDER BY sort_value, id LIMIT per_page + 1]
    append[Append results below current grid]
    done([Updated grid + new nextCursor])

    start --> apiCall --> decode --> match
    match -- No --> reject
    match -- Yes --> where --> append --> done

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    class start,apiCall,append,done buyer
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class decode,match,where api
    class reject err
```

---

## 3. Header autocomplete (US-2.2)

```mermaid
flowchart TD
    start([Buyer types in header search])
    debounce[Wait 250 ms after last keystroke]
    emptyQ{Query empty?}
    nodrop([No dropdown])
    apiCall[GET /api/products/autocomplete?q=...]
    trgm[Backend: q under 2 chars → empty list<br/>else q &lt;% title, is_active = true<br/>ORDER BY word_similarity, LIMIT 5]
    show[Dropdown: cover, title, price]
    choice{Buyer action}
    detail([Navigate to /product/:slug])
    full([Navigate to /store?q=query<br/>full results — see diagram 1])

    start --> debounce --> emptyQ
    emptyQ -- Yes --> nodrop
    emptyQ -- No --> apiCall --> trgm --> show --> choice
    choice -- Clicks suggestion --> detail
    choice -- Presses Enter --> full

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    class start,debounce,emptyQ,nodrop,apiCall,show,choice,detail,full buyer
    class trgm api
```

---

## 4. View product details (US-2.6)

```mermaid
flowchart TD
    start([Buyer opens /product/:slug])
    apiCall[GET /api/products/:slug]
    found{Product exists<br/>and is_active = true?}
    nf[API returns 404 PRODUCT_NOT_FOUND]
    nfPage([Show 'This product is no longer available'<br/>+ link back to store])
    render[Show cover, title, description, platform, region,<br/>publisher, developer, release date, price,<br/>original price + discount %, live available_count,<br/>activation steps]
    stock{available_count &gt; 0?}
    cartOn[Enable 'Add to Cart']
    cartOff[Disable 'Add to Cart', show 'Out of stock']
    heart[Show wishlist heart<br/>filled if already wishlisted]
    done([Detail page ready])

    start --> apiCall --> found
    found -- No --> nf --> nfPage
    found -- Yes --> render --> stock
    stock -- Yes --> cartOn --> heart
    stock -- No --> cartOff --> heart
    heart --> done

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class start,apiCall,render,stock,cartOn,cartOff,heart,done buyer
    class found api
    class nf,nfPage err
```
