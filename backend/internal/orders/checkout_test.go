package orders_test

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/auth"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/keyvault"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/orders"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment/mock"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database/dbtest"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
)

func TestMain(m *testing.M) { dbtest.Main(m) }

const (
	origin        = "http://localhost:5173"
	webhookSecret = "test-webhook-secret"
	coverBase     = "https://covers.example.com"
)

var orderNumberPattern = regexp.MustCompile(`^EM-\d{6}-[A-Z2-7]{6}$`)

func productID(n int) string { return fmt.Sprintf("00000000-0000-0000-0000-%012d", n) }

// ---------------------------------------------------------------------------
// Test environment: real auth middleware, mock provider, real database.
// ---------------------------------------------------------------------------

type env struct {
	t        *testing.T
	pool     *pgxpool.Pool
	provider *mock.Provider
	svc      *orders.Service
	vault    *keyvault.Vault
	handler  http.Handler
	logs     *syncBuffer
}

type envSpec struct {
	wrap func(*mock.Provider) payment.PaymentProvider
	now  func() time.Time
}

func newEnv(t *testing.T) *env { t.Helper(); return newEnvSpec(t, envSpec{}) }

func newEnvWithClock(t *testing.T, now func() time.Time) *env {
	t.Helper()
	return newEnvSpec(t, envSpec{now: now})
}

// newEnvWith lets a test put a wrapper around the mock provider the orders
// service talks to (the webhook still verifies with the mock).
func newEnvWith(t *testing.T, wrap func(*mock.Provider) payment.PaymentProvider) *env {
	t.Helper()
	return newEnvSpec(t, envSpec{wrap: wrap})
}

func newEnvSpec(t *testing.T, spec envSpec) *env {
	t.Helper()
	ctx := context.Background()
	pool, err := database.Open(ctx, dbtest.NewDatabase(t))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	logs := &syncBuffer{}
	logger := slog.New(slog.NewJSONHandler(logs, nil))

	authSvc, err := auth.New(pool, auth.Config{
		ClientID: "id", ClientSecret: "secret", CallbackURL: origin + "/api/auth/google/callback",
		StateSecret: bytes.Repeat([]byte{3}, 32), Logger: logger,
	})
	if err != nil {
		t.Fatal(err)
	}
	provider := mock.New(webhookSecret)
	var used payment.PaymentProvider = provider
	if spec.wrap != nil {
		used = spec.wrap(provider)
	}
	vault, err := keyvault.New(keyvault.Config{
		Secret: bytes.Repeat([]byte{7}, 32), HashSecret: bytes.Repeat([]byte{8}, 32), Version: 1,
	})
	if err != nil {
		t.Fatal(err)
	}
	svc, err := orders.New(pool, orders.Config{
		Provider: used, Vault: vault, FrontendOrigin: origin, ProxyTrust: httpserver.ProxyTrust{Hops: 1}, Logger: logger,
		CoverURL: func(key string) string { return coverBase + "/" + key }, Now: spec.now,
	})
	if err != nil {
		t.Fatal(err)
	}

	rt := httpserver.NewRouter()
	guard := func(h http.Handler) http.Handler { return authSvc.Authenticate(auth.RequireUser(h)) }
	svc.Register(rt, guard)
	svc.RegisterMockCheckout(rt, guard, provider, rt)
	payment.RegisterWebhook(rt, payment.WebhookDeps{Pool: pool, Provider: provider, Fulfiller: svc, Logger: logger})
	return &env{t: t, pool: pool, provider: provider, svc: svc, vault: vault, logs: logs, handler: httpserver.NewHandler(httpserver.Options{
		FrontendOrigin: origin, RateLimitPerMinute: 100000, Logger: logger,
	}, rt)}
}

func (e *env) exec(sql string, args ...any) {
	e.t.Helper()
	if _, err := e.pool.Exec(context.Background(), sql, args...); err != nil {
		e.t.Fatalf("%s: %v", sql, err)
	}
}

func (e *env) count(sql string, args ...any) int {
	e.t.Helper()
	var n int
	if err := e.pool.QueryRow(context.Background(), sql, args...).Scan(&n); err != nil {
		e.t.Fatalf("%s: %v", sql, err)
	}
	return n
}

