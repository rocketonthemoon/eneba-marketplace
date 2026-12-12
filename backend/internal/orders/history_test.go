package orders_test

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/orders"
)

// ---------------------------------------------------------------------------
// Helpers: buyers, completed orders, GET requests.
// ---------------------------------------------------------------------------

// buyer is a signed-in user.
type buyer struct {
	id     string
	cookie *http.Cookie
}

func (e *env) buyer(name string) buyer {
	e.t.Helper()
	b := buyer{cookie: e.signIn(name)}
	if err := e.pool.QueryRow(context.Background(),
		`SELECT id FROM users WHERE email = $1`, name+"@example.com").Scan(&b.id); err != nil {
		e.t.Fatal(err)
	}
	return b
}

// buy checks out the lines for b and pays, so the order is COMPLETED.
func (e *env) buy(b buyer, lines ...line) order {
	e.t.Helper()
	o := e.pending(b, lines...)
	e.mustWebhook("evt_paid_"+o.id, "checkout.session.completed", o.paid(o.total, "eur"))
	if s := e.orderState(o.id).status; s != "COMPLETED" {
		e.t.Fatalf("order status = %s, want COMPLETED", s)
	}
	return o
}

// pending checks out the lines for b without paying.
func (e *env) pending(b buyer, lines ...line) order {
	e.t.Helper()
	res := e.checkout(b.cookie, newKey(), body(true, lines...))
	if res.code != http.StatusCreated {
		e.t.Fatalf("checkout = %d %s", res.code, res.body)
	}
	o := order{id: res.json(e.t)["orderId"].(string)}
	if err := e.pool.QueryRow(context.Background(),
		`SELECT provider_checkout_id, total_cents FROM orders WHERE id = $1`, o.id).Scan(&o.sessionID, &o.total); err != nil {
		e.t.Fatal(err)
	}
	return o
}

// insertOrder writes a bare order row for b, for paging tests.
func (e *env) insertOrder(b buyer, created time.Time, status string, totalCents int64) string {
	e.t.Helper()
	id := uuid.NewString()
	reason := any(nil)
	if status == "NEEDS_FULFILLMENT" {
		reason = "NO_KEYS"
	}
	e.exec(`
		INSERT INTO orders (id, order_number, user_id, idempotency_key, request_hash, total_cents, status,
		                    status_reason, provider, expires_at, waiver_accepted_at, waiver_version, created_at)
		VALUES ($1, $7, $2, $8, 'h', $3, $4, $5, 'mock',
		        $6::timestamptz + interval '15 minutes', $6, 'eu-digital-waiver-v1', $6)`,
		id, b.id, totalCents, status, reason, created, "EM-261201-"+strings.ToUpper(id[:6]), id)
	return id
}

func (e *env) get(b *buyer, path string) response {
	e.t.Helper()
	req := httptest.NewRequest(http.MethodGet, path, nil)
	if b != nil {
		req.AddCookie(b.cookie)
	}
	return e.serve(req)
}

type summary struct {
	ID          string `json:"id"`
	OrderNumber string `json:"orderNumber"`
	Status      string `json:"status"`
	TotalCents  int64  `json:"totalCents"`
	ItemCount   int    `json:"itemCount"`
	CreatedAt   string `json:"createdAt"`
}

type page struct {
	Orders     []summary `json:"orders"`
	NextCursor *string   `json:"nextCursor"`
	HasMore    bool      `json:"hasMore"`
}

func (e *env) list(b buyer, query string) page {
	e.t.Helper()
	res := e.get(&b, "/api/orders"+query)
	if res.code != http.StatusOK {
		e.t.Fatalf("GET /api/orders%s = %d %s", query, res.code, res.body)
	}
	var p page
	if err := json.Unmarshal(res.body, &p); err != nil {
		e.t.Fatal(err)
	}
	return p
}

// ---------------------------------------------------------------------------
// GET /api/orders (US-5.1).
// ---------------------------------------------------------------------------

func assertSummaryState(t *testing.T, got summary, wantStatus string, wantTotal int64, wantItems int) {
	t.Helper()
	if got.Status != wantStatus || got.ItemCount != wantItems {
		t.Errorf("summary = %+v, want %s with %d items", got, wantStatus, wantItems)
	}
	if wantTotal > 0 && got.TotalCents != wantTotal {
		t.Errorf("totalCents = %d, want %d", got.TotalCents, wantTotal)
	}
}

func assertRFC3339UTC(t *testing.T, ts string) {
	t.Helper()
	if _, err := time.Parse(time.RFC3339Nano, ts); err != nil || !strings.HasSuffix(ts, "Z") {
		t.Errorf("createdAt = %q, want an RFC 3339 UTC time", ts)
	}
}

