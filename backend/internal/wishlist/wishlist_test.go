package wishlist_test

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/auth"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/catalog"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database/dbtest"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/wishlist"
)

func TestMain(m *testing.M) { dbtest.Main(m) }

const origin = "http://localhost:5173"

func productID(n int) string { return fmt.Sprintf("00000000-0000-0000-0000-%012d", n) }

// ---------------------------------------------------------------------------
// Test environment: real auth middleware, real catalog, real database.
// ---------------------------------------------------------------------------

type env struct {
	t       *testing.T
	pool    *pgxpool.Pool
	handler http.Handler
}

func newEnv(t *testing.T) *env {
	t.Helper()
	ctx := context.Background()
	pool, err := database.Open(ctx, dbtest.NewDatabase(t))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))

	authSvc, err := auth.New(pool, auth.Config{
		ClientID: "id", ClientSecret: "secret", CallbackURL: origin + "/api/auth/google/callback",
		StateSecret: bytes.Repeat([]byte{3}, 32), Logger: logger,
	})
	if err != nil {
		t.Fatal(err)
	}
	products, err := catalog.New(pool, catalog.Config{CoverBaseURL: "https://covers.example.com", Logger: logger})
	if err != nil {
		t.Fatal(err)
	}
	svc := wishlist.New(pool, products, logger)

	rt := httpserver.NewRouter()
	svc.Register(rt, func(h http.Handler) http.Handler { return authSvc.Authenticate(auth.RequireUser(h)) })
	return &env{t: t, pool: pool, handler: httpserver.NewHandler(httpserver.Options{
		FrontendOrigin: origin, RateLimitPerMinute: 100000, Logger: logger,
	}, rt)}
}

func (e *env) exec(sql string, args ...any) {
	e.t.Helper()
	if _, err := e.pool.Exec(context.Background(), sql, args...); err != nil {
		e.t.Fatalf("%s: %v", sql, err)
	}
}

// products inserts active products from..to (inclusive), in stock.
func (e *env) products(from, to int) {
	e.t.Helper()
	e.exec(`
		INSERT INTO products (id, slug, title, product_type, platform, region, cover_key, price_cents, available_count)
		SELECT ('00000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'p-' || g, 'Product ' || g,
		       'game', 'Steam', 'GLOBAL', 'covers/p-' || g || '.png', 1000 + g, 5
		FROM generate_series($1::int, $2::int) g`, from, to)
}

// signIn creates a user with a live session and returns its cookie.
func (e *env) signIn(name string) *http.Cookie {
	e.t.Helper()
	var userID string
	if err := e.pool.QueryRow(context.Background(),
		`INSERT INTO users (id, email) VALUES (gen_random_uuid(), $1) RETURNING id`, name+"@example.com").Scan(&userID); err != nil {
		e.t.Fatal(err)
	}
	value := "session-cookie-" + name
	sum := sha256.Sum256([]byte(value)) // the auth package stores only this hash
	e.exec(`INSERT INTO sessions (id, user_id, session_version, expires_at) VALUES ($1, $2, 1, now() + interval '1 day')`,
		hex.EncodeToString(sum[:]), userID)
	return &http.Cookie{Name: auth.SessionCookieName, Value: value}
}

type response struct {
	code int
	body []byte
}

func (e *env) do(method, path, body string, cookie *http.Cookie) response {
	e.t.Helper()
	var r io.Reader
	if body != "" {
		r = strings.NewReader(body)
	}
	req := httptest.NewRequest(method, path, r)
	if method != http.MethodGet {
		req.Header.Set("Origin", origin)
	}
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	if cookie != nil {
		req.AddCookie(cookie)
	}
	rec := httptest.NewRecorder()
	e.handler.ServeHTTP(rec, req)
	return response{rec.Code, rec.Body.Bytes()}
}

func (e *env) add(c *http.Cookie, id string) response {
	e.t.Helper()
	return e.do(http.MethodPost, "/api/wishlist", `{"productId":"`+id+`"}`, c)
}

func (e *env) remove(c *http.Cookie, id string) response {
	e.t.Helper()
	return e.do(http.MethodDelete, "/api/wishlist/"+id, "", c)
}

type item struct {
	Product struct {
		ID             string `json:"id"`
		Slug           string `json:"slug"`
		CoverURL       string `json:"coverUrl"`
		PriceCents     int64  `json:"priceCents"`
		AvailableCount int    `json:"availableCount"`
	} `json:"product"`
	AddedAt string `json:"addedAt"`
}

func (e *env) list(c *http.Cookie) []string {
	e.t.Helper()
	items := e.items(c)
	ids := make([]string, len(items))
	for i, it := range items {
		ids[i] = it.Product.ID
	}
	return ids
}

func (e *env) items(c *http.Cookie) []item {
	e.t.Helper()
	res := e.do(http.MethodGet, "/api/wishlist", "", c)
	if res.code != http.StatusOK {
		e.t.Fatalf("GET /api/wishlist = %d %s", res.code, res.body)
	}
	var out struct {
		Items []item `json:"items"`
	}
	if err := json.Unmarshal(res.body, &out); err != nil || out.Items == nil {
		e.t.Fatalf("GET /api/wishlist body %s: %v (items must be an array)", res.body, err)
	}
	return out.Items
}