// product inserts active product n at priceCents with keys AVAILABLE keys.
// Key i (from 1) holds the code keyCode(n, i), really encrypted.
func (e *env) product(n int, priceCents int64, keys int) {
	e.t.Helper()
	e.exec(`
		INSERT INTO products (id, slug, title, product_type, platform, region, cover_key, price_cents)
		VALUES ($1, 'p-' || $2::int, 'Product ' || $2::int, 'game', 'Steam', 'GLOBAL', 'covers/p.png', $3)`,
		productID(n), n, priceCents)
	for i := 1; i <= keys; i++ {
		id := uuid.New()
		e.exec(`INSERT INTO digital_keys (id, product_id, encrypted_code, key_hash) VALUES ($1, $2, $3, $4)`,
			id, productID(n), e.encrypt(keyCode(n, i), id, uuid.MustParse(productID(n))), e.vault.Hash(keyCode(n, i)))
	}
}

func keyCode(product, i int) string { return fmt.Sprintf("P%d-KEY-%02d", product, i) }

func (e *env) encrypt(code string, keyID, product uuid.UUID) []byte {
	e.t.Helper()
	c, err := e.vault.Encrypt(code, keyID, product)
	if err != nil {
		e.t.Fatal(err)
	}
	return c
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
	code   int
	body   []byte
	header http.Header
}

func (r response) json(t *testing.T) map[string]any {
	t.Helper()
	var m map[string]any
	if err := json.Unmarshal(r.body, &m); err != nil {
		t.Fatalf("body %q: %v", r.body, err)
	}
	return m
}

func (r response) errorCode(t *testing.T) string {
	t.Helper()
	errObj, _ := r.json(t)["error"].(map[string]any)
	code, _ := errObj["code"].(string)
	return code
}

func (r response) details(t *testing.T) map[string]any {
	t.Helper()
	errObj, _ := r.json(t)["error"].(map[string]any)
	d, _ := errObj["details"].(map[string]any)
	return d
}

func (r response) assertError(t *testing.T, wantCode int, wantErr string) {
	t.Helper()
	if r.code != wantCode || r.errorCode(t) != wantErr {
		t.Fatalf("status = %d, body %s; want %d %s", r.code, r.body, wantCode, wantErr)
	}
}

func (r response) assertFinalized(t *testing.T, wantOrderID any, wantStatus string) {
	t.Helper()
	r.assertError(t, http.StatusConflict, "ORDER_ALREADY_FINALIZED")
	d := r.details(t)
	if d["status"] != wantStatus || d["orderId"] != wantOrderID {
		t.Fatalf("details = %v; want orderId=%v status=%s", d, wantOrderID, wantStatus)
	}
}

// checkout sends POST /api/orders/checkout; an empty key sends no header.
func (e *env) checkout(cookie *http.Cookie, key, body string) response {
	e.t.Helper()
	req := httptest.NewRequest(http.MethodPost, "/api/orders/checkout", strings.NewReader(body))
	req.Header.Set("Origin", origin)
	req.Header.Set("Content-Type", "application/json")
	if key != "" {
		req.Header.Set("Idempotency-Key", key)
	}
	if cookie != nil {
		req.AddCookie(cookie)
	}
	return e.serve(req)
}

func (e *env) mustCheckout(cookie *http.Cookie, key, reqBody string) response {
	e.t.Helper()
	res := e.checkout(cookie, key, reqBody)
	if res.code != http.StatusCreated {
		e.t.Fatalf("checkout: status = %d, body %s; want 201", res.code, res.body)
	}
	return res
}

func (e *env) serve(req *http.Request) response {
	w := httptest.NewRecorder()
	e.handler.ServeHTTP(w, req)
	return response{code: w.Code, body: w.Body.Bytes(), header: w.Header()}
}

type line struct {
	ProductID      string `json:"productId"`
	Quantity       int    `json:"quantity"`
	UnitPriceCents int64  `json:"unitPriceCents"`
}

func body(waiver bool, lines ...line) string {
	b, _ := json.Marshal(map[string]any{"items": lines, "waiverAccepted": waiver})
	return string(b)
}

func newKey() string { return uuid.NewString() }

