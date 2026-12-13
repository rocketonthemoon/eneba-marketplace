package catalog_test

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/catalog"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database/dbtest"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
)

func TestMain(m *testing.M) { dbtest.Main(m) }

const coverBase = "https://covers.example.com"

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

type product struct {
	n           int // id is 00000000-0000-0000-0000-0000000000nn
	slug, title string
	typ         string
	platform    string
	region      string
	price       int64
	original    *int64
	sold        int
	age         time.Duration // created_at = now - age
	available   int
	inactive    bool
	publisher   *string
	developer   *string
	description *string
	releaseDate *string
	genres      []string
}

func ptr[T any](v T) *T { return &v }

func id(n int) string { return fmt.Sprintf("00000000-0000-0000-0000-%012d", n) }

// catalogue is the shared fixture. Ids are fixed so tie-breaks are known.
var catalogue = []product{
	{n: 1, slug: "the-witcher-3-wild-hunt", title: "The Witcher 3: Wild Hunt", typ: "game", platform: "Steam", region: "GLOBAL",
		price: 1999, original: ptr[int64](3999), sold: 50, age: 1 * time.Hour, available: 12,
		publisher: ptr("CD PROJEKT RED"), developer: ptr("CD PROJEKT RED"),
		description: ptr("Open world role-playing game."), releaseDate: ptr("2015-05-19"),
		genres: []string{"rpg", "adventure"}},
	{n: 2, slug: "the-witcher-3-blood-and-wine", title: "The Witcher 3: Blood and Wine", typ: "dlc", platform: "Steam", region: "GLOBAL",
		price: 999, sold: 20, age: 2 * time.Hour, available: 0, genres: []string{"rpg"}},
	{n: 3, slug: "cyberpunk-2077", title: "Cyberpunk 2077", typ: "game", platform: "PlayStation", region: "GLOBAL",
		price: 2999, sold: 80, age: 3 * time.Hour, available: 3, publisher: ptr("CD PROJEKT RED"),
		genres: []string{"rpg", "shooter"}},
	{n: 4, slug: "halo-infinite", title: "Halo Infinite", typ: "game", platform: "Xbox", region: "LITHUANIA",
		price: 1999, sold: 5, age: 4 * time.Hour, available: 7, description: ptr("A shooter, not a witcher story."),
		genres: []string{"shooter", "action"}},
	{n: 5, slug: "steam-gift-card-20-eur", title: "Steam Gift Card 20 EUR", typ: "giftcard", platform: "Steam", region: "GLOBAL",
		price: 2000, sold: 100, age: 5 * time.Hour, available: 9},
	{n: 6, slug: "xbox-egift-10-eur", title: "Xbox eGift 10 EUR", typ: "egift", platform: "Xbox", region: "LITHUANIA",
		price: 1000, sold: 0, age: 6 * time.Hour, available: 0},
	{n: 7, slug: "the-witcher-hidden", title: "The Witcher Hidden", typ: "game", platform: "Steam", region: "GLOBAL",
		price: 500, sold: 1000, age: 30 * time.Minute, available: 4, inactive: true, genres: []string{"rpg"}},
}

func insert(t *testing.T, pool *pgxpool.Pool, products ...product) {
	t.Helper()
	for _, p := range products {
		_, err := pool.Exec(context.Background(), `
			INSERT INTO products (id, slug, title, product_type, platform, region, cover_key, price_cents,
			                      original_price_cents, sold_count, created_at, available_count, is_active,
			                      publisher, developer, description, release_date, activation_steps, genres)
			VALUES ($1, $2, $3, $4, $5, $6, 'covers/' || $2 || '.png', $7, $8, $9, now() - $10::interval, $11, $12,
			        $13, $14, $15, $16::date, '["Open the store", "Redeem the key"]', coalesce($17::text[], '{}'))`,
			id(p.n), p.slug, p.title, p.typ, p.platform, p.region, p.price, p.original, p.sold,
			fmt.Sprintf("%d seconds", int(p.age.Seconds())), p.available, !p.inactive,
			p.publisher, p.developer, p.description, p.releaseDate, p.genres)
		if err != nil {
			t.Fatalf("insert %s: %v", p.slug, err)
		}
	}
}

