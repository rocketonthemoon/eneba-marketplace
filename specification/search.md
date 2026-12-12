# Search & Filtering

How product search works in the Eneba Marketplace, from the user's keystrokes to the Postgres query.

**Related docs:** [ER/database-schema.md](./ER/database-schema.md) (product columns) · [api-conventions.md](./api-conventions.md) (error format) · [US-2](./userstories/02-catalog.md)

> **Why this matters:** Search is how most buyers find what they want. A slow or irrelevant search drives users to leave. We need it to feel instant, tolerate typos, and work correctly with filters — all without adding infrastructure beyond Postgres.

---

## What users can do today (frontend only)

The current `StoreCatalogPage` and `Header` search work entirely client-side:

- Text search: `products.filter(p => p.title.toLowerCase().includes(query))`
- Filters: product type, platform, genre, price range, region
- Sort: price, date, popularity, alphabetical
- Autocomplete dropdown: top 4 matches in the header search box (the API returns up to 5 — the dropdown will show 5)

**Problem:** This only works because the full product list is loaded into React state. Once the catalog has hundreds or thousands of products, this approach breaks — slow page loads, no relevance ranking, and no typo tolerance.

---

## Recommended approach: Postgres full-text search + trigram

We use two Postgres features together. No external search engine needed at MVP scale.

### 1. Full-text search (`tsvector` / `tsquery`)

**What it does:** Breaks text into tokens and finds rows containing all the query's words, ranked by relevance.

**Which dictionary:** we use Postgres's **`simple`** configuration, not `english`.

| Option | Good | Bad |
|:--|:--|:--|
| `english` | "racing" also matches "race" | Mangles game names and Lithuanian words; buyers search both languages |
| **`simple`** ✅ | Matches words exactly, any language | No stemming — trigram search covers near-misses instead |

**Example:**

```sql
-- Generated column on products (in 002_search.sql)
ALTER TABLE products ADD COLUMN search_vector tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(publisher, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(developer, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(description, '')), 'C')
  ) STORED;

CREATE INDEX idx_products_search ON products USING GIN (search_vector);
```

**Why weighted columns?** A match in the title (weight A) should rank higher than a match in the description (weight C).

### 2. Trigram similarity (`pg_trgm`) for typos and partial words