// ---------------------------------------------------------------------------
// The happy path (US-4.3).
// ---------------------------------------------------------------------------

type storedOrderRow struct {
	status     string
	number     string
	provider   string
	checkoutID string
	waiver     string
	hash       string
	total      int64
	expires    time.Time
}

func (e *env) loadStoredOrder(orderID string) storedOrderRow {
	e.t.Helper()
	var row storedOrderRow
	err := e.pool.QueryRow(context.Background(), `
		SELECT status, order_number, provider, provider_checkout_id, waiver_version, request_hash, total_cents, expires_at
		FROM orders WHERE id = $1`, orderID).
		Scan(&row.status, &row.number, &row.provider, &row.checkoutID, &row.waiver, &row.hash, &row.total, &row.expires)
	if err != nil {
		e.t.Fatal(err)
	}
	return row
}

func (e *env) assertPendingOrderFields(orderID string, before time.Time) storedOrderRow {
	e.t.Helper()
	row := e.loadStoredOrder(orderID)
	type summary struct {
		status     string
		provider   string
		total      int64
		hasSession bool
		hasWaiver  bool
		hashLen    int
	}
	got := summary{row.status, row.provider, row.total, row.checkoutID != "", row.waiver != "", len(row.hash)}
	want := summary{"PENDING", "mock", 2*1999 + 500, true, true, 64}
	if got != want {
		e.t.Errorf("order fields = %+v, want %+v", got, want)
	}
	if !orderNumberPattern.MatchString(row.number) {
		e.t.Errorf("order_number = %q, want EM-YYMMDD-XXXXXX", row.number)
	}
	if d := row.expires.Sub(before); d < 14*time.Minute || d > 16*time.Minute {
		e.t.Errorf("expires_at is %v after checkout, want 15 min", d)
	}
	return row
}

func (e *env) verifyProviderCheckoutSession(orderID string, row storedOrderRow) {
	e.t.Helper()
	s, err := e.provider.GetCheckoutSession(context.Background(), row.checkoutID)
	if err != nil {
		e.t.Fatalf("GetCheckoutSession: %v", err)
	}
	if s.OrderID != orderID || s.AmountTotalCents != row.total {
		e.t.Errorf("provider session = %+v", s)
	}
	// The provider session ends expires_at + 31 min, whatever the attempt (orders.md §2).
	sent, ok := e.provider.Request(orderID)
	if !ok || !sent.ExpiresAt.Equal(row.expires.Add(31*time.Minute)) {
		e.t.Errorf("provider session ends %v, want expires_at + 31 min = %v", sent.ExpiresAt, row.expires.Add(31*time.Minute))
	}
}

func TestCheckout_ReservesKeysAndReturnsCheckoutURL(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 3)
	e.product(2, 500, 1)
	buyer := e.signIn("buyer")

	before := time.Now()
	res := e.mustCheckout(buyer, newKey(), body(true, line{productID(2), 1, 500}, line{productID(1), 2, 1999}))
	got := res.json(t)
	orderID, _ := got["orderId"].(string)
	wantURL := origin + "/orders/" + orderID + "/confirmation"
	if _, err := uuid.Parse(orderID); err != nil || got["checkoutUrl"] != wantURL {
		t.Fatalf("body = %v; want an order id and the mock checkout URL %s", got, wantURL)
	}

	row := e.assertPendingOrderFields(orderID, before)
	reserved := e.count(`
		SELECT count(*) FROM digital_keys k JOIN order_items i ON i.id = k.order_item_id
		WHERE i.order_id = $1 AND k.status = 'RESERVED' AND k.reserved_until = $2`, orderID, row.expires)
	if reserved != 3 {
		t.Errorf("%d keys reserved until expires_at, want 3", reserved)
	}
	if n := e.count(`SELECT available_count FROM products WHERE id = $1`, productID(1)); n != 1 {
		t.Errorf("product 1 available_count = %d, want 1", n)
	}
	e.verifyProviderCheckoutSession(orderID, row)
}

// ---------------------------------------------------------------------------
// Refused before any database work.
// ---------------------------------------------------------------------------

