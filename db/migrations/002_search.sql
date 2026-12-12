-- 002_search.sql: product search (specification/search.md, "Indexes needed").
-- Full-text search over a weighted generated column, trigram matching for
-- typos and autocomplete, and one partial index per catalog sort.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 'simple' matches words exactly in any language (no English stemming).
-- Weights: a title match (A) ranks above publisher or developer (B), then description (C).
ALTER TABLE products ADD COLUMN search_vector tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(publisher, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(developer, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(description, '')), 'C')
  ) STORED;

-- Text search
CREATE INDEX idx_products_search     ON products USING GIN (search_vector);
CREATE INDEX idx_products_title_trgm ON products USING GIN (title gin_trgm_ops);

-- One index per sort (each also serves the reverse direction)
CREATE INDEX idx_products_price   ON products (price_cents, id) WHERE is_active = true;
CREATE INDEX idx_products_created ON products (created_at DESC, id DESC) WHERE is_active = true;
CREATE INDEX idx_products_popular ON products (sold_count DESC, id DESC) WHERE is_active = true;
CREATE INDEX idx_products_alpha   ON products (title, id) WHERE is_active = true;