**What it does:** Breaks text into 3-character chunks and compares overlap. "Witcher" and "Wicther" share most chunks, so they still match.

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX idx_products_title_trgm ON products USING GIN (title gin_trgm_ops);
```

**When to use which:**

| Situation | Use | Why |
|:--|:--|:--|
| Normal search ("grand theft auto") | Full-text | Multi-word queries, ranking |
| Misspelled query ("witchre") | Trigram fallback | Catches typos |
| Typing in the header ("witch") | Word similarity (`<%`, autocomplete) | Compares the query with each word of the title, so "witch" finds "The Witcher 3" |

---

## API design

### `GET /api/products`

All parameters are optional. Combine freely. **Unknown filter values are ignored** (US-2.3, edge case 2.4). Only malformed input returns `400 VALIDATION_FAILED`: a price that isn't a whole number of 0 or more, a `per_page` that isn't a whole number of 1 or more, more than 50 `ids` or an id that isn't a UUID, or a bad cursor (one that doesn't decode, or whose sort or filter hash doesn't match the request) ([api-conventions.md](./api-conventions.md)).

| Parameter | Type | Example | What it does |
|:--|:--|:--|:--|
| `q` | string (max 200 chars) | `?q=witcher` | Text search |
| `type` | enum list | `?type=game,dlc` | `game`, `dlc`, `giftcard`, `egift` |
| `platform` | enum list | `?platform=Steam,PlayStation` | `Steam`, `PlayStation`, `Xbox`, `Nintendo`, `Other` — the one fixed list the seed fills `products.platform` from |
| `region` | enum list | `?region=GLOBAL` | `LITHUANIA`, `GLOBAL` |
| `genre` | enum list | `?genre=rpg,shooter` | `action`, `adventure`, `indie`, `rpg`, `shooter`, `simulation`, `strategy`. A product matches if it has **any** of them. Gift cards have none, so a genre filter leaves them out |
| `min_price` | int (cents) | `?min_price=500` | Minimum price (€5.00) |
| `max_price` | int (cents) | `?max_price=5000` | Maximum price (€50.00) |
| `in_stock` | bool | `?in_stock=true` | Only products with available keys |
| `sort` | enum | `?sort=price_asc` | See sort table below |
| `cursor` | string | `?cursor=eyJ…` | Opaque cursor for the next page |
| `per_page` | int | `?per_page=24` | Default 24. Above 100 is lowered to 100; below 1 → 400 |
| `ids` | uuid list (max 50) | `?ids=3f2a…,9b1c…` | Only these products — used by the cart to refresh prices and stock. Ignores `cursor` **and `per_page`**: every match comes back in one response, `hasMore: false`. The cart holds at most 50 lines ([US-4.1](./userstories/04-cart-checkout.md)), so one call always covers it |

**Default sort:** `relevance` when `q` is present, otherwise `newest`. An explicit `sort` always wins, even with `q` (then `q` only filters).

**Response:**

```json
{
  "products": [
    {
      "id": "...",
      "slug": "the-witcher-3-wild-hunt",
      "title": "The Witcher 3: Wild Hunt",
      "productType": "game",
      "platform": "Steam",
      "region": "GLOBAL",
      "coverUrl": "https://cdn.example.com/covers/witcher3.webp",
      "priceCents": 1999,
      "originalPriceCents": 3999,
      "availableCount": 12
    }
  ],
  "nextCursor": "eyJzIjoicHJpY2VfYXNjIiwidiI6MTk5OSwiaWQiOiJhYmMxMjMifQ==",
  "hasMore": true
}
```

### `GET /api/products/autocomplete?q=witch`

Lightweight endpoint for the header search dropdown. Returns up to **5** active products.

```sql
SELECT slug, title, cover_key, price_cents   -- API turns cover_key into coverUrl
FROM products
WHERE is_active = true
  AND $1 <% title                       -- word similarity: close to a word (or word start) in the title
ORDER BY word_similarity($1, title) DESC, sold_count DESC
LIMIT 5;
```

- `q` shorter than 2 characters → empty list (no query). Longer than 200 → truncated.
- Uses the same trigram index as above. No other filters.
- Frontend debounces 250 ms after the user stops typing.

---

## Listing query: one shape per sort

Pages use **keyset cursors, not `OFFSET`**: `OFFSET 1000` makes Postgres read and throw away 1,000 rows, while a cursor jumps straight past the last row shown.

Every list request runs the **same filter block** plus a sort-specific `ORDER BY` and cursor condition. One query shape per sort keeps every sort on an index — a single `ORDER BY CASE …` query can't use any of them.

### Filter block (shared)

```sql
WHERE p.is_active = true
  AND ($q::text IS NULL OR p.search_vector @@ plainto_tsquery('simple', $q))
  AND ($types::text[] IS NULL OR p.product_type = ANY($types))
  AND ($platforms::text[] IS NULL OR p.platform = ANY($platforms))
  AND ($regions::text[] IS NULL OR p.region = ANY($regions))
  AND ($min::bigint IS NULL OR p.price_cents >= $min)
  AND ($max::bigint IS NULL OR p.price_cents <= $max)
  AND ($in_stock::bool IS NOT TRUE OR p.available_count > 0)
  AND ($ids::uuid[] IS NULL OR p.id = ANY($ids))   -- cart refresh; a missing id means inactive
  AND ($genres::text[] IS NULL OR p.genres && $genres)   -- && means "shares any value"
  AND <cursor condition from the table below>