func TestCheckout_RejectsBadRequests(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1000, 20)

	many := make([]line, 51)
	for i := range many {
		many[i] = line{productID(1000 + i), 1, 1000}
	}
	ok := line{productID(1), 1, 1000}
	tests := []struct {
		name string
		key  string
		body string
		code string
	}{
		{name: "missing Idempotency-Key", key: "", body: body(true, ok), code: "VALIDATION_FAILED"},
		{name: "Idempotency-Key not a UUID", key: "abc", body: body(true, ok), code: "VALIDATION_FAILED"},
		{name: "malformed JSON", key: newKey(), body: `{"items": [`, code: "VALIDATION_FAILED"},
		{name: "no items", key: newKey(), body: body(true), code: "VALIDATION_FAILED"},
		{name: "51 lines", key: newKey(), body: body(true, many...), code: "VALIDATION_FAILED"},
		{name: "quantity 0", key: newKey(), body: body(true, line{productID(1), 0, 1000}), code: "VALIDATION_FAILED"},
		{name: "quantity 11", key: newKey(), body: body(true, line{productID(1), 11, 1000}), code: "VALIDATION_FAILED"},
		{name: "negative price", key: newKey(), body: body(true, line{productID(1), 1, -1}), code: "VALIDATION_FAILED"},
		{name: "product id not a UUID", key: newKey(), body: body(true, line{"x", 1, 1000}), code: "VALIDATION_FAILED"},
		{name: "same product twice", key: newKey(), body: body(true, ok, ok), code: "VALIDATION_FAILED"},
		{name: "waiver not accepted", key: newKey(), body: body(false, ok), code: "WAIVER_REQUIRED"},
		{name: "waiver missing", key: newKey(), body: `{"items":[{"productId":"` + productID(1) + `","quantity":1,"unitPriceCents":1000}]}`, code: "WAIVER_REQUIRED"},
	}
	for i, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			// One buyer per case: the 10 / minute / user limit counts refused requests too.
			res := e.checkout(e.signIn(fmt.Sprintf("bad%d", i)), tt.key, tt.body)
			res.assertError(t, http.StatusBadRequest, tt.code)
		})
	}
	if n := e.count(`SELECT count(*) FROM orders`); n != 0 {
		t.Errorf("%d orders created by refused requests", n)
	}
}

func TestCheckout_RequiresSignIn(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1000, 1)
	res := e.checkout(nil, newKey(), body(true, line{productID(1), 1, 1000}))
	if res.code != http.StatusUnauthorized {
		t.Errorf("status = %d, want 401", res.code)
	}
}

// ---------------------------------------------------------------------------
// Refused by Tx 1: nothing reserved.
// ---------------------------------------------------------------------------

func (e *env) assertRefusalDetails(t *testing.T, res response, want []map[string]any) {
	t.Helper()
	items, _ := res.details(t)["items"].([]any)
	if len(items) != len(want) {
		t.Fatalf("details.items = %v, want %v", items, want)
	}
	for i, expected := range want {
		got, _ := items[i].(map[string]any)
		e.assertMapFields(t, i, got, expected)
	}
}

func (e *env) assertMapFields(t *testing.T, idx int, got, want map[string]any) {
	t.Helper()
	for k, v := range want {
		if got[k] != v {
			t.Errorf("details.items[%d].%s = %v, want %v", idx, k, got[k], v)
		}
	}
}