func errorCode(t *testing.T, res response) (string, map[string]any) {
	t.Helper()
	var out struct {
		Error struct {
			Code    string         `json:"code"`
			Details map[string]any `json:"details"`
		} `json:"error"`
	}
	if err := json.Unmarshal(res.body, &out); err != nil {
		t.Fatalf("error body %s: %v", res.body, err)
	}
	return out.Error.Code, out.Error.Details
}

func want(t *testing.T, res response, status int, code string) map[string]any {
	t.Helper()
	got, details := errorCode(t, res)
	if res.code != status || got != code {
		t.Errorf("got %d %q, want %d %q (%s)", res.code, got, status, code, res.body)
	}
	return details
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

func TestSignedOutGets401(t *testing.T) {
	e := newEnv(t)
	e.products(1, 1)
	want(t, e.do(http.MethodGet, "/api/wishlist", "", nil), http.StatusUnauthorized, auth.CodeUnauthenticated)
	want(t, e.add(nil, productID(1)), http.StatusUnauthorized, auth.CodeUnauthenticated)
	want(t, e.remove(nil, productID(1)), http.StatusUnauthorized, auth.CodeUnauthenticated)
	bad := &http.Cookie{Name: auth.SessionCookieName, Value: "forged"}
	want(t, e.do(http.MethodGet, "/api/wishlist", "", bad), http.StatusUnauthorized, auth.CodeUnauthenticated)
}

func assertWishlistItem(t *testing.T, it item) {
	t.Helper()
	if it.Product.ID != productID(1) || it.Product.Slug != "p-1" {
		t.Errorf("item id/slug = %+v", it)
	}
	if it.Product.PriceCents != 1001 || it.Product.AvailableCount != 5 {
		t.Errorf("item price/stock = %+v", it)
	}
	if it.Product.CoverURL != "https://covers.example.com/covers/p-1.png" || it.AddedAt == "" {
		t.Errorf("item cover/addedAt = %+v", it)
	}
}

func TestAddListRemove(t *testing.T) {
	e := newEnv(t)
	e.products(1, 3)
	c := e.signIn("ada")

	if got := e.list(c); len(got) != 0 {
		t.Fatalf("new wishlist = %v, want empty", got)
	}
	res := e.add(c, productID(1))
	if res.code != http.StatusOK || string(bytes.TrimSpace(res.body)) != `{"productId":"`+productID(1)+`"}` {
		t.Fatalf("add = %d %s", res.code, res.body)
	}

	items := e.items(c)
	if len(items) != 1 {
		t.Fatalf("items = %+v", items)
	}
	assertWishlistItem(t, items[0])

	if res := e.remove(c, productID(1)); res.code != http.StatusNoContent {
		t.Errorf("remove = %d %s", res.code, res.body)
	}
	if got := e.list(c); len(got) != 0 {
		t.Errorf("after remove = %v", got)
	}
	// Removing what isn't there is still 204.
	if res := e.remove(c, productID(2)); res.code != http.StatusNoContent {
		t.Errorf("remove missing = %d", res.code)
	}
}

func TestAddingTwiceIsSafe(t *testing.T) { // edge case 3.1
	e := newEnv(t)
	e.products(1, 1)
	c := e.signIn("ada")
	for range 3 {
		if res := e.add(c, productID(1)); res.code != http.StatusOK {
			t.Fatalf("add = %d %s", res.code, res.body)
		}
	}
	if got := e.list(c); len(got) != 1 {
		t.Errorf("items = %v, want one", got)
	}
}

func TestNewestFirst(t *testing.T) {
	e := newEnv(t)
	e.products(1, 3)
	c := e.signIn("ada")
	for _, n := range []int{2, 1, 3} {
		e.add(c, productID(n))
	}
	got := e.list(c)
	if want := []string{productID(3), productID(1), productID(2)}; strings.Join(got, ",") != strings.Join(want, ",") {
		t.Errorf("order = %v, want %v", got, want)
	}
}

func TestInactiveProductsAreHiddenOutOfStockShown(t *testing.T) { // edge case 3.3, US-3.3
	e := newEnv(t)
	e.products(1, 3)
	c := e.signIn("ada")
	for n := 1; n <= 3; n++ {
		e.add(c, productID(n))
	}
	e.exec(`UPDATE products SET is_active = false WHERE id = $1`, productID(2))
	e.exec(`UPDATE products SET available_count = 0 WHERE id = $1`, productID(3))

	items := e.items(c)
	if len(items) != 2 {
		t.Fatalf("items = %+v, want products 3 and 1", items)
	}
	if items[0].Product.ID != productID(3) || items[1].Product.ID != productID(1) {
		t.Errorf("items order = %+v", items)
	}
	if items[0].Product.AvailableCount != 0 {
		t.Errorf("out-of-stock item count = %d, want 0", items[0].Product.AvailableCount)
	}
}

func TestAddRejectsUnknownInactiveAndMalformed(t *testing.T) {
	e := newEnv(t)
	e.products(1, 2)
	e.exec(`UPDATE products SET is_active = false WHERE id = $1`, productID(2))
	c := e.signIn("ada")

	want(t, e.add(c, productID(2)), http.StatusNotFound, catalog.CodeProductNotFound)
	want(t, e.add(c, productID(99)), http.StatusNotFound, catalog.CodeProductNotFound)

	for _, body := range []string{`{"productId":"nope"}`, `{}`, `{"productId":1}`, `not json`, `{"productId":"` + productID(1) + `"} extra`} {
		want(t, e.do(http.MethodPost, "/api/wishlist", body, c), http.StatusBadRequest, httpserver.CodeValidationFailed)
	}
	d := want(t, e.add(c, "nope"), http.StatusBadRequest, httpserver.CodeValidationFailed)
	// api-conventions.md §2: { "fields": [{ "field": ..., "reason": "format" }] }
	if fmt.Sprint(d["fields"]) != "[map[field:productId reason:format]]" {
		t.Errorf("details = %v, want fields [{productId format}]", d)
	}
	d = want(t, e.remove(c, "nope"), http.StatusBadRequest, httpserver.CodeValidationFailed)
	if fmt.Sprint(d["fields"]) != "[map[field:product_id reason:format]]" {
		t.Errorf("DELETE details = %v, want fields [{product_id format}]", d)
	}
	if got := e.list(c); len(got) != 0 {
		t.Errorf("wishlist = %v, want empty", got)
	}
}

func TestLimitIs100(t *testing.T) {
	e := newEnv(t)
	e.products(1, 101)
	c := e.signIn("ada")
	for n := 1; n <= 100; n++ {
		if res := e.add(c, productID(n)); res.code != http.StatusOK {
			t.Fatalf("add %d = %d %s", n, res.code, res.body)
		}
	}
	d := want(t, e.add(c, productID(101)), http.StatusBadRequest, httpserver.CodeValidationFailed)
	if fmt.Sprint(d["limit"]) != "100" {
		t.Errorf("details = %v, want limit 100", d)
	}
	// Re-adding a saved product is still fine when full.
	if res := e.add(c, productID(50)); res.code != http.StatusOK {
		t.Errorf("re-add when full = %d %s", res.code, res.body)
	}
	// Removing one makes room.
	e.remove(c, productID(1))
	if res := e.add(c, productID(101)); res.code != http.StatusOK {
		t.Errorf("add after remove = %d %s", res.code, res.body)
	}
	if got := e.list(c); len(got) != 100 {
		t.Errorf("wishlist has %d items, want 100", len(got))
	}
}

func countConcurrentWishlistSuccesses(t *testing.T, codes []int) int {
	t.Helper()
	ok := 0
	for _, code := range codes {
		switch code {
		case http.StatusOK:
			ok++
		case http.StatusBadRequest:
		default:
			t.Errorf("unexpected status %d", code)
		}
	}
	return ok
}

func TestLimitHoldsUnderConcurrentAdds(t *testing.T) {
	e := newEnv(t)
	e.products(1, 110)
	c := e.signIn("ada")
	for n := 1; n <= 99; n++ {
		e.add(c, productID(n))
	}
	var wg sync.WaitGroup
	codes := make([]int, 11)
	for i := range codes {
		wg.Go(func() { codes[i] = e.add(c, productID(100+i)).code })
	}
	wg.Wait()
	if ok := countConcurrentWishlistSuccesses(t, codes); ok != 1 {
		t.Errorf("%d concurrent adds succeeded at 99 items, want exactly 1 (codes %v)", ok, codes)
	}
	var n int
	if err := e.pool.QueryRow(context.Background(), `SELECT count(*) FROM wishlists`).Scan(&n); err != nil || n != 100 {
		t.Errorf("rows = %d (%v), want 100", n, err)
	}
}

func TestUsersSeeOnlyTheirOwnWishlist(t *testing.T) {
	e := newEnv(t)
	e.products(1, 2)
	ada, bob := e.signIn("ada"), e.signIn("bob")
	e.add(ada, productID(1))
	e.add(bob, productID(2))

	if got := e.list(ada); len(got) != 1 || got[0] != productID(1) {
		t.Errorf("ada sees %v", got)
	}
	if got := e.list(bob); len(got) != 1 || got[0] != productID(2) {
		t.Errorf("bob sees %v", got)
	}
	// Bob removing ada's product touches only his own list.
	e.remove(bob, productID(1))
	if got := e.list(ada); len(got) != 1 {
		t.Errorf("ada's wishlist changed: %v", got)
	}
}

func TestForeignOriginIsRefused(t *testing.T) {
	e := newEnv(t)
	e.products(1, 1)
	c := e.signIn("ada")
	req := httptest.NewRequest(http.MethodPost, "/api/wishlist", strings.NewReader(`{"productId":"`+productID(1)+`"}`))
	req.Header.Set("Origin", "https://evil.example")
	req.AddCookie(c)
	rec := httptest.NewRecorder()
	e.handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Errorf("cross-site add = %d, want 403", rec.Code)
	}
}