// ---------------------------------------------------------------------------
// Test server
// ---------------------------------------------------------------------------

type env struct {
	t       *testing.T
	pool    *pgxpool.Pool
	handler http.Handler
}

func newEnv(t *testing.T, products ...product) *env {
	t.Helper()
	pool, err := database.Open(context.Background(), dbtest.NewDatabase(t))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	insert(t, pool, products...)

	svc, err := catalog.New(pool, catalog.Config{CoverBaseURL: coverBase})
	if err != nil {
		t.Fatal(err)
	}
	rt := httpserver.NewRouter()
	svc.Register(rt)
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	return &env{t: t, pool: pool, handler: httpserver.NewHandler(httpserver.Options{
		FrontendOrigin: "http://localhost:5173", RateLimitPerMinute: 100000, Logger: logger,
	}, rt)}
}

func (e *env) get(path string, out any) int {
	e.t.Helper()
	rec := httptest.NewRecorder()
	e.handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	if out != nil {
		if err := json.Unmarshal(rec.Body.Bytes(), out); err != nil {
			e.t.Fatalf("GET %s: decode %q: %v", path, rec.Body.String(), err)
		}
	}
	return rec.Code
}

type summary struct {
	ID                 string `json:"id"`
	Slug               string `json:"slug"`
	Title              string `json:"title"`
	ProductType        string `json:"productType"`
	Platform           string `json:"platform"`
	Region             string `json:"region"`
	CoverURL           string `json:"coverUrl"`
	PriceCents         int64  `json:"priceCents"`
	OriginalPriceCents *int64 `json:"originalPriceCents"`
	AvailableCount     int    `json:"availableCount"`
}

type listResponse struct {
	Products   []summary `json:"products"`
	NextCursor *string   `json:"nextCursor"`
	HasMore    bool      `json:"hasMore"`
}

type errorResponse struct {
	Error struct {
		Code string `json:"code"`
	} `json:"error"`
}

func (e *env) list(query string) listResponse {
	e.t.Helper()
	var out listResponse
	if code := e.get("/api/products"+query, &out); code != http.StatusOK {
		e.t.Fatalf("GET /api/products%s: status %d", query, code)
	}
	return out
}

func (e *env) wantError(path string, status int, code string) {
	e.t.Helper()
	var out errorResponse
	if got := e.get(path, &out); got != status || out.Error.Code != code {
		e.t.Errorf("GET %s = %d %q, want %d %q", path, got, out.Error.Code, status, code)
	}
}

func slugs(ps []summary) []string {
	out := make([]string, len(ps))
	for i, p := range ps {
		out[i] = p.Slug
	}
	return out
}

// all follows nextCursor until hasMore is false and returns every slug.
func (e *env) all(query string) []string {
	e.t.Helper()
	var out []string
	q := query
	for range 50 {
		page := e.list(q)
		out = append(out, slugs(page.Products)...)
		if !page.HasMore {
			if page.NextCursor != nil {
				e.t.Errorf("%s: last page has a nextCursor", query)
			}
			return out
		}
		if page.NextCursor == nil {
			e.t.Fatalf("%s: hasMore without nextCursor", query)
		}
		q = query + "&cursor=" + url.QueryEscape(*page.NextCursor)
	}
	e.t.Fatalf("%s: too many pages", query)
	return nil
}

// ---------------------------------------------------------------------------
// GET /api/products
// ---------------------------------------------------------------------------

const (
	w3     = "the-witcher-3-wild-hunt"
	w3dlc  = "the-witcher-3-blood-and-wine"
	cyber  = "cyberpunk-2077"
	halo   = "halo-infinite"
	card   = "steam-gift-card-20-eur"
	egift  = "xbox-egift-10-eur"
	hidden = "the-witcher-hidden"
)

