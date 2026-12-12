package payment_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment/mock"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database/dbtest"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
)

func TestMain(m *testing.M) { dbtest.Main(m) }

const secret = "whsec_test_webhook"

// fulfiller records calls and, like the real one, writes in the webhook's
// transaction, so a rollback is visible.
type fulfiller struct {
	mu      sync.Mutex
	paid    []payment.CheckoutSession
	failed  []uuid.UUID
	err     error
	paidFor []uuid.UUID
}

func (f *fulfiller) MarkPaid(ctx context.Context, tx pgx.Tx, orderID uuid.UUID, s payment.CheckoutSession) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.paid = append(f.paid, s)
	f.paidFor = append(f.paidFor, orderID)
	if _, err := tx.Exec(ctx, `UPDATE orders SET status = 'COMPLETED' WHERE id = $1`, orderID); err != nil {
		return err
	}
	return f.err
}

func (f *fulfiller) MarkFailed(ctx context.Context, tx pgx.Tx, orderID uuid.UUID) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.failed = append(f.failed, orderID)
	if _, err := tx.Exec(ctx, `UPDATE orders SET status = 'EXPIRED' WHERE id = $1`, orderID); err != nil {
		return err
	}
	return f.err
}

func (f *fulfiller) calls() (paid, failed int) {
	f.mu.Lock()
	defer f.mu.Unlock()
	return len(f.paid), len(f.failed)
}

type syncBuffer struct {
	mu sync.Mutex
	b  bytes.Buffer
}

func (s *syncBuffer) Write(p []byte) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.b.Write(p)
}

func (s *syncBuffer) String() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.b.String()
}

type env struct {
	t         *testing.T
	pool      *pgxpool.Pool
	fulfiller *fulfiller
	handler   http.Handler
	logs      *syncBuffer
}

func newEnv(t *testing.T) *env {
	t.Helper()
	ctx := context.Background()
	pool, err := database.Open(ctx, dbtest.NewDatabase(t))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	logs := &syncBuffer{}
	logger := slog.New(slog.NewJSONHandler(logs, nil))
	f := &fulfiller{}
	rt := httpserver.NewRouter()
	payment.RegisterWebhook(rt, payment.WebhookDeps{Pool: pool, Provider: mock.New(secret), Fulfiller: f, Logger: logger})
	// A tiny per-IP limit: the webhook must not count against it.
	h := httpserver.NewHandler(httpserver.Options{FrontendOrigin: "http://localhost:5173", RateLimitPerMinute: 2, Logger: logger}, rt)
	return &env{t: t, pool: pool, fulfiller: f, handler: h, logs: logs}
}

func (e *env) count(sql string, args ...any) int {
	e.t.Helper()
	var n int
	if err := e.pool.QueryRow(context.Background(), sql, args...).Scan(&n); err != nil {
		e.t.Fatalf("%s: %v", sql, err)
	}
	return n
}

func (e *env) status(orderID uuid.UUID) string {
	e.t.Helper()
	var s string
	if err := e.pool.QueryRow(context.Background(), `SELECT status FROM orders WHERE id = $1`, orderID).Scan(&s); err != nil {
		e.t.Fatal(err)
	}
	return s
}

// order inserts a PENDING order of 1999 cents and returns its id.
func (e *env) order() uuid.UUID {
	e.t.Helper()
	id := uuid.New()
	ctx := context.Background()
	var userID uuid.UUID
	if err := e.pool.QueryRow(ctx, `INSERT INTO users (id, email) VALUES (gen_random_uuid(), $1) RETURNING id`,
		id.String()+"@example.com").Scan(&userID); err != nil {
		e.t.Fatal(err)
	}
	if _, err := e.pool.Exec(ctx, `
		INSERT INTO orders (id, order_number, user_id, idempotency_key, request_hash, total_cents, provider,
		                    expires_at, waiver_accepted_at, waiver_version)
		VALUES ($1, $3, $2, $4, 'hash', 1999, 'mock', now() + interval '15 min', now(), 'v1')`,
		id, userID, "EM-"+id.String(), id.String()); err != nil {
		e.t.Fatal(err)
	}
	return id
}

func session(orderRef string, paid bool) payment.CheckoutSession {
	status := payment.SessionOpen
	if paid {
		status = payment.SessionComplete
	}
	return payment.CheckoutSession{
		ID: "cs_test_1", OrderID: orderRef, Status: status, Paid: paid,
		AmountTotalCents: 1999, Currency: "eur", PaymentID: "pi_test_1",
	}
}

type response struct {
	code int
	body []byte
}

func (r response) errorCode() string {
	var v struct {
		Error struct {
			Code string `json:"code"`
		} `json:"error"`
	}
	_ = json.Unmarshal(r.body, &v)
	return v.Error.Code
}

