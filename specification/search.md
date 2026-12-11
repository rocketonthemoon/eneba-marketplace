# Search & Filtering

How product search works in the Eneba Marketplace, from the user's keystrokes to the Postgres query.

> **Why this matters:** Search is how most buyers find what they want. A slow or irrelevant search drives users to leave. We need it to feel instant, tolerate typos, and work correctly with filters — all without adding infrastructure beyond Postgres.

---

## What users can do today (frontend only)

The current `StoreCatalogPage` and `Header` search work entirely client-side:

- Text search: `products.filter(p => p.title.toLowerCase().includes(query))`
- Filters: product type, platform, price range, region
- Sort: price, date, popularity, alphabetical
- Autocomplete dropdown: top 4 matches in the header search box

**Problem:** This only works because the full product list is loaded into React state. Once the catalog has hundreds or thousands of products, this approach breaks — slow page loads, no relevance ranking, and no typo tolerance.

---

## Recommended approach: Postgres full-text search + trigram

We use two Postgres features together. No external search engine needed at MVP scale.

### 1. Full-text search (`tsvector` / `tsquery`)

**What it does:** Breaks text into normalized tokens (stems), so searching "racing" also matches "race" and "races." Supports ranking by relevance.

**Example:**

```sql
-- Add a generated column to products
ALTER TABLE products ADD COLUMN search_vector tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(publisher, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(developer, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'C')
  ) STORED;

-- Index it
CREATE INDEX idx_products_search ON products USING GIN (search_vector);

-- Query it
SELECT id, title, ts_rank(search_vector, query) AS rank
FROM products, plainto_tsquery('english', 'grand theft') AS query
WHERE search_vector @@ query AND is_active = true
ORDER BY rank DESC;
```

**Why weighted columns?** A match in the title (weight A) should rank higher than a match in the description (weight C). This keeps results intuitive.

### 2. Trigram similarity (`pg_trgm`) for typo tolerance

**What it does:** Breaks words into 3-character chunks and compares overlap. "Witcher" and "Wicther" share most trigrams, so they still match.

**Example:**

```sql
-- Enable the extension (once, in migration)
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Add a trigram index on title
CREATE INDEX idx_products_title_trgm ON products USING GIN (title gin_trgm_ops);

-- Fuzzy search
SELECT id, title, similarity(title, 'witchre') AS sim
FROM products
WHERE title % 'witchre' AND is_active = true
ORDER BY sim DESC;
```

**When to use which:**

| Situation | Use | Why |
|:----------|:----|:----|
| Normal search ("grand theft auto") | Full-text (`tsquery`) | Handles stemming, multi-word queries, ranking |
| Short or misspelled query ("witchre", "gta") | Trigram (`pg_trgm`) | Catches typos and partial matches |
| Both combined | Full-text first, trigram fallback | Best results without over-matching |

---

## Combined search query

The API tries full-text search first. If it returns fewer than 3 results, it falls back to trigram matching to catch typos and abbreviations.

```sql
-- Step 1: Full-text search (fast, precise)
WITH fts AS (
  SELECT id, title, slug, price_cents, cover_key, product_type, platform,
         ts_rank(search_vector, plainto_tsquery('english', $1)) AS rank
  FROM products
  WHERE search_vector @@ plainto_tsquery('english', $1)
    AND is_active = true
  ORDER BY rank DESC
  LIMIT 20
),
-- Step 2: Trigram fallback (catches typos)
trgm AS (
  SELECT id, title, slug, price_cents, cover_key, product_type, platform,
         similarity(title, $1) AS rank
  FROM products
  WHERE title % $1
    AND is_active = true
    AND id NOT IN (SELECT id FROM fts)
  ORDER BY rank DESC
  LIMIT 10
)
SELECT * FROM fts
UNION ALL
SELECT * FROM trgm
-- Only include trigram results if full-text returned < 3
WHERE (SELECT count(*) FROM fts) < 3;
```

---

## API design

### `GET /api/products`

All parameters are optional. Combine freely.

| Parameter | Type | Example | What it does |
|:----------|:-----|:--------|:-------------|
| `q` | string | `?q=witcher` | Text search (full-text + trigram fallback) |
| `type` | enum (comma-separated) | `?type=game,dlc` | Filter by product type |
| `platform` | enum (comma-separated) | `?platform=Steam,PlayStation` | Filter by platform |
| `min_price` | int (cents) | `?min_price=500` | Minimum price (€5.00) |
| `max_price` | int (cents) | `?max_price=5000` | Maximum price (€50.00) |
| `in_stock` | bool | `?in_stock=true` | Only products with available keys |
| `sort` | enum | `?sort=price_asc` | Sort order (see below) |
| `cursor` | string | `?cursor=eyJpZCI6Ii4uLiJ9` | Opaque cursor for the next page (see pagination below) |
| `per_page` | int | `?per_page=24` | Items per page (default 24, max 100) |