func TestListDefaultIsNewestAndHidesInactive(t *testing.T) {
	e := newEnv(t, catalogue...)
	got := e.list("")
	if want := []string{w3, w3dlc, cyber, halo, card, egift}; !slices.Equal(slugs(got.Products), want) {
		t.Errorf("slugs = %v, want %v", slugs(got.Products), want)
	}
	if got.HasMore || got.NextCursor != nil {
		t.Errorf("hasMore = %v, nextCursor = %v; want false, null", got.HasMore, got.NextCursor)
	}
	first := got.Products[0]
	want := summary{
		ID: id(1), Slug: w3, Title: "The Witcher 3: Wild Hunt", ProductType: "game", Platform: "Steam",
		Region: "GLOBAL", CoverURL: coverBase + "/covers/" + w3 + ".png", PriceCents: 1999,
		OriginalPriceCents: ptr[int64](3999), AvailableCount: 12,
	}
	if first.OriginalPriceCents == nil || *first.OriginalPriceCents != 3999 {
		t.Errorf("originalPriceCents = %v, want 3999", first.OriginalPriceCents)
	}
	first.OriginalPriceCents, want.OriginalPriceCents = nil, nil
	if first != want {
		t.Errorf("product = %+v\nwant      %+v", first, want)
	}
	if got.Products[1].OriginalPriceCents != nil {
		t.Errorf("a product with no discount has originalPriceCents %v, want null", *got.Products[1].OriginalPriceCents)
	}
}

func TestListEmptyCatalogGivesEmptyArray(t *testing.T) {
	e := newEnv(t)
	rec := httptest.NewRecorder()
	e.handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/products", nil))
	if body := rec.Body.String(); !strings.Contains(body, `"products":[]`) || !strings.Contains(body, `"nextCursor":null`) {
		t.Errorf("body = %s, want an empty products array and a null cursor", body)
	}
}

func TestListSorts(t *testing.T) {
	e := newEnv(t, catalogue...)
	tests := []struct {
		sort string
		want []string
	}{
		// Ties (two at 1999) break on id: witcher 3 is id 1, halo id 4.
		{"price_asc", []string{w3dlc, egift, w3, halo, card, cyber}},
		{"price_desc", []string{cyber, card, halo, w3, egift, w3dlc}},
		{"newest", []string{w3, w3dlc, cyber, halo, card, egift}},
		{"oldest", []string{egift, card, halo, cyber, w3dlc, w3}},
		{"popular", []string{card, cyber, w3, w3dlc, halo, egift}},
		{"alpha_asc", []string{cyber, halo, card, w3dlc, w3, egift}},
		{"alpha_desc", []string{egift, w3, w3dlc, card, halo, cyber}},
		{"nonsense", []string{w3, w3dlc, cyber, halo, card, egift}},  // unknown sort is ignored
		{"relevance", []string{w3, w3dlc, cyber, halo, card, egift}}, // relevance needs q
	}
	for _, tt := range tests {
		t.Run(tt.sort, func(t *testing.T) {
			if got := slugs(e.list("?sort=" + tt.sort).Products); !slices.Equal(got, tt.want) {
				t.Errorf("one page = %v, want %v", got, tt.want)
			}
			// Walking the keyset cursor two at a time gives the same order.
			if got := e.all("?per_page=2&sort=" + tt.sort); !slices.Equal(got, tt.want) {
				t.Errorf("paged = %v, want %v", got, tt.want)
			}
			if got := e.all("?per_page=1&sort=" + tt.sort); !slices.Equal(got, tt.want) {
				t.Errorf("one by one = %v, want %v", got, tt.want)
			}
		})
	}
}

