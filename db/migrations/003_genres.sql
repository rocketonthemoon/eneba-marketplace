-- 003_genres.sql: product genres for the store's genre filter
-- (specification/search.md, the genre parameter).
--
-- A product has any number of genres from one fixed list, like product_type.
-- A new genre needs a new migration. No index at MVP size: the list is short
-- and the sort indexes do the work. When the catalogue grows, add a GIN index
-- on genres, or a product_genres table if genres become editable data.

ALTER TABLE products ADD COLUMN genres text[] NOT NULL DEFAULT '{}';

ALTER TABLE products ADD CONSTRAINT products_genres_check CHECK (
    genres <@ ARRAY['action', 'adventure', 'indie', 'rpg', 'shooter', 'simulation', 'strategy']::text[]
);