// post sends a webhook body with a signature header; no cookie, no Origin.
func (e *env) post(body []byte, signature string) response {
	e.t.Helper()
	req := httptest.NewRequest(http.MethodPost, "/api/webhooks/payment", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if signature != "" {
		req.Header.Set("Stripe-Signature", signature)
	}
	w := httptest.NewRecorder()
	e.handler.ServeHTTP(w, req)
	return response{code: w.Code, body: w.Body.Bytes()}
}

func signed(body []byte) string { return payment.SignatureHeader(secret, time.Now(), body) }

func (e *env) send(eventID, eventType string, s payment.CheckoutSession) response {
	e.t.Helper()
	body := payment.EventPayload(eventID, eventType, s)
	return e.post(body, signed(body))
}

func wantOK(t *testing.T, r response) {
	t.Helper()
	if r.code != http.StatusOK || strings.TrimSpace(string(r.body)) != `{"received":true}` {
		t.Fatalf("response = %d %s; want 200 {\"received\":true}", r.code, r.body)
	}
}

// ---------------------------------------------------------------------------

func TestWebhook_InvalidSignatureWritesNothing(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	orderID := e.order()
	body := payment.EventPayload("evt_1", payment.EventSessionCompleted, session(orderID.String(), true))

	cases := []struct {
		name, header string
		body         []byte
	}{
		{"no signature", "", body},
		{"wrong secret", payment.SignatureHeader("another-secret", time.Now(), body), body},
		{"tampered body", signed(body), bytes.Replace(body, []byte("1999"), []byte("1"), 1)},
		{"older than 5 minutes", payment.SignatureHeader(secret, time.Now().Add(-6*time.Minute), body), body},
		{"garbage header", "t=abc,v1=zz", body},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			r := e.post(tc.body, tc.header)
			if r.code != http.StatusForbidden || r.errorCode() != "INVALID_SIGNATURE" {
				t.Fatalf("response = %d %s; want 403 INVALID_SIGNATURE", r.code, r.body)
			}
		})
	}
	if n := e.count(`SELECT count(*) FROM webhook_events`); n != 0 {
		t.Errorf("%d webhook_events rows, want 0", n)
	}
	if paid, failed := e.fulfiller.calls(); paid+failed != 0 || e.status(orderID) != "PENDING" {
		t.Errorf("forged webhooks reached the order: paid %d, failed %d, status %s", paid, failed, e.status(orderID))
	}
	if !strings.Contains(e.logs.String(), "invalid webhook signature") {
		t.Errorf("the attempts were not logged: %s", e.logs)
	}
}

func (f *fulfiller) assertSinglePaidCall(t *testing.T, wantOrderID uuid.UUID) {
	t.Helper()
	paid, failed := f.calls()
	if paid != 1 || failed != 0 {
		t.Fatalf("MarkPaid %d times, MarkFailed %d; want 1 and 0", paid, failed)
	}
	got := f.paid[0]
	if f.paidFor[0] != wantOrderID || got.AmountTotalCents != 1999 {
		t.Errorf("MarkPaid order/amount = %v %+v", f.paidFor[0], got)
	}
	if got.Currency != "eur" || got.PaymentID != "pi_test_1" {
		t.Errorf("MarkPaid currency/payment = %+v", got)
	}
}

func TestWebhook_SuccessIsStoredAndFulfilledOnce(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	orderID := e.order()
	s := session(orderID.String(), true)
	body := payment.EventPayload("evt_paid", payment.EventSessionCompleted, s)

	// Delivered five times (and well past the per-IP limit of 2): processed once.
	for range 5 {
		wantOK(t, e.post(body, signed(body)))
	}
	e.fulfiller.assertSinglePaidCall(t, orderID)
	if n := e.count(`
		SELECT count(*) FROM webhook_events
		WHERE provider = 'mock' AND event_id = 'evt_paid' AND event_type = $1 AND order_id = $2 AND payload = $3::jsonb`,
		payment.EventSessionCompleted, orderID, string(body)); n != 1 {
		t.Errorf("%d matching webhook_events rows, want 1 with the raw payload", n)
	}
}

func TestWebhook_ExpiredEventMarksFailed(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	orderID := e.order()
	wantOK(t, e.send("evt_exp", payment.EventSessionExpired, session(orderID.String(), false)))
	paid, failed := e.fulfiller.calls()
	if paid != 0 || failed != 1 {
		t.Fatalf("MarkPaid %d, MarkFailed %d; want 0 and 1", paid, failed)
	}
	if e.fulfiller.failed[0] != orderID {
		t.Fatalf("MarkFailed got %v, want %v", e.fulfiller.failed[0], orderID)
	}
}