func TestListFilters(t *testing.T) {
	e := newEnv(t, catalogue...)
	tests := []struct {
		query string
		want  []string
	}{
		{"?type=game", []string{w3, cyber, halo}},
		{"?type=dlc,giftcard", []string{w3dlc, card}},
		{"?type=dlc&type=egift", []string{w3dlc, egift}},
		{"?platform=Steam", []string{w3, w3dlc, card}},
		{"?platform=Xbox,PlayStation", []string{cyber, halo, egift}},
		{"?region=LITHUANIA", []string{halo, egift}},
		{"?min_price=1999", []string{w3, cyber, halo, card}},
		{"?max_price=1000", []string{w3dlc, egift}},
		{"?min_price=1000&max_price=2000", []string{w3, halo, card, egift}},
		{"?in_stock=true", []string{w3, cyber, halo, card}},
		{"?in_stock=false", []string{w3, w3dlc, cyber, halo, card, egift}},
		{"?type=game&platform=Steam&in_stock=true", []string{w3}},
		// Unknown values are ignored (US-2.3, edge case 2.4).
		{"?type=bogus", []string{w3, w3dlc, cyber, halo, card, egift}},
		{"?type=bogus,dlc", []string{w3dlc}},
		{"?platform=steam", []string{w3, w3dlc, cyber, halo, card, egift}},
		{"?region=MARS", []string{w3, w3dlc, cyber, halo, card, egift}},
		{"?in_stock=maybe", []string{w3, w3dlc, cyber, halo, card, egift}},
		{"?min_price=5000", nil},
		// Genres: any of the listed ones matches (search.md).
		{"?genre=rpg", []string{w3, w3dlc, cyber}},
		{"?genre=shooter,adventure", []string{w3, cyber, halo}},
		{"?genre=action&genre=adventure", []string{w3, halo}},
		{"?genre=rpg&type=game", []string{w3, cyber}},
		{"?genre=strategy", nil},
		{"?genre=bogus", []string{w3, w3dlc, cyber, halo, card, egift}},
		{"?genre=bogus,shooter", []string{cyber, halo}},
		{"?genre=RPG", []string{w3, w3dlc, cyber, halo, card, egift}},
	}
	for _, tt := range tests {
		t.Run(tt.query, func(t *testing.T) {
			if got := slugs(e.list(tt.query).Products); !slices.Equal(got, tt.want) {
				t.Errorf("got %v, want %v", got, tt.want)
			}
		})
	}
}

func assertContainsAllSlugs(t *testing.T, got []string, wantCount int, required ...string) {
	t.Helper()
	if len(got) != wantCount {
		t.Fatalf("got %v, want %d products", got, wantCount)
	}
	for _, slug := range required {
		if !slices.Contains(got, slug) {
			t.Errorf("got %v, missing %q", got, slug)
		}
	}
}

func TestListSearch(t *testing.T) {
	e := newEnv(t, catalogue...)

	t.Run("title matches rank above description matches", func(t *testing.T) {
		got := slugs(e.list("?q=witcher").Products)
		assertContainsAllSlugs(t, got, 3, w3, w3dlc, halo)
		if got[2] != halo {
			t.Errorf("got %v, want halo (description match) third", got)
		}
	})
	t.Run("query behavior cases", func(t *testing.T) {
		cases := []struct {
			query string
			want  []string
		}{
			{"?q=projekt&sort=alpha_asc", []string{cyber, w3}},
			{"?q=witcher&sort=price_asc", []string{w3dlc, w3, halo}},
			{"?q=witcher&platform=Steam&in_stock=true", []string{w3}},
		}
		for _, tc := range cases {
			if got := slugs(e.list(tc.query).Products); !slices.Equal(got, tc.want) {
				t.Errorf("%s: got %v, want %v", tc.query, got, tc.want)
			}
		}
	})
	t.Run("relevance pages with the integer rank cursor", func(t *testing.T) {
		one := slugs(e.list("?q=witcher").Products)
		if got := e.all("?q=witcher&per_page=1"); !slices.Equal(got, one) {
			t.Errorf("paged = %v, want %v", got, one)
		}
	})
	t.Run("blank and SQL-ish queries", func(t *testing.T) {
		if got := e.list("?q=++++").Products; len(got) != 6 {
			t.Errorf("got %d products, want the whole catalogue", len(got))
		}
		e.list("?q=" + url.QueryEscape("'; DROP TABLE products--"))
		if got := e.list("").Products; len(got) != 6 {
			t.Errorf("catalogue has %d products after the query, want 6", len(got))
		}
	})
}