func TestOrders_ListsOnlyMyOrdersNewestFirst(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 5)
	e.product(2, 500, 5)
	alice, bob := e.buyer("alice"), e.buyer("bob")

	first := e.buy(alice, line{productID(1), 2, 1999}, line{productID(2), 1, 500})
	second := e.pending(alice, line{productID(2), 3, 500})
	e.buy(bob, line{productID(1), 1, 1999})
	e.exec(`UPDATE orders SET created_at = now() - interval '1 hour' WHERE id = $1`, first.id)

	p := e.list(alice, "")
	if len(p.Orders) != 2 {
		t.Fatalf("page = %+v, want alice's 2 orders", p)
	}
	if p.HasMore || p.NextCursor != nil {
		t.Fatalf("page = %+v, want no more pages", p)
	}
	if p.Orders[0].ID != second.id || p.Orders[1].ID != first.id {
		t.Errorf("order = %s, %s; want newest first (%s, %s)", p.Orders[0].ID, p.Orders[1].ID, second.id, first.id)
	}
	assertSummaryState(t, p.Orders[1], "COMPLETED", 2*1999+500, 3)
	assertSummaryState(t, p.Orders[0], "PENDING", 0, 3)

	var number string
	if err := e.pool.QueryRow(context.Background(), `SELECT order_number FROM orders WHERE id = $1`, first.id).Scan(&number); err != nil {
		t.Fatal(err)
	}
	if p.Orders[1].OrderNumber != number {
		t.Errorf("orderNumber = %q, want %q", p.Orders[1].OrderNumber, number)
	}
	assertRFC3339UTC(t, p.Orders[1].CreatedAt)

	empty := e.list(e.buyer("carol"), "")
	if empty.Orders == nil || len(empty.Orders) != 0 {
		t.Errorf("a buyer with no orders got %+v, want an empty list (not null)", empty)
	}
}

func (e *env) seedTiedOrderSequence(b buyer) []string {
	e.t.Helper()
	base := time.Date(2026, 12, 1, 10, 0, 0, 0, time.UTC)
	tie := base.Add(2 * time.Minute)
	same := []string{e.insertOrder(b, tie, "EXPIRED", 100), e.insertOrder(b, tie, "PENDING", 200)}
	if same[0] < same[1] {
		same[0], same[1] = same[1], same[0] // the tie is broken by id, descending
	}
	var want []string
	for i := 4; i >= 1; i-- {
		if i == 2 {
			want = append(want, same...)
			continue
		}
		want = append(want, e.insertOrder(b, base.Add(time.Duration(i)*time.Minute), "COMPLETED", int64(i)))
	}
	return want
}

func (e *env) collectPagedOrderIDs(b buyer) []string {
	e.t.Helper()
	var got []string
	cursor := ""
	for range 10 {
		q := "?per_page=2"
		if cursor != "" {
			q += "&cursor=" + url.QueryEscape(cursor)
		}
		p := e.list(b, q)
		for _, o := range p.Orders {
			got = append(got, o.ID)
		}
		if !p.HasMore {
			if p.NextCursor != nil {
				e.t.Errorf("last page has nextCursor %q", *p.NextCursor)
			}
			return got
		}
		if p.NextCursor == nil || len(p.Orders) != 2 {
			e.t.Fatalf("page = %+v, want 2 orders and a cursor", p)
		}
		cursor = *p.NextCursor
	}
	e.t.Fatal("pagination did not terminate within 10 pages")
	return nil
}

func TestOrders_PagesWithACursor(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	alice := e.buyer("alice")
	want := e.seedTiedOrderSequence(alice)
	got := e.collectPagedOrderIDs(alice)
	if fmt.Sprint(got) != fmt.Sprint(want) {
		t.Errorf("paged ids =\n%v\nwant\n%v", got, want)
	}
	if p := e.list(alice, ""); len(p.Orders) != 5 {
		t.Errorf("default page has %d orders, want all 5 (default per_page 20)", len(p.Orders))
	}
	if p := e.list(alice, "?per_page=500"); len(p.Orders) != 5 {
		t.Errorf("per_page=500 gave %d orders, want 5 (capped, not refused)", len(p.Orders))
	}
}

func TestOrders_DefaultAndMaximumPageSize(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	alice := e.buyer("alice")
	base := time.Date(2026, 12, 1, 10, 0, 0, 0, time.UTC)
	for i := range 55 {
		e.insertOrder(alice, base.Add(time.Duration(i)*time.Second), "EXPIRED", 1)
	}
	if p := e.list(alice, ""); len(p.Orders) != 20 || !p.HasMore {
		t.Errorf("default page: %d orders, hasMore %v; want 20 and more", len(p.Orders), p.HasMore)
	}
	if p := e.list(alice, "?per_page=500"); len(p.Orders) != 50 || !p.HasMore {
		t.Errorf("per_page=500: %d orders, hasMore %v; want 50 (the maximum) and more", len(p.Orders), p.HasMore)
	}
}