func TestWebhook_OtherEventsAreStoredAndIgnored(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	orderID := e.order()
	cases := []struct {
		name, id, eventType string
		paid                bool
	}{
		{"declined card attempt", "evt_declined", "payment_intent.payment_failed", false},
		{"completed but not paid", "evt_unpaid", payment.EventSessionCompleted, false},
		{"unknown type", "evt_other", "customer.created", false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			wantOK(t, e.send(tc.id, tc.eventType, session(orderID.String(), tc.paid)))
			if n := e.count(`SELECT count(*) FROM webhook_events WHERE event_id = $1`, tc.id); n != 1 {
				t.Errorf("%d rows for %s, want 1", n, tc.id)
			}
		})
	}
	if paid, failed := e.fulfiller.calls(); paid+failed != 0 || e.status(orderID) != "PENDING" {
		t.Errorf("ignored events changed the order: paid %d, failed %d, status %s", paid, failed, e.status(orderID))
	}
}

func TestWebhook_UnknownOrder(t *testing.T) {
	t.Parallel()
	// Every valid event for an unknown order is kept and raises an alert (orders.md §5).
	cases := []struct{ name, ref, eventType string }{
		{"success for an unknown order id", uuid.NewString(), payment.EventSessionCompleted},
		{"success with a reference that is not an order id", "dashboard-test", payment.EventSessionCompleted},
		{"expiry for an unknown order", uuid.NewString(), payment.EventSessionExpired},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			e := newEnv(t)
			wantOK(t, e.send("evt_unknown", tc.eventType, session(tc.ref, tc.eventType == payment.EventSessionCompleted)))
			if n := e.count(`SELECT count(*) FROM webhook_events WHERE event_id = 'evt_unknown' AND order_id IS NULL`); n != 1 {
				t.Errorf("%d rows kept, want the payload stored with no order", n)
			}
			if paid, failed := e.fulfiller.calls(); paid+failed != 0 {
				t.Errorf("fulfiller called for an unknown order")
			}
			if !strings.Contains(e.logs.String(), `"alert":true`) {
				t.Errorf("no alert logged: %s", e.logs)
			}
		})
	}
}

func TestWebhook_ProcessingErrorRollsBackSoTheRetryIsProcessed(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	orderID := e.order()
	s := session(orderID.String(), true)
	body := payment.EventPayload("evt_retry", payment.EventSessionCompleted, s)

	e.fulfiller.err = errors.New("database hiccup")
	r := e.post(body, signed(body))
	if r.code != http.StatusInternalServerError || r.errorCode() != "INTERNAL" {
		t.Fatalf("response = %d %s; want 500 INTERNAL", r.code, r.body)
	}
	if n := e.count(`SELECT count(*) FROM webhook_events`); n != 0 || e.status(orderID) != "PENDING" {
		t.Fatalf("after the failure: %d dedup rows, order %s; want both rolled back", n, e.status(orderID))
	}
	if !strings.Contains(e.logs.String(), `"alert":true`) {
		t.Errorf("a 5xx from the webhook must raise an alert: %s", e.logs)
	}

	e.fulfiller.err = nil
	wantOK(t, e.post(body, signed(body)))
	if paid, _ := e.fulfiller.calls(); paid != 2 || e.status(orderID) != "COMPLETED" {
		t.Errorf("the retry was not processed: MarkPaid %d times, order %s", paid, e.status(orderID))
	}
}

func TestWebhook_SignedBodyThatIsNotAnEvent(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	for _, body := range []string{`not json`, `{"object":"event"}`} {
		r := e.post([]byte(body), signed([]byte(body)))
		if r.code != http.StatusBadRequest || r.errorCode() != "VALIDATION_FAILED" {
			t.Errorf("%s: response = %d %s; want 400 VALIDATION_FAILED", body, r.code, r.body)
		}
	}
	if n := e.count(`SELECT count(*) FROM webhook_events`); n != 0 {
		t.Errorf("%d rows stored, want 0", n)
	}
}

func TestWebhook_BodyOver64KB(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	body := []byte(`{"pad":"` + strings.Repeat("a", 64<<10) + `"}`)
	r := e.post(body, signed(body))
	if r.code != http.StatusRequestEntityTooLarge {
		t.Fatalf("response = %d; want 413", r.code)
	}
}

func TestWebhook_LoggedValuesHaveNoLineBreaks(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	wantOK(t, e.send("evt_a\r\nforged", payment.EventSessionCompleted, session("ref\nforged", true)))
	logs := e.logs.String()
	if !strings.Contains(logs, "evt_aforged") || !strings.Contains(logs, "refforged") {
		t.Fatalf("event id and reference not logged: %s", logs)
	}
	if strings.Contains(logs, `\n`) || strings.Contains(logs, `\r`) {
		t.Errorf("a provider value kept its line breaks in the log: %s", logs)
	}
}