func TestListTypoFallback(t *testing.T) {
	e := newEnv(t, catalogue...)

	got := e.list("?q=witchre")
	assertContainsAllSlugs(t, slugs(got.Products), 2, w3, w3dlc)
	if got.HasMore || got.NextCursor != nil {
		t.Error("the fallback page must have hasMore false and no cursor")
	}
	// The fallback ignores sort.
	if s := slugs(e.list("?q=witchre&sort=price_desc").Products); len(s) != 2 {
		t.Errorf("witchre with sort = %v, want 2 products", s)
	}
	// It keeps the filters.
	if s := slugs(e.list("?q=witchre&type=dlc").Products); !slices.Equal(s, []string{w3dlc}) {
		t.Errorf("witchre&type=dlc = %v", s)
	}
	// Full-text matches are kept when the fallback finds no more.
	if s := slugs(e.list("?q=projekt&sort=alpha_asc").Products); !slices.Equal(s, []string{cyber, w3}) {
		t.Errorf("projekt = %v", s)
	}
}

func TestListLongQueryIsTruncated(t *testing.T) {
	e := newEnv(t, catalogue...)
	// 7 + 195 spaces + 10 letters = 212 characters. Cut at 200, the tail word
	// is gone and the search is just "witcher".
	q := "witcher" + strings.Repeat(" ", 195) + "zzzzzzzzzz"
	if got := e.list("?q=" + url.QueryEscape(q)).Products; len(got) != 3 {
		t.Errorf("got %v, want the 3 witcher matches", slugs(got))
	}
	// Thousands of characters still answer 200 (edge case 2.4).
	e.list("?q=" + strings.Repeat("a", 5000))
}

func TestListCursorMustMatchTheRequest(t *testing.T) {
	e := newEnv(t, catalogue...)
	page := e.list("?per_page=2&type=game,dlc")
	if page.NextCursor == nil {
		t.Fatal("want a cursor")
	}
	c := url.QueryEscape(*page.NextCursor)

	tests := []struct{ name, query string }{
		{"other filters", "?per_page=2&type=game&cursor=" + c},
		{"other sort", "?per_page=2&type=game,dlc&sort=price_asc&cursor=" + c},
		{"other q", "?per_page=2&type=game,dlc&q=witcher&cursor=" + c},
		{"other genre", "?per_page=2&type=game,dlc&genre=rpg&cursor=" + c},
		{"garbage", "?cursor=not-a-cursor"},
		{"bad json", "?cursor=" + url.QueryEscape("e30")}, // "{}"
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			e.wantError("/api/products"+tt.query, http.StatusBadRequest, httpserver.CodeValidationFailed)
		})
	}
	// Same filters in another order is the same search.
	if code := e.get("/api/products?type=dlc,game&per_page=2&cursor="+c, nil); code != http.StatusOK {
		t.Errorf("same filters, other order: status %d, want 200", code)
	}
}

func TestListRejectsMalformedInput(t *testing.T) {
	e := newEnv(t, catalogue...)
	ids51 := make([]string, 51)
	for i := range ids51 {
		ids51[i] = id(100 + i)
	}
	for _, q := range []string{
		"?min_price=abc", "?max_price=1.5", "?min_price=-1",
		"?per_page=abc", "?per_page=0",
		"?ids=" + strings.Join(ids51, ","), "?ids=not-a-uuid",
	} {
		t.Run(q[:min(len(q), 30)], func(t *testing.T) {
			e.wantError("/api/products"+q, http.StatusBadRequest, httpserver.CodeValidationFailed)
		})
	}
	// per_page above 100 is lowered, not refused.
	if got := e.list("?per_page=1000").Products; len(got) != 6 {
		t.Errorf("per_page=1000 gave %d products", len(got))
	}
}