ORDER BY <order from the table below>
LIMIT $per_page + 1;   -- one extra row tells us hasMore
```

**Query plans for the catch-all filter.** pgx prepares statements, and after a few runs Postgres may switch to one *generic* plan that can't drop the `$x IS NULL OR …` branches — so it may pick the wrong index. The database pool therefore sets `plan_cache_mode = force_custom_plan` (a pgx runtime parameter), so each request is planned with its real values. The cost is a re-plan per query, which is tiny for these small queries. A test runs `EXPLAIN` for each sort (first and later pages, with and without filters) and checks it uses the index in the table below. The test turns sequential scans off for its session, so a small fixture still shows the index the planner picks on a real catalogue.

### Sort table

| `sort` | Cursor holds | Cursor condition | `ORDER BY` | Index |
|:--|:--|:--|:--|:--|
| `relevance` | `rank` (integer), `id` | `(rank, p.id) < ($r, $id)` | `rank DESC, p.id DESC` | `idx_products_search` (rank computed per match) |
| `price_asc` | `price_cents`, `id` | `(p.price_cents, p.id) > ($v, $id)` | `p.price_cents ASC, p.id ASC` | `idx_products_price` |
| `price_desc` | `price_cents`, `id` | `(p.price_cents, p.id) < ($v, $id)` | `p.price_cents DESC, p.id DESC` | `idx_products_price` (backward) |
| `newest` | `created_at`, `id` | `(p.created_at, p.id) < ($v, $id)` | `p.created_at DESC, p.id DESC` | `idx_products_created` |
| `oldest` | `created_at`, `id` | `(p.created_at, p.id) > ($v, $id)` | `p.created_at ASC, p.id ASC` | `idx_products_created` (backward) |
| `popular` | `sold_count`, `id` | `(p.sold_count, p.id) < ($v, $id)` | `p.sold_count DESC, p.id DESC` | `idx_products_popular` |
| `alpha_asc` | `title`, `id` | `(p.title, p.id) > ($v, $id)` | `p.title ASC, p.id ASC` | `idx_products_alpha` |
| `alpha_desc` | `title`, `id` | `(p.title, p.id) < ($v, $id)` | `p.title DESC, p.id DESC` | `idx_products_alpha` (backward) |

- For `relevance`, `rank` is `round(ts_rank(p.search_vector, plainto_tsquery('simple', $q)) * 1000000)::bigint`. Using an integer — in `ORDER BY`, the cursor condition and the cursor itself — avoids float values that change slightly on their way through JSON and would skip or repeat rows.
- The cursor is base64 JSON: `{ "s": "<sort>", "f": "<filter hash>", "v": <sort value>, "id": "<uuid>" }`. `f` is a short hash of `q` and the filters. A cursor whose `s` or `f` doesn't match the request → `400 VALIDATION_FAILED`, so a stale cursor can't silently return a page from a different search.
- **Accepted drift:** `price_cents` and `sold_count` can change between pages, so a product may move across a page boundary and appear twice or not at all. Acceptable for browsing.
- The `id` tiebreaker keeps ordering stable when two products share a value (for example two at €19.99).

**Trade-off:** you can't jump to "page 47" — only "Load more". Fine for catalog browsing. If page numbers are ever needed, add a separate `count(*)` query.

### Typo fallback

If `q` is set, there is **no cursor** (first page), and full-text returned **fewer than 3** rows, the API runs the same filter block with the text condition replaced by `$q <% p.title` and `ORDER BY word_similarity($q, p.title) DESC, p.id DESC`. Word similarity compares the query with the closest **word** in the title, so "witchre" still matches "The Witcher 3: Wild Hunt" (whole-title `%` would score it too low). The fallback page ignores `sort` and has `hasMore: false`. Scores from the two methods are never mixed in one list: the fallback page replaces the full-text rows only when it finds **more** rows, so a search like "projekt" that matched 2 publishers by full text keeps them.

---

## Denormalized stock count

Counting `digital_keys` on every search would be slow at scale, so `products.available_count` stores the number of `AVAILABLE` keys. A trigger keeps it exact by **adding or subtracting 1** — never recounting.

```sql
-- In 001_init.sql, with the tables
CREATE OR REPLACE FUNCTION digital_keys_stock_delta() RETURNS trigger AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.status = 'AVAILABLE' THEN
    UPDATE products SET available_count = available_count - 1 WHERE id = OLD.product_id;
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.status = 'AVAILABLE' THEN
    UPDATE products SET available_count = available_count + 1 WHERE id = NEW.product_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_digital_keys_stock
  AFTER INSERT OR DELETE OR UPDATE OF status ON digital_keys
  FOR EACH ROW EXECUTE FUNCTION digital_keys_stock_delta();