func TestOrders_RejectsBadQueries(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	alice := e.buyer("alice")
	for _, q := range []string{
		"?per_page=0", "?per_page=-1", "?per_page=abc", "?per_page=1.5",
		"?cursor=not-a-cursor", "?cursor=" + strings.Repeat("A", 5000),
		"?cursor=eyJ9", // "{}" with no position
	} {
		res := e.get(&alice, "/api/orders"+q)
		if res.code != http.StatusBadRequest || res.errorCode(t) != "VALIDATION_FAILED" {
			t.Errorf("%s: %d %s, want 400 VALIDATION_FAILED", q, res.code, res.body)
		}
	}
}

func TestOrders_RequireSignIn(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	for _, path := range []string{"/api/orders", "/api/orders/" + uuid.NewString()} {
		if res := e.get(nil, path); res.code != http.StatusUnauthorized {
			t.Errorf("GET %s signed out = %d, want 401", path, res.code)
		}
	}
	req := httptest.NewRequest(http.MethodPost, "/api/orders/"+uuid.NewString()+"/keys/reveal",
		strings.NewReader(`{"orderItemId":"`+uuid.NewString()+`"}`))
	req.Header.Set("Origin", origin)
	if res := e.serve(req); res.code != http.StatusUnauthorized {
		t.Errorf("reveal signed out = %d, want 401", res.code)
	}
}

// ---------------------------------------------------------------------------
// GET /api/orders/:id (orders.md §6).
// ---------------------------------------------------------------------------

type orderItemProduct struct {
	ID       string `json:"id"`
	Slug     string `json:"slug"`
	Title    string `json:"title"`
	Platform string `json:"platform"`
	CoverURL string `json:"coverUrl"`
}

type orderItemDetail struct {
	ID             string           `json:"id"`
	Product        orderItemProduct `json:"product"`
	Quantity       int              `json:"quantity"`
	UnitPriceCents int64            `json:"unitPriceCents"`
	Revealed       bool             `json:"revealed"`
}

type orderDetail struct {
	ID          string            `json:"id"`
	OrderNumber string            `json:"orderNumber"`
	Status      string            `json:"status"`
	TotalCents  int64             `json:"totalCents"`
	Currency    string            `json:"currency"`
	CreatedAt   string            `json:"createdAt"`
	CompletedAt *string           `json:"completedAt"`
	Items       []orderItemDetail `json:"items"`
}

type orderBody struct {
	Order orderDetail `json:"order"`
}

func (e *env) order(b buyer, id string) orderBody {
	e.t.Helper()
	res := e.get(&b, "/api/orders/"+id)
	if res.code != http.StatusOK {
		e.t.Fatalf("GET /api/orders/%s = %d %s", id, res.code, res.body)
	}
	if strings.Contains(string(res.body), "KEY-") {
		e.t.Errorf("order response holds a key code: %s", res.body)
	}
	if cc := res.header.Get("Cache-Control"); cc != "no-store" {
		e.t.Errorf("Cache-Control = %q, want no-store", cc)
	}
	var o orderBody
	if err := json.Unmarshal(res.body, &o); err != nil {
		e.t.Fatal(err)
	}
	return o
}

// itemID returns the id of o's line for product n.
func (e *env) itemID(orderID string, n int) string {
	e.t.Helper()
	var id string
	if err := e.pool.QueryRow(context.Background(),
		`SELECT id FROM order_items WHERE order_id = $1 AND product_id = $2`, orderID, productID(n)).Scan(&id); err != nil {
		e.t.Fatal(err)
	}
	return id
}

func assertCompletedOrderHeader(t *testing.T, got orderDetail, wantID string, wantTotal int64) {
	t.Helper()
	if got.ID != wantID || got.Status != "COMPLETED" {
		t.Errorf("order id/status = %+v", got)
	}
	if got.TotalCents != wantTotal || got.Currency != "EUR" {
		t.Errorf("order money = %d %s, want %d EUR", got.TotalCents, got.Currency, wantTotal)
	}
	if got.CompletedAt == nil || got.CreatedAt == "" {
		t.Errorf("order timestamps = %+v", got)
	}
	if !strings.HasPrefix(got.OrderNumber, "EM-") {
		t.Errorf("orderNumber = %q", got.OrderNumber)
	}
}