func TestListPerPageDefaultsTo24AndCapsAt100(t *testing.T) {
	many := make([]product, 130)
	for i := range many {
		many[i] = product{n: 1000 + i, slug: fmt.Sprintf("bulk-%03d", i), title: fmt.Sprintf("Bulk %03d", i),
			typ: "game", platform: "Other", region: "GLOBAL", price: int64(100 + i), age: time.Duration(i) * time.Minute}
	}
	e := newEnv(t, many...)
	if got := e.list(""); len(got.Products) != 24 || !got.HasMore {
		t.Errorf("default page: %d products, hasMore %v; want 24, true", len(got.Products), got.HasMore)
	}
	if got := e.list("?per_page=500"); len(got.Products) != 100 || !got.HasMore {
		t.Errorf("per_page=500: %d products, want 100", len(got.Products))
	}
	if got := e.all("?per_page=24"); len(got) != 130 {
		t.Errorf("walked %d products, want 130", len(got))
	}
}

func TestListIDsReturnsEveryMatchWithoutPaging(t *testing.T) {
	many := make([]product, 30)
	ids := make([]string, 0, 32)
	for i := range many {
		many[i] = product{n: 2000 + i, slug: fmt.Sprintf("cart-%02d", i), title: fmt.Sprintf("Cart %02d", i),
			typ: "game", platform: "Steam", region: "GLOBAL", price: 100}
		ids = append(ids, id(2000+i))
	}
	inactive := product{n: 3000, slug: "gone", title: "Gone", typ: "game", platform: "Steam", region: "GLOBAL", price: 1, inactive: true}
	e := newEnv(t, append(many, inactive)...)
	ids = append(ids, id(3000), id(4000)) // inactive, unknown

	got := e.list("?per_page=2&cursor=ignored&ids=" + strings.Join(ids, ","))
	if len(got.Products) != 30 {
		t.Errorf("got %d products, want 30", len(got.Products))
	}
	if got.HasMore || got.NextCursor != nil {
		t.Errorf("hasMore = %v, cursor = %v; want false, null", got.HasMore, got.NextCursor)
	}
	for _, p := range got.Products {
		if p.Slug == "gone" {
			t.Error("an inactive product came back")
		}
	}
}

// ---------------------------------------------------------------------------
// GET /api/products/autocomplete
// ---------------------------------------------------------------------------

type suggestion struct {
	Slug       string `json:"slug"`
	Title      string `json:"title"`
	CoverURL   string `json:"coverUrl"`
	PriceCents int64  `json:"priceCents"`
}

func (e *env) suggest(q string) []suggestion {
	e.t.Helper()
	var out struct {
		Suggestions []suggestion `json:"suggestions"`
	}
	if code := e.get("/api/products/autocomplete?q="+url.QueryEscape(q), &out); code != http.StatusOK {
		e.t.Fatalf("autocomplete %q: status %d", q, code)
	}
	if out.Suggestions == nil {
		e.t.Fatalf("autocomplete %q: suggestions is null, want an array", q)
	}
	return out.Suggestions
}

func TestAutocomplete(t *testing.T) {
	e := newEnv(t, catalogue...)

	got := e.suggest("witch")
	if len(got) != 2 {
		t.Fatalf("witch = %+v, want the two active Witcher titles", got)
	}
	// Equal similarity: the better seller first.
	want := suggestion{Slug: w3, Title: "The Witcher 3: Wild Hunt", CoverURL: coverBase + "/covers/" + w3 + ".png", PriceCents: 1999}
	if got[0] != want || got[1].Slug != w3dlc {
		t.Errorf("got %+v, want %+v then %s", got, want, w3dlc)
	}
	if got := e.suggest("cyberpnk"); len(got) != 1 || got[0].Slug != cyber {
		t.Errorf("typo cyberpnk = %+v", got)
	}
	for _, q := range []string{"", "w", "  w  "} {
		if got := e.suggest(q); len(got) != 0 {
			t.Errorf("q %q gave %+v, want none", q, got)
		}
	}
	e.suggest(strings.Repeat("witcher ", 1000)) // truncated, still 200
}

func TestAutocompleteReturnsAtMostFive(t *testing.T) {
	many := make([]product, 7)
	for i := range many {
		many[i] = product{n: 500 + i, slug: fmt.Sprintf("dragon-%d", i), title: fmt.Sprintf("Dragon Saga %d", i),
			typ: "game", platform: "Steam", region: "GLOBAL", price: 100, sold: i}
	}
	e := newEnv(t, many...)
	if got := e.suggest("dragon"); len(got) != 5 || got[0].Slug != "dragon-6" {
		t.Errorf("got %+v, want 5, best seller first", got)
	}
}