func TestCheckout_RefusesWithoutReserving(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1000, 5)
	e.product(2, 2500, 1)
	e.product(3, 700, 2)
	e.exec(`UPDATE products SET is_active = false WHERE id = $1`, productID(3))
	buyer := e.signIn("buyer")

	tests := []struct {
		name    string
		body    string
		status  int
		code    string
		details []map[string]any
	}{
		{
			name:   "price changed (edge case 4.5)",
			body:   body(true, line{productID(1), 1, 1000}, line{productID(2), 1, 1999}),
			status: http.StatusConflict, code: "PRICE_CHANGED",
			details: []map[string]any{{"productId": productID(2), "unitPriceCents": float64(2500)}},
		},
		{
			name:   "not enough keys (edge case 4.2)",
			body:   body(true, line{productID(1), 1, 1000}, line{productID(2), 2, 2500}),
			status: http.StatusConflict, code: "OUT_OF_STOCK",
			details: []map[string]any{{"productId": productID(2), "available": float64(1)}},
		},
		{
			name:   "inactive product",
			body:   body(true, line{productID(1), 1, 1000}, line{productID(3), 1, 700}),
			status: http.StatusNotFound, code: "PRODUCT_NOT_FOUND",
			details: []map[string]any{{"productId": productID(3)}},
		},
		{
			name:   "unknown product",
			body:   body(true, line{productID(99), 1, 700}),
			status: http.StatusNotFound, code: "PRODUCT_NOT_FOUND",
			details: []map[string]any{{"productId": productID(99)}},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			res := e.checkout(buyer, newKey(), tt.body)
			res.assertError(t, tt.status, tt.code)
			e.assertRefusalDetails(t, res, tt.details)
		})
	}
	if n := e.count(`SELECT count(*) FROM orders`); n != 0 {
		t.Errorf("%d orders created", n)
	}
	if n := e.count(`SELECT count(*) FROM digital_keys WHERE status <> 'AVAILABLE'`); n != 0 {
		t.Errorf("%d keys left reserved", n)
	}
}

// Edge case 5.7e: a third unpaid order is refused.
func TestCheckout_PendingOrderLimit(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1000, 10)
	buyer := e.signIn("buyer")
	for range 2 {
		e.mustCheckout(buyer, newKey(), body(true, line{productID(1), 1, 1000}))
	}
	res := e.checkout(buyer, newKey(), body(true, line{productID(1), 1, 1000}))
	res.assertError(t, http.StatusConflict, "PENDING_ORDER_LIMIT")
	// Someone else is not limited by this buyer's orders.
	e.mustCheckout(e.signIn("other"), newKey(), body(true, line{productID(1), 1, 1000}))
}

// ---------------------------------------------------------------------------
// Concurrency (critical, ci.md).
// ---------------------------------------------------------------------------

func (e *env) runLastKeyRaceRound(round int) {
	e.t.Helper()
	e.product(100+round, 1000, 1)
	a, b := e.signIn(fmt.Sprintf("a%d", round)), e.signIn(fmt.Sprintf("b%d", round))
	req := body(true, line{productID(100 + round), 1, 1000})

	results := make([]response, 2)
	var wg sync.WaitGroup
	for i, buyer := range []*http.Cookie{a, b} {
		wg.Go(func() { results[i] = e.checkout(buyer, newKey(), req) })
	}
	wg.Wait()

	won := e.countSingleKeyRaceWinners(round, results)
	if won != 1 {
		e.t.Fatalf("round %d: %d buyers won the last key (codes %d, %d), want 1", round, won, results[0].code, results[1].code)
	}
}

func (e *env) countSingleKeyRaceWinners(round int, results []response) int {
	e.t.Helper()
	won := 0
	for _, r := range results {
		if r.code == http.StatusCreated {
			won++
			continue
		}
		if r.code == http.StatusConflict && r.errorCode(e.t) == "OUT_OF_STOCK" {
			continue
		}
		e.t.Fatalf("round %d: unexpected answer %d %s", round, r.code, r.body)
	}
	return won
}

// Edge case 5.1: two buyers race for the last key; exactly one wins.
func TestCheckout_TwoBuyersOneKey(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	for round := range 10 {
		e.runLastKeyRaceRound(round)
	}
	if n := e.count(`SELECT count(*) FROM digital_keys WHERE status = 'RESERVED'`); n != 10 {
		t.Errorf("%d keys reserved, want 10 (one per round)", n)
	}
}

// Section 3: the same key sent several times at once makes one order and never a 500.
func TestCheckout_ParallelFirstRequests(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1000, 5)
	buyer := e.signIn("buyer")
	key, req := newKey(), body(true, line{productID(1), 1, 1000})

	results := make([]response, 5)
	var wg sync.WaitGroup
	for i := range results {
		wg.Go(func() { results[i] = e.checkout(buyer, key, req) })
	}
	wg.Wait()

	ids := map[any]bool{}
	for _, r := range results {
		if r.code != http.StatusCreated && r.code != http.StatusOK {
			t.Fatalf("status = %d, body %s; want 201 or 200", r.code, r.body)
		}
		ids[r.json(t)["orderId"]] = true
	}
	if len(ids) != 1 {
		t.Errorf("%d different orders for one key, want 1", len(ids))
	}
	if n := e.count(`SELECT count(*) FROM digital_keys WHERE status = 'RESERVED'`); n != 1 {
		t.Errorf("%d keys reserved, want 1", n)
	}
}

