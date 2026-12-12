package catalog

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// sortSpec is one row of the sort table in specification/search.md: the
// column the keyset cursor holds, its SQL type, the direction and the index
// the query is expected to use.
type sortSpec struct {
	key   string
	cast  string
	desc  bool
	index string
}

// rankExpr is the integer relevance rank: an integer survives JSON exactly,
// so the cursor never skips or repeats a row (search.md).
const rankExpr = `round(ts_rank(p.search_vector, plainto_tsquery('simple', $1)) * 1000000)::bigint`

var sorts = map[string]sortSpec{
	sortRelevance: {key: rankExpr, cast: "bigint", desc: true, index: "idx_products_search"},
	sortPriceAsc:  {key: "p.price_cents", cast: "bigint", index: "idx_products_price"},
	sortPriceDesc: {key: "p.price_cents", cast: "bigint", desc: true, index: "idx_products_price"},
	sortNewest:    {key: "p.created_at", cast: "timestamptz", desc: true, index: "idx_products_created"},
	sortOldest:    {key: "p.created_at", cast: "timestamptz", index: "idx_products_created"},
	sortPopular:   {key: "p.sold_count", cast: "bigint", desc: true, index: "idx_products_popular"},
	sortAlphaAsc:  {key: "p.title", cast: "text", index: "idx_products_alpha"},
	sortAlphaDesc: {key: "p.title", cast: "text", desc: true, index: "idx_products_alpha"},
}

const summaryColumns = `p.id, p.slug, p.title, p.product_type, p.platform, p.region, p.cover_key,
       p.price_cents, p.original_price_cents, p.available_count`

// filterBlock is shared by every list query. $1 is q; NULL parameters drop
// their condition. With plan_cache_mode = force_custom_plan the planner sees
// the real values and removes those branches.
const filterBlock = `p.is_active = true
  AND ($2::text[] IS NULL OR p.product_type = ANY($2))
  AND ($3::text[] IS NULL OR p.platform = ANY($3))
  AND ($4::text[] IS NULL OR p.region = ANY($4))
  AND ($5::bigint IS NULL OR p.price_cents >= $5)
  AND ($6::bigint IS NULL OR p.price_cents <= $6)
  AND ($7::bool IS NOT TRUE OR p.available_count > 0)
  AND ($8::uuid[] IS NULL OR p.id = ANY($8))
  AND ($9::text[] IS NULL OR p.genres && $9)`

const (
	fullTextCondition = `($1::text IS NULL OR p.search_vector @@ plainto_tsquery('simple', $1))`
	// <% compares q with the closest word of the title, so "witchre" still
	// finds "The Witcher 3" (search.md, typo fallback).
	trigramCondition = `$1::text <% p.title`
)

// listQuery builds the SQL for one sort. Only constants from this file go
// into the text; every request value is a parameter.
func listQuery(p listParams) (string, []any) {
	spec := sorts[p.sort]
	dir := "ASC"
	cmp := ">"
	if spec.desc {
		dir, cmp = "DESC", "<"
	}
	var b strings.Builder
	fmt.Fprintf(&b, "SELECT %s, %s AS sort_value\nFROM products p\nWHERE %s\n  AND %s",
		summaryColumns, spec.key, fullTextCondition, filterBlock)
	args := baseArgs(p)
	if p.after != nil {
		fmt.Fprintf(&b, "\n  AND (%s, p.id) %s ($10::%s, $11::uuid)", spec.key, cmp, spec.cast)
		args = append(args, p.after.value, p.after.ID.String())
	}
	fmt.Fprintf(&b, "\nORDER BY %s %s, p.id %s", spec.key, dir, dir)
	if p.ids == nil {
		fmt.Fprintf(&b, "\nLIMIT %d", p.perPage+1) // one extra row tells us hasMore
	}
	return b.String(), args
}

// fallbackQuery is the typo fallback: the same filters, the text condition
// swapped for word similarity, its own order, no cursor.
func fallbackQuery(p listParams) (string, []any) {
	var b strings.Builder
	fmt.Fprintf(&b, "SELECT %s, NULL AS sort_value\nFROM products p\nWHERE %s\n  AND %s\nORDER BY word_similarity($1::text, p.title) DESC, p.id DESC",
		summaryColumns, trigramCondition, filterBlock)
	if p.ids == nil {
		fmt.Fprintf(&b, "\nLIMIT %d", p.perPage)
	}
	return b.String(), baseArgs(p)
}

func baseArgs(p listParams) []any {
	var q any
	if p.q != "" {
		q = p.q
	}
	var ids []string
	if p.ids != nil {
		ids = make([]string, len(p.ids))
		for i, id := range p.ids {
			ids[i] = id.String()
		}
	}
	return []any{q, nilIfEmpty(p.types), nilIfEmpty(p.platforms), nilIfEmpty(p.regions),
		p.minPrice, p.maxPrice, p.inStock, ids, nilIfEmpty(p.genres)}
}

func nilIfEmpty(s []string) []string {
	if len(s) == 0 {
		return nil
	}
	return s
}

// row is a ProductSummary as read, plus the value its sort is keyed on.
type row struct {
	summary   Summary
	id        uuid.UUID
	coverKey  string
	sortValue any
}

func queryRows(ctx context.Context, conn querier, sql string, args []any) ([]row, error) {
	rows, err := conn.Query(ctx, sql, args...)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (row, error) {
		var out row
		s := &out.summary
		err := r.Scan(&out.id, &s.Slug, &s.Title, &s.ProductType, &s.Platform, &s.Region, &out.coverKey,
			&s.PriceCents, &s.OriginalPriceCents, &s.AvailableCount, &out.sortValue)
		s.ID = out.id.String()
		return out, err
	})
}

type querier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

const autocompleteQuery = `
SELECT slug, title, cover_key, price_cents
FROM products
WHERE is_active = true
  AND $1::text <% title
ORDER BY word_similarity($1::text, title) DESC, sold_count DESC, id DESC
LIMIT 5`

const detailQuery = `
SELECT p.id, p.slug, p.title, p.product_type, p.platform, p.region, p.cover_key,
       p.price_cents, p.original_price_cents, p.available_count,
       p.publisher, p.developer, p.release_date, p.description, p.activation_steps,
       ARRAY(SELECT g FROM unnest(p.genres) AS g ORDER BY g) AS genres
FROM products p
WHERE p.slug = $1 AND p.is_active = true`

// detailRow is a product detail as read.
type detailRow struct {
	d           Detail
	coverKey    string
	releaseDate *time.Time
}