func assertProductOneLine(t *testing.T, one orderItemDetail, wantItemID string) {
	t.Helper()
	if one.ID != wantItemID || one.Revealed {
		t.Errorf("line id/revealed = %+v", one)
	}
	if one.Quantity != 2 || one.UnitPriceCents != 1999 {
		t.Errorf("line qty/price = %+v", one)
	}
	wantProd := orderItemProduct{
		ID:       productID(1),
		Slug:     "p-1",
		Title:    "Product 1",
		Platform: "Steam",
		CoverURL: coverBase + "/covers/p.png",
	}
	if one.Product != wantProd {
		t.Errorf("line product = %+v, want %+v", one.Product, wantProd)
	}
}

func TestOrder_ShowsOneOrderWithoutCodes(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 3)
	e.product(2, 500, 3)
	alice := e.buyer("alice")
	o := e.buy(alice, line{productID(1), 2, 1999}, line{productID(2), 1, 500})
	e.exec(`UPDATE products SET is_active = false WHERE id = $1`, productID(2)) // still shown

	got := e.order(alice, o.id).Order
	assertCompletedOrderHeader(t, got, o.id, 4498)
	if len(got.Items) != 2 {
		t.Fatalf("items = %+v, want 2 lines", got.Items)
	}
	lines := map[string]orderItemDetail{}
	for _, it := range got.Items {
		lines[it.Product.ID] = it
	}
	one := lines[productID(1)]
	assertProductOneLine(t, one, e.itemID(o.id, 1))
	if _, ok := lines[productID(2)]; !ok {
		t.Errorf("line for the deactivated product is missing")
	}

	if res := e.reveal(alice, o.id, one.ID); res.code != http.StatusOK {
		t.Fatalf("reveal = %d %s", res.code, res.body)
	}
	for _, it := range e.order(alice, o.id).Order.Items {
		if want := it.ID == one.ID; it.Revealed != want {
			t.Errorf("line %s revealed = %v, want %v", it.Product.ID, it.Revealed, want)
		}
	}

	pend := e.pending(alice, line{productID(1), 1, 1999})
	if p := e.order(alice, pend.id).Order; p.Status != "PENDING" || p.CompletedAt != nil {
		t.Errorf("pending order = %+v, want PENDING without completedAt", p)
	}
}

func TestOrder_NotFound(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 2)
	alice, mallory := e.buyer("alice"), e.buyer("mallory")
	o := e.buy(alice, line{productID(1), 1, 1999})
	for name, tc := range map[string]struct {
		who  buyer
		path string
	}{
		"someone else's order (IDOR)": {mallory, "/api/orders/" + o.id},
		"unknown id":                  {alice, "/api/orders/" + uuid.NewString()},
		"malformed id":                {alice, "/api/orders/not-a-uuid"},
	} {
		res := e.get(&tc.who, tc.path)
		if res.code != http.StatusNotFound || res.errorCode(t) != "ORDER_NOT_FOUND" {
			t.Errorf("%s: %d %s, want 404 ORDER_NOT_FOUND", name, res.code, res.body)
		}
	}
}

func TestOrder_RateLimitedPerUser(t *testing.T) {
	t.Parallel()
	fixedNow := func() time.Time { return time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC) }
	e := newEnvWithClock(t, fixedNow)
	alice := e.buyer("alice")
	path := "/api/orders/" + uuid.NewString()
	for i := range 120 {
		if res := e.get(&alice, path); res.code != http.StatusNotFound {
			t.Fatalf("request %d: %d, want 404 (not limited before 120 a minute)", i+1, res.code)
		}
	}
	if res := e.get(&alice, path); res.code != http.StatusTooManyRequests || res.header.Get("Retry-After") == "" {
		t.Errorf("121st request: %d, Retry-After %q; want 429 with Retry-After", res.code, res.header.Get("Retry-After"))
	}
	bob := e.buyer("bob")
	if res := e.get(&bob, path); res.code != http.StatusNotFound {
		t.Errorf("another user: %d, want 404 (not limited)", res.code)
	}
}

func TestNew_RefusesMissingDependencies(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	ok := orders.Config{Provider: e.provider, Vault: e.vault, CoverURL: func(k string) string { return k }}
	for name, change := range map[string]func(*orders.Config){
		"no provider":  func(c *orders.Config) { c.Provider = nil },
		"no vault":     func(c *orders.Config) { c.Vault = nil },
		"no cover URL": func(c *orders.Config) { c.CoverURL = nil },
	} {
		cfg := ok
		change(&cfg)
		if _, err := orders.New(e.pool, cfg); err == nil {
			t.Errorf("%s: New succeeded, want an error", name)
		}
	}
	if _, err := orders.New(e.pool, ok); err != nil {
		t.Errorf("complete config: %v", err)
	}
}