// ---------------------------------------------------------------------------
// Idempotency replays (orders.md §3).
// ---------------------------------------------------------------------------

func TestCheckout_Replays(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1000, 10)

	t.Run("same key and cart returns the same order", func(t *testing.T) { e.checkReplaySameCart(t) })
	t.Run("same key with another cart is 422 (edge case 5.8a)", func(t *testing.T) { e.checkReplayChangedCart(t) })
	t.Run("a key belongs to its user", func(t *testing.T) { e.checkReplayKeyPerUser(t) })
	t.Run("a missing checkout URL is fetched again (edge case 5.11)", func(t *testing.T) { e.checkReplayResumesMissingURL(t) })
	t.Run("a key reused for a finished order is 409 with its status", func(t *testing.T) { e.checkReplayFinishedOrder(t) })
	t.Run("a provider refusal releases the keys too", func(t *testing.T) { e.checkReplayProviderRefusal(t) })
	t.Run("past expires_at: expired on the spot, keys released", func(t *testing.T) { e.checkReplayPastExpiry(t) })
}

func (e *env) checkReplaySameCart(t *testing.T) {
	buyer := e.signIn("replay")
	key := newKey()
	first := e.mustCheckout(buyer, key, body(true, line{productID(1), 2, 1000}))
	// Same cart, other spacing and key order: still the same request.
	again := e.checkout(buyer, key, `{ "waiverAccepted": true, "items": [ {"unitPriceCents":1000, "quantity":2, "productId":"`+productID(1)+`"} ] }`)
	if again.code != http.StatusOK {
		t.Fatalf("replay: status = %d, body %s; want 200", again.code, again.body)
	}
	a, b := first.json(t), again.json(t)
	if a["orderId"] != b["orderId"] || a["checkoutUrl"] != b["checkoutUrl"] {
		t.Errorf("replay = %v, want %v", b, a)
	}
	if n := e.count(`SELECT count(*) FROM orders o JOIN users u ON u.id = o.user_id WHERE u.email = 'replay@example.com'`); n != 1 {
		t.Errorf("%d orders, want 1", n)
	}
}

func (e *env) checkReplayChangedCart(t *testing.T) {
	buyer := e.signIn("reused")
	key := newKey()
	e.mustCheckout(buyer, key, body(true, line{productID(1), 1, 1000}))
	res := e.checkout(buyer, key, body(true, line{productID(1), 2, 1000}))
	res.assertError(t, http.StatusUnprocessableEntity, "IDEMPOTENCY_KEY_REUSED")
}

func (e *env) checkReplayKeyPerUser(t *testing.T) {
	key := newKey()
	req := body(true, line{productID(1), 1, 1000})
	a := e.mustCheckout(e.signIn("owner-a"), key, req)
	b := e.mustCheckout(e.signIn("owner-b"), key, req)
	if a.json(t)["orderId"] == b.json(t)["orderId"] {
		t.Errorf("two users sharing one key got the same orderId: %v", a.json(t)["orderId"])
	}
}

func (e *env) checkReplayResumesMissingURL(t *testing.T) {
	buyer := e.signIn("resume")
	key, req := newKey(), body(true, line{productID(1), 1, 1000})
	first := e.mustCheckout(buyer, key, req)
	orderID := first.json(t)["orderId"]
	// As if the server crashed after the provider call, before Tx 2.
	e.exec(`UPDATE orders SET provider_checkout_id = NULL, checkout_url = NULL WHERE id = $1`, orderID)

	again := e.checkout(buyer, key, req)
	if again.code != http.StatusOK || again.json(t)["checkoutUrl"] != first.json(t)["checkoutUrl"] {
		t.Fatalf("resume: status = %d, body %s; want 200 and the same URL", again.code, again.body)
	}
	if n := e.count(`SELECT count(*) FROM orders WHERE id = $1 AND checkout_url IS NOT NULL AND provider_checkout_id IS NOT NULL`, orderID); n != 1 {
		t.Errorf("the resumed URL was not saved")
	}
}

