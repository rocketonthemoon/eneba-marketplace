package catalog

import (
	"context"
	"fmt"
	"net/url"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database/dbtest"
)

// TestListQueriesUseTheSortIndex runs EXPLAIN on the query each sort builds,
// first page and a later page, and checks it reads the index from the sort
// table in specification/search.md. Sequential scans are switched off for the
// session, so the small fixture still shows the index the planner would pick
// on a real catalogue.
func TestListQueriesUseTheSortIndex(t *testing.T) {
	ctx := context.Background()
	pool, err := database.Open(ctx, dbtest.NewDatabase(t))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if _, err := pool.Exec(ctx, `
		INSERT INTO products (id, slug, title, product_type, platform, region, cover_key, price_cents,
		                      sold_count, available_count, created_at, description, genres)
		SELECT gen_random_uuid(), 'p-' || g, 'Product ' || md5(g::text),
		       (ARRAY['game', 'dlc', 'giftcard', 'egift'])[1 + g % 4],
		       (ARRAY['Steam', 'PlayStation', 'Xbox', 'Nintendo', 'Other'])[1 + g % 5],
		       (ARRAY['GLOBAL', 'LITHUANIA'])[1 + g % 2], 'k', g, g % 97, g % 7,
		       now() - g * interval '1 minute',
		       CASE WHEN g % 1000 = 0 THEN 'a witcher story' END,
		       (ARRAY['{rpg}', '{shooter,action}', '{}', '{indie,adventure}'])[1 + g % 4]::text[]
		FROM generate_series(1, 5000) g`); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, "VACUUM ANALYZE products"); err != nil {
		t.Fatal(err)
	}
	conn, err := pool.Acquire(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Release()
	if _, err := conn.Exec(ctx, "SET enable_seqscan = off"); err != nil {
		t.Fatal(err)
	}

	for sort, spec := range sorts {
		for _, query := range []string{"", "&type=game&platform=Steam&in_stock=true&min_price=100", "&genre=rpg,shooter"} {
			q := "sort=" + sort + query
			if sort == sortRelevance {
				q += "&q=witcher"
			}
			for _, page := range []string{"first", "next"} {
				t.Run(fmt.Sprintf("%s/%s%s", sort, page, query), func(t *testing.T) {
					v, _ := url.ParseQuery(q)
					p, err := parseList(v)
					if err != nil {
						t.Fatal(err)
					}
					if page == "next" {
						p.after = &cursor{ID: uuid.New(), value: sampleValue(sort)}
					}
					sql, args := listQuery(p)
					rows, err := conn.Query(ctx, "EXPLAIN (COSTS OFF) "+sql, args...)
					if err != nil {
						t.Fatal(err)
					}
					var plan strings.Builder
					for rows.Next() {
						var line string
						if err := rows.Scan(&line); err != nil {
							t.Fatal(err)
						}
						plan.WriteString(line + "\n")
					}
					if err := rows.Err(); err != nil {
						t.Fatal(err)
					}
					if !strings.Contains(plan.String(), spec.index) {
						t.Errorf("plan does not use %s:\n%s", spec.index, plan.String())
					}
				})
			}
		}
	}
}

func sampleValue(sort string) any {
	switch sorts[sort].cast {
	case "timestamptz":
		return "2026-01-01T00:00:00Z"
	case "text":
		return "Product 8"
	default:
		return int64(500)
	}
}