```

**Why a trigger?** Keys change status in several places (reserve, sell, release, late re-allocation, revoke). A trigger catches all of them, inside the same transaction.

**Safety net — the counter must never drift:**

| Guard | What it does |
|:--|:--|
| `CHECK (available_count >= 0)` | A missed path fails the transaction instead of showing negative stock |
| Invariant test | A Testcontainers test runs checkout, webhook, sweeper and late-payment paths, then asserts `available_count = count(*) WHERE status = 'AVAILABLE'` for every product |
| Repair script | `UPDATE products p SET available_count = (SELECT count(*) FROM digital_keys k WHERE k.product_id = p.id AND k.status = 'AVAILABLE')` — run by hand after any manual SQL on keys |
| Seed | Bulk-inserting thousands of keys fires the trigger once per row; the seed CLI runs the repair statement at the end, so the count is exact even if the seed is interrupted and re-run |

**Limits and upgrade path:**
- Each status change updates the product row, so concurrent checkouts of the **same product** queue briefly on it. Checkout locks keys in `product_id` order, so the product rows are also updated in a fixed order — no deadlocks.
- If that queue ever matters, move the counter to a separate `product_stock(product_id, available_count)` table.
- `available_count` is **not indexed**: an index on a column that changes this often makes every update slower. `in_stock=true` is a cheap filter on rows already chosen by another index.

---

## Indexes needed

All in `db/migrations/002_search.sql`:

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Columns (see sections above)
ALTER TABLE products ADD COLUMN search_vector tsvector GENERATED ALWAYS AS (…) STORED;
-- digital_keys_stock_delta trigger (see "Denormalized stock count")

-- Text search
CREATE INDEX idx_products_search     ON products USING GIN (search_vector);
CREATE INDEX idx_products_title_trgm ON products USING GIN (title gin_trgm_ops);

-- One index per sort (each also serves the reverse direction)
CREATE INDEX idx_products_price   ON products (price_cents, id) WHERE is_active = true;
CREATE INDEX idx_products_created ON products (created_at DESC, id DESC) WHERE is_active = true;
CREATE INDEX idx_products_popular ON products (sold_count DESC, id DESC) WHERE is_active = true;
CREATE INDEX idx_products_alpha   ON products (title, id) WHERE is_active = true;
```

Filters on `product_type`, `platform`, `region` and `genres` have only a handful of values each, so they need no index of their own at MVP size.

**Genres (`003_genres.sql`).** `products.genres` is a `text[]` checked against the fixed list above, like `product_type`, so a new genre needs a new migration.

| When | Switch to |
|:--|:--|
| A genre filter on a large catalogue gets slow | A GIN index on `genres` (`&&` can use it) |
| Genres must be added or renamed without a deploy | A `genres` table and a `product_genres` join table |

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

**These are estimates, not measurements.** Re-check them with `EXPLAIN ANALYZE` on seeded data once the endpoints exist. They assume the denormalized `available_count` (no joins) and keyset pagination (no OFFSET scanning):

| Catalog size | Full-text search | Trigram fallback | Filtered + paginated |
|:-------------|:----------------|:-----------------|:---------------------|
| 100 products | < 1ms | < 1ms | < 1ms |
| 1,000 products | < 2ms | < 3ms | < 2ms |
| 10,000 products | < 5ms | < 10ms | < 5ms |
| 100,000 products | < 15ms | < 40ms | < 10ms |
| 500,000 products | < 50ms | < 100ms | < 20ms |

Keyset pagination costs the same on page 1 and page 500. `OFFSET` gets slower with every page, because Postgres reads and throws away all the skipped rows.

---

## When to outgrow this approach

This Postgres-only search is the right call until:

- The catalog exceeds **~500K products** and queries slow down noticeably
- You need **faceted counts** (e.g., "Steam (42) · PlayStation (18)") without extra queries
- You need **synonym matching** ("GTA" → "Grand Theft Auto") beyond what `tsvector` provides
- You need **personalized ranking** (trending, recommended for you)

At that point, consider **Meilisearch** (self-hosted, free, fast, typo-tolerant) or **Typesense** as a dedicated search layer. Keep the Postgres search as the source of truth and sync to the search engine on product changes.