func (e *env) checkReplayFinishedOrder(t *testing.T) {
	for _, status := range []string{"COMPLETED", "NEEDS_FULFILLMENT"} {
		t.Run(status, func(t *testing.T) {
			buyer := e.signIn("finished-" + status)
			key, req := newKey(), body(true, line{productID(1), 1, 1000})
			first := e.mustCheckout(buyer, key, req)
			orderID := first.json(t)["orderId"]
			e.exec(`UPDATE orders SET status = $2 WHERE id = $1`, orderID, status)

			res := e.checkout(buyer, key, req)
			res.assertFinalized(t, orderID, status)
		})
	}
}

func (e *env) checkReplayProviderRefusal(t *testing.T) {
	buyer := e.signIn("refused")
	e.product(50, 1000, 1)
	key, req := newKey(), body(true, line{productID(50), 1, 1000})
	first := e.mustCheckout(buyer, key, req)
	orderID := first.json(t)["orderId"]
	// A crash before Tx 2, then a rename: the retry no longer matches the
	// first request, and the provider refuses it.
	e.exec(`UPDATE orders SET provider_checkout_id = NULL, checkout_url = NULL WHERE id = $1`, orderID)
	e.exec(`UPDATE products SET title = 'Renamed' WHERE id = $1`, productID(50))

	res := e.checkout(buyer, key, req)
	if res.code != http.StatusInternalServerError {
		t.Fatalf("status = %d, body %s; want 500", res.code, res.body)
	}
	if n := e.count(`SELECT count(*) FROM orders WHERE id = $1 AND status = 'EXPIRED'`, orderID); n != 1 {
		t.Errorf("order not expired")
	}
	if n := e.count(`SELECT available_count FROM products WHERE id = $1`, productID(50)); n != 1 {
		t.Errorf("available_count = %d, want the key back", n)
	}
}

func (e *env) checkReplayPastExpiry(t *testing.T) {
	buyer := e.signIn("late")
	key, req := newKey(), body(true, line{productID(1), 1, 1000})
	first := e.mustCheckout(buyer, key, req)
	orderID := first.json(t)["orderId"]
	e.exec(`UPDATE orders SET expires_at = now() - interval '1 minute' WHERE id = $1`, orderID)

	res := e.checkout(buyer, key, req)
	res.assertFinalized(t, orderID, "EXPIRED")
	if n := e.count(`SELECT count(*) FROM orders WHERE id = $1 AND status = 'EXPIRED'`, orderID); n != 1 {
		t.Errorf("order not expired")
	}
	if n := e.count(`SELECT count(*) FROM digital_keys k JOIN order_items i ON i.id = k.order_item_id WHERE i.order_id = $1`, orderID); n != 0 {
		t.Errorf("%d keys still attached to the expired order", n)
	}
	row := e.loadStoredOrder(orderID.(string))
	if s, err := e.provider.GetCheckoutSession(context.Background(), row.checkoutID); err != nil || s.Status != "expired" {
		t.Errorf("provider session = %+v, %v; want expired at the provider first", s, err)
	}
}

// ---------------------------------------------------------------------------
// Provider down (edge case 5.12).
// ---------------------------------------------------------------------------

func TestCheckout_ProviderDown(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1000, 2)
	buyer := e.signIn("buyer")
	key, req := newKey(), body(true, line{productID(1), 2, 1000})

	e.provider.SetUnavailable(true)
	res := e.checkout(buyer, key, req)
	res.assertError(t, http.StatusServiceUnavailable, "SERVICE_UNAVAILABLE")
	if n := e.count(`SELECT count(*) FROM orders WHERE status = 'EXPIRED'`); n != 1 {
		t.Errorf("%d expired orders, want the compensated one", n)
	}
	if n := e.count(`SELECT count(*) FROM digital_keys WHERE status = 'AVAILABLE' AND order_item_id IS NULL AND reserved_until IS NULL`); n != 2 {
		t.Errorf("%d keys available again, want 2", n)
	}
	if n := e.count(`SELECT available_count FROM products WHERE id = $1`, productID(1)); n != 2 {
		t.Errorf("available_count = %d, want 2", n)
	}

	// The same key now names a finished order; a new key works once the provider is back.
	e.provider.SetUnavailable(false)
	again := e.checkout(buyer, key, req)
	again.assertError(t, http.StatusConflict, "ORDER_ALREADY_FINALIZED")
	if again.details(t)["status"] != "EXPIRED" {
		t.Errorf("details = %v; want status EXPIRED", again.details(t))
	}
	e.mustCheckout(buyer, newKey(), req)
}