**Sort options:** `relevance` (default when `q` present), `price_asc`, `price_desc`, `newest`, `oldest`, `popular`, `alpha_asc`, `alpha_desc`

**Response:**

```json
{
  "products": [
    {
      "id": "...",
      "slug": "the-witcher-3-wild-hunt",
      "title": "The Witcher 3: Wild Hunt",
      "product_type": "game",
      "platform": "Steam",
      "region": "GLOBAL",
      "cover_url": "https://cdn.example.com/covers/witcher3.webp",
      "price_cents": 1999,
      "original_price_cents": 3999,
      "available_count": 12
    }
  ],
  "next_cursor": "eyJpZCI6ImFiYzEyMyIsInByaWNlIjoxOTk5fQ==",
  "has_more": true
}
```

### `GET /api/products/autocomplete?q=witch`

Lightweight endpoint for the header search dropdown. Returns up to 5 results with minimal fields.

```json
{
  "suggestions": [
    { "slug": "the-witcher-3-wild-hunt", "title": "The Witcher 3: Wild Hunt", "cover_url": "...", "price_cents": 1999 },
    { "slug": "the-witcher-2", "title": "The Witcher 2: Assassins of Kings", "cover_url": "...", "price_cents": 499 }
  ]
}
```

**Implementation notes:**
- Uses trigram similarity on `title` only (faster than full-text for short partial queries).
- Debounce on the frontend: 250ms after the user stops typing.
- No filters applied — just title matching for speed.

---

## Denormalized stock count

Instead of `LEFT JOIN digital_keys` and `COUNT(*)` on every search query (expensive at scale), we store `available_count` directly on the `products` table and keep it in sync.

**How it stays accurate:**

```sql
-- In 002_search.sql
ALTER TABLE products ADD COLUMN available_count int NOT NULL DEFAULT 0;

-- Trigger: update count whenever a digital_key's status changes
CREATE OR REPLACE FUNCTION update_product_available_count() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status THEN
    UPDATE products SET available_count = (
      SELECT count(*) FROM digital_keys
      WHERE product_id = COALESCE(NEW.product_id, OLD.product_id)
        AND status = 'AVAILABLE'
    )
    WHERE id = COALESCE(NEW.product_id, OLD.product_id);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_digital_keys_stock
  AFTER INSERT OR UPDATE OF status OR DELETE ON digital_keys
  FOR EACH ROW EXECUTE FUNCTION update_product_available_count();
```

**Why a trigger and not application code?** The count must be correct even when keys are reserved, sold, expired, or revoked — that's 5+ code paths. A trigger catches all of them in one place, and it runs inside the same transaction, so the count is always consistent.

---

## Filtering (server-side)

Filters are applied as `WHERE` clauses alongside search. All filter values are validated against allowed enums before hitting the query. Stock count comes from the denormalized `available_count` column — no joins needed.

```sql
SELECT p.id, p.title, p.slug, p.price_cents, p.cover_key,
       p.product_type, p.platform, p.available_count
FROM products p
WHERE p.is_active = true
  AND ($1::text IS NULL OR p.search_vector @@ plainto_tsquery('english', $1))
  AND ($2::text[] IS NULL OR p.product_type = ANY($2))
  AND ($3::text[] IS NULL OR p.platform = ANY($3))
  AND ($4::int IS NULL OR p.price_cents >= $4)
  AND ($5::int IS NULL OR p.price_cents <= $5)
  AND ($6::bool IS NOT TRUE OR p.available_count > 0)
ORDER BY
  CASE WHEN $1 IS NOT NULL THEN ts_rank(p.search_vector, plainto_tsquery('english', $1)) END DESC NULLS LAST,
  CASE $7
    WHEN 'price_asc' THEN p.price_cents END ASC,
  CASE $7
    WHEN 'price_desc' THEN p.price_cents END DESC,
  CASE $7
    WHEN 'newest' THEN extract(epoch FROM p.created_at) END DESC,
  CASE $7
    WHEN 'alpha_asc' THEN p.title END ASC,
  CASE $7
    WHEN 'alpha_desc' THEN p.title END DESC,
  p.created_at DESC
LIMIT $8;
```

> **No `GROUP BY`, no `JOIN`, no `HAVING`.** The query now touches only the `products` table, which is orders of magnitude faster at scale.

---

## Pagination: keyset cursors, not OFFSET

**Why not OFFSET?** `OFFSET 1000` makes Postgres scan and discard 1,000 rows before returning results. At page 50 with 24 items per page, that's 1,200 wasted rows. It gets worse linearly — page 500 discards 12,000 rows. Keyset pagination is O(1) regardless of page depth.

**How it works:** The cursor encodes the last row's sort values (e.g., `{"price": 1999, "id": "abc123"}`), base64-encoded. The next query uses a `WHERE` clause to skip past that row:

```sql
-- Example: sort by price_asc, cursor from previous page
-- Decoded cursor: { price_cents: 1999, id: "abc-123" }
SELECT id, title, slug, price_cents, cover_key, product_type, platform, available_count
FROM products
WHERE is_active = true
  AND (price_cents, id) > ($cursor_price, $cursor_id)   -- skip past the cursor
  AND ($1::text IS NULL OR search_vector @@ plainto_tsquery('english', $1))
  AND ($2::text[] IS NULL OR product_type = ANY($2))
ORDER BY price_cents ASC, id ASC
LIMIT 25;  -- fetch 1 extra to know if has_more
```

**Cursor structure by sort type:**

| Sort | Cursor contains | `WHERE` condition | `ORDER BY` |
|:-----|:---------------|:------------------|:-----------|
| `price_asc` | `price_cents`, `id` | `(price_cents, id) > ($p, $id)` | `price_cents ASC, id ASC` |
| `price_desc` | `price_cents`, `id` | `(price_cents, id) < ($p, $id)` | `price_cents DESC, id DESC` |
| `newest` | `created_at`, `id` | `(created_at, id) < ($t, $id)` | `created_at DESC, id DESC` |
| `relevance` | `rank`, `id` | `(rank, id) < ($r, $id)` | `rank DESC, id DESC` |
| `alpha_asc` | `title`, `id` | `(title, id) > ($t, $id)` | `title ASC, id ASC` |

The `id` tiebreaker ensures stable ordering when sort values are identical (e.g., two products at €19.99).

**Trade-off:** You can't jump to "page 47" directly — only forward/backward. This is fine for catalog browsing (users scroll, not jump). If you later need page numbers, add a separate `SELECT count(*)` query for the total.

---

## Indexes needed

Add these in `db/migrations/002_search.sql`:

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Denormalized stock count + trigger (see "Denormalized stock count" section)
ALTER TABLE products ADD COLUMN available_count int NOT NULL DEFAULT 0;
-- (trigger definition shown above)

-- Full-text search
ALTER TABLE products ADD COLUMN search_vector tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(publisher, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(developer, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'C')
  ) STORED;

CREATE INDEX idx_products_search ON products USING GIN (search_vector);

-- Trigram (typo tolerance + autocomplete)
CREATE INDEX idx_products_title_trgm ON products USING GIN (title gin_trgm_ops);

-- Filtering
CREATE INDEX idx_products_active_type ON products (product_type) WHERE is_active = true;
CREATE INDEX idx_products_active_platform ON products (platform) WHERE is_active = true;

-- Keyset pagination (composite indexes for each sort order)
CREATE INDEX idx_products_price_asc ON products (price_cents ASC, id ASC) WHERE is_active = true;
CREATE INDEX idx_products_price_desc ON products (price_cents DESC, id DESC) WHERE is_active = true;
CREATE INDEX idx_products_newest ON products (created_at DESC, id DESC) WHERE is_active = true;
CREATE INDEX idx_products_alpha ON products (title ASC, id ASC) WHERE is_active = true;

-- Stock count filter (uses denormalized column, no join needed)
CREATE INDEX idx_products_in_stock ON products (available_count) WHERE is_active = true AND available_count > 0;
```

---

## Frontend changes

Move from client-side filtering to API-driven search:

| Current (client-side) | Target (API-driven) |
|:----------------------|:-------------------|
| Load all products on mount | Fetch `/api/products?per_page=24` on mount |
| `products.filter(...)` in `useMemo` | URL params → API call → render results |
| Header dropdown: filter local array | Debounced `GET /api/products/autocomplete?q=...` |
| No pagination | "Load more" button passes `cursor` from previous response |
| Sort in `useMemo` | `?sort=price_asc` sent to API |

**Keep search state in the URL** (`?q=witcher&type=game&sort=price_asc`). This makes searches shareable and bookmarkable, and the existing `useSearchParams` hook already supports it.

---

## Performance expectations

With denormalized `available_count` (no joins) and keyset pagination (no OFFSET scanning):

| Catalog size | Full-text search | Trigram fallback | Filtered + paginated |
|:-------------|:----------------|:-----------------|:---------------------|
| 100 products | < 1ms | < 1ms | < 1ms |
| 1,000 products | < 2ms | < 3ms | < 2ms |
| 10,000 products | < 5ms | < 10ms | < 5ms |
| 100,000 products | < 15ms | < 40ms | < 10ms |
| 500,000 products | < 50ms | < 100ms | < 20ms |

Keyset pagination is constant-time regardless of page depth — page 1 and page 500 cost the same. The old `OFFSET` approach would be 50× slower on deep pages.

---

## When to outgrow this approach

This Postgres-only search is the right call until:

- The catalog exceeds **~500K products** and queries slow down noticeably
- You need **faceted counts** (e.g., "Steam (42) · PlayStation (18)") without extra queries
- You need **synonym matching** ("GTA" → "Grand Theft Auto") beyond what `tsvector` provides
- You need **personalized ranking** (trending, recommended for you)

At that point, consider **Meilisearch** (self-hosted, free, fast, typo-tolerant) or **Typesense** as a dedicated search layer. Keep the Postgres search as the source of truth and sync to the search engine on product changes.