// ---------------------------------------------------------------------------
// GET /api/products/{slug}
// ---------------------------------------------------------------------------

func (e *env) getDetailMap(t *testing.T, slug string) map[string]any {
	t.Helper()
	var out struct {
		Product map[string]any `json:"product"`
	}
	if code := e.get("/api/products/"+slug, &out); code != http.StatusOK {
		t.Fatalf("GET /api/products/%s: status %d", slug, code)
	}
	return out.Product
}

func assertDetailFields(t *testing.T, got, want map[string]any) {
	t.Helper()
	for k, v := range want {
		if actual, ok := got[k]; !ok || fmt.Sprint(actual) != fmt.Sprint(v) {
			t.Errorf("%s = %v, want %v", k, actual, v)
		}
	}
	if len(got) != len(want) {
		t.Errorf("product has %d fields, want %d: %v", len(got), len(want), got)
	}
}

func TestDetail(t *testing.T) {
	e := newEnv(t, catalogue...)

	assertDetailFields(t, e.getDetailMap(t, w3), map[string]any{
		"id": id(1), "slug": w3, "title": "The Witcher 3: Wild Hunt", "productType": "game",
		"platform": "Steam", "region": "GLOBAL", "coverUrl": coverBase + "/covers/" + w3 + ".png",
		"priceCents": 1999.0, "originalPriceCents": 3999.0, "availableCount": 12.0,
		"publisher": "CD PROJEKT RED", "developer": "CD PROJEKT RED", "releaseDate": "2015-05-19",
		"description":     "Open world role-playing game.",
		"activationSteps": []any{"Open the store", "Redeem the key"},
		"genres":          []any{"adventure", "rpg"},
	})

	// Missing optional fields are null, not absent.
	dlc := e.getDetailMap(t, w3dlc)
	for _, k := range []string{"publisher", "developer", "releaseDate", "description", "originalPriceCents"} {
		if v, ok := dlc[k]; !ok || v != nil {
			t.Errorf("%s = %v (present %v), want null", k, v, ok)
		}
	}

	// A product with no genres gives an empty list, not null.
	gift := e.getDetailMap(t, card)
	if g, ok := gift["genres"].([]any); !ok || len(g) != 0 {
		t.Errorf("genres = %v, want []", gift["genres"])
	}
}

func TestDetailNotFound(t *testing.T) {
	e := newEnv(t, catalogue...)
	for _, slug := range []string{hidden, "never-existed", "UPPER", "a%20b"} {
		e.wantError("/api/products/"+slug, http.StatusNotFound, catalog.CodeProductNotFound)
	}
}

// The API's genre list and the database CHECK must be the same list: a value
// only the API knew would be accepted and then match nothing.
func TestGenresMatchTheDatabase(t *testing.T) {
	e := newEnv(t)
	var def string
	err := e.pool.QueryRow(context.Background(),
		`SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'products_genres_check'`).Scan(&def)
	if err != nil {
		t.Fatal(err)
	}
	var inDB []string
	for _, part := range strings.Split(def, "'")[1:] {
		if part != "" && !strings.ContainsAny(part, ",[]():") {
			inDB = append(inDB, part)
		}
	}
	slices.Sort(inDB)
	want := slices.Sorted(slices.Values(catalog.Genres))
	if !slices.Equal(inDB, want) {
		t.Errorf("database genres = %v, API genres = %v", inDB, want)
	}
}

func TestCatalog_CacheControlHeaders(t *testing.T) {
	t.Parallel()
	e := newEnv(t, catalogue...)
	for _, path := range []string{"/api/products", "/api/products/autocomplete?q=witch", "/api/products/" + w3} {
		rec := httptest.NewRecorder()
		e.handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("%s: status = %d", path, rec.Code)
		}
		if got := rec.Header().Get("Cache-Control"); got != "public, max-age=30" {
			t.Errorf("%s: Cache-Control = %q, want public, max-age=30", path, got)
		}
	}
}