// ---------------------------------------------------------------------------
// Per-user limit (api-conventions.md §5: 10 / minute / user).
// ---------------------------------------------------------------------------

func TestCheckout_RateLimitedPerUser(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	buyer := e.signIn("busy")
	for i := range 10 {
		if res := e.checkout(buyer, "", "{}"); res.code != http.StatusBadRequest {
			t.Fatalf("request %d: status = %d, want 400", i+1, res.code)
		}
	}
	if res := e.checkout(buyer, "", "{}"); res.code != http.StatusTooManyRequests {
		t.Errorf("11th request: status = %d, want 429", res.code)
	}
	if res := e.checkout(e.signIn("calm"), "", "{}"); res.code != http.StatusBadRequest {
		t.Errorf("another user: status = %d, want 400 (not limited)", res.code)
	}
}

type inProgressProvider struct {
	*mock.Provider
	started chan struct{}
	release chan struct{}
	once    sync.Once
}

func (p *inProgressProvider) CreateCheckoutSession(ctx context.Context, in payment.CheckoutRequest) (payment.CheckoutSession, error) {
	p.once.Do(func() {
		close(p.started)
		<-p.release
	})
	return p.Provider.CreateCheckoutSession(ctx, in)
}

func TestCheckout_ConcurrentInFlightReplayDoesNotExpireOrder(t *testing.T) {
	t.Parallel()
	slow := &inProgressProvider{started: make(chan struct{}), release: make(chan struct{})}
	e := newEnvWith(t, func(m *mock.Provider) payment.PaymentProvider {
		slow.Provider = m
		return slow
	})
	e.product(1, 1000, 2)
	buyer := e.signIn("race-buyer")
	key, req := newKey(), body(true, line{productID(1), 1, 1000})

	var first, second response
	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		first = e.checkout(buyer, key, req)
	}()
	<-slow.started
	wg.Add(1)
	go func() {
		defer wg.Done()
		second = e.checkout(buyer, key, req)
	}()
	time.Sleep(50 * time.Millisecond)
	close(slow.release)
	wg.Wait()

	if first.code != http.StatusCreated {
		t.Fatalf("first = %d %s, want 201", first.code, first.body)
	}
	if second.code != http.StatusOK && second.code != http.StatusCreated {
		t.Fatalf("second = %d %s, want 200/201", second.code, second.body)
	}
	if got := e.orderState(first.json(t)["orderId"].(string)); got.status != "PENDING" {
		t.Fatalf("order status = %s, want PENDING", got.status)
	}
}

type conflictProvider struct{ *mock.Provider }

func (p conflictProvider) CreateCheckoutSession(context.Context, payment.CheckoutRequest) (payment.CheckoutSession, error) {
	return payment.CheckoutSession{}, payment.ErrSessionInProgress
}

func TestCheckout_ErrSessionInProgressKeepsOrderPending(t *testing.T) {
	t.Parallel()
	e := newEnvWith(t, func(m *mock.Provider) payment.PaymentProvider { return conflictProvider{m} })
	e.product(1, 1000, 2)
	buyer := e.signIn("buyer")
	res := e.checkout(buyer, newKey(), body(true, line{productID(1), 1, 1000}))
	res.assertError(t, http.StatusServiceUnavailable, "SERVICE_UNAVAILABLE")
	if n := e.count(`SELECT count(*) FROM orders WHERE status = 'PENDING'`); n != 1 {
		t.Errorf("%d PENDING orders, want 1 (must not expire on ErrSessionInProgress)", n)
	}
	if n := e.count(`SELECT count(*) FROM digital_keys WHERE status = 'RESERVED'`); n != 1 {
		t.Errorf("%d RESERVED keys, want 1", n)
	}
}
