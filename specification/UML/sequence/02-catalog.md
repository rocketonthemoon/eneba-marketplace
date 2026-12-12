# Sequence Diagrams — Catalog & Search

**Why this matters:** Shows exactly which calls the store page makes and how the backend decides between full-text and trigram search.

**Sources:** [02-catalog.md](../../userstories/02-catalog.md) · [search.md](../../search.md) · [edge-cases.md §2](../../edge-cases.md)

---

## 1. Search with filters and pagination (US-2.2 – US-2.5)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant SPA as React SPA
    participant API as Go API
    participant DB as PostgreSQL

    Buyer->>SPA: Enter "witcher", pick Steam, In stock only
    SPA->>SPA: Update URL ?q=witcher&platform=Steam&in_stock=true, reset cursor
    SPA->>API: GET /api/products?q=witcher&platform=Steam&in_stock=true&per_page=24
    opt No response after 5 s (cold start)
        SPA-->>Buyer: "Retrying…" banner
    end
    API->>API: Truncate q to 200 chars, validate filter enums (ignore unknown)
    API->>DB: Full-text query on search_vector ('simple' dictionary) + filters (parameterized), LIMIT per_page + 1
    DB-->>API: Ranked rows
    opt First page and fewer than 3 full-text results
        API->>DB: Trigram fallback: same filters, q <% title, ORDER BY word_similarity (hasMore = false), used only if it finds more rows
        DB-->>API: Fuzzy matches
    end
    API-->>SPA: 200 { products[], nextCursor, hasMore }
    alt products is empty
        SPA-->>Buyer: "No products found" + suggestions
    else Results
        SPA-->>Buyer: Product grid (Out of stock badge where available_count = 0)
    end

    Buyer->>SPA: Click "Load more"
    SPA->>API: GET /api/products?...&cursor=nextCursor
    API->>DB: Keyset query WHERE (sort_value, id) past cursor LIMIT per_page + 1
    DB-->>API: Next rows
    API-->>SPA: 200 { products[], nextCursor, hasMore }
    SPA-->>Buyer: Append to grid
```

---

## 2. Header autocomplete (US-2.2)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant SPA as React SPA
    participant API as Go API
    participant DB as PostgreSQL

    Buyer->>SPA: Type "witch"
    SPA->>SPA: Debounce 250 ms
    SPA->>API: GET /api/products/autocomplete?q=witch
    API->>DB: WHERE $1 <% title AND is_active ORDER BY word_similarity DESC LIMIT 5 (q under 2 chars → empty, no query)
    DB-->>API: Up to 5 rows
    API-->>SPA: 200 { suggestions[] }
    SPA-->>Buyer: Dropdown (cover, title, price)
    alt Click a suggestion
        SPA-->>Buyer: Navigate to /product/:slug
    else Press Enter
        SPA-->>Buyer: Navigate to /store?q=witch
    end
```

---

## 3. Product detail (US-2.6)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant SPA as React SPA
    participant API as Go API
    participant DB as PostgreSQL

    Buyer->>SPA: Open /product/the-witcher-3-wild-hunt
    SPA->>API: GET /api/products/the-witcher-3-wild-hunt
    API->>DB: SELECT product WHERE slug = $1 AND is_active = true
    alt Not found or deactivated
        API-->>SPA: 404 { error: { code: PRODUCT_NOT_FOUND } }
        SPA-->>Buyer: "This product is no longer available" + back to store
    else Found
        DB-->>API: Product row incl. available_count, activation_steps
        API-->>SPA: 200 product
        SPA-->>Buyer: Detail page (Add to Cart disabled if available_count = 0)
    end
```
