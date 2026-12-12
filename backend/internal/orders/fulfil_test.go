package orders_test

import (
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment"
)

// ---------------------------------------------------------------------------
// Payment webhook and fulfilment (US-4.4, orders.md §4–5, edge cases 5.4–5.7c).
// ---------------------------------------------------------------------------

// order is one checkout's result as the webhook tests need it.
type order struct {
	id        string
	sessionID string
	total     int64
}

// placeOrder checks out the lines for a new buyer and returns the order.
func (e *env) placeOrder(buyer string, lines ...line) order {
	e.t.Helper()
	res := e.checkout(e.signIn(buyer), newKey(), body(true, lines...))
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

// webhook posts a signed event about s and returns the status code.
func (e *env) webhook(eventID, eventType string, s payment.CheckoutSession) int {
	e.t.Helper()
	b := payment.EventPayload(eventID, eventType, s)
	req := httptest.NewRequest(http.MethodPost, "/api/webhooks/payment", bytes.NewReader(b))
	req.Header.Set("Stripe-Signature", payment.SignatureHeader(webhookSecret, time.Now(), b))
	w := httptest.NewRecorder()
	e.handler.ServeHTTP(w, req)
	return w.Code
}

// paid is the provider's view of o once the buyer paid amount in currency.
func (o order) paid(amount int64, currency string) payment.CheckoutSession {
	return payment.CheckoutSession{
		ID: o.sessionID, OrderID: o.id, Status: payment.SessionComplete, Paid: true,
		AmountTotalCents: amount, Currency: currency, PaymentID: "pi_" + o.id,
	}
}

func (o order) expired() payment.CheckoutSession {
	return payment.CheckoutSession{ID: o.sessionID, OrderID: o.id, Status: payment.SessionExpired}
}

func (e *env) mustWebhook(eventID, eventType string, s payment.CheckoutSession) {
	e.t.Helper()
	if code := e.webhook(eventID, eventType, s); code != http.StatusOK {
		e.t.Fatalf("webhook %s = %d, want 200", eventID, code)
	}
}

type orderState struct {
	status, reason, currency, paymentID string
	paidCents                           int64
	completed                           bool
}

func (e *env) orderState(id string) orderState {
	e.t.Helper()
	var (
		s                         orderState
		reason, currency, payment *string
		paid                      *int64
		completed                 *time.Time
	)
	if err := e.pool.QueryRow(context.Background(), `
		SELECT status, status_reason, paid_currency, provider_payment_id, paid_amount_cents, completed_at
		FROM orders WHERE id = $1`, id).Scan(&s.status, &reason, &currency, &payment, &paid, &completed); err != nil {
		e.t.Fatal(err)
	}
	if reason != nil {
		s.reason = *reason
	}
	if currency != nil {
		s.currency = *currency
	}
	if payment != nil {
		s.paymentID = *payment
	}
	if paid != nil {
		s.paidCents = *paid
	}
	s.completed = completed != nil
	return s
}

// keysOf counts the order's keys in each status.
func (e *env) keysOf(orderID, status string) int {
	e.t.Helper()
	return e.count(`
		SELECT count(*) FROM digital_keys k JOIN order_items i ON i.id = k.order_item_id
		WHERE i.order_id = $1 AND k.status = $2`, orderID, status)
}

// checkCounters asserts the stock invariant: each product's available_count
// and sold_count equal its AVAILABLE and SOLD keys.
func (e *env) checkCounters() {
	e.t.Helper()
	if n := e.count(`
		SELECT count(*) FROM products p
		WHERE p.available_count <> (SELECT count(*) FROM digital_keys k WHERE k.product_id = p.id AND k.status = 'AVAILABLE')
		   OR p.sold_count      <> (SELECT count(*) FROM digital_keys k WHERE k.product_id = p.id AND k.status = 'SOLD')`); n != 0 {
		e.t.Errorf("%d products whose counters drifted from their keys", n)
	}
}

func (e *env) alerted(text string) bool {
	for _, l := range strings.Split(e.logs.String(), "\n") {
		if strings.Contains(l, `"alert":true`) && strings.Contains(l, text) {
			return true
		}
	}
	return false
}

// ---------------------------------------------------------------------------

func TestWebhook_MockPaymentCompletesTheOrderOnce(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 3)
	e.product(2, 500, 2)
	o := e.placeOrder("buyer", line{productID(2), 1, 500}, line{productID(1), 2, 1999})

	// The mock provider takes the payment and signs the event, as Stripe would.
	if err := e.provider.Pay(o.sessionID); err != nil {
		t.Fatal(err)
	}
	b, sig, err := e.provider.SignedEvent("evt_mock_paid", payment.EventSessionCompleted, o.sessionID)
	if err != nil {
		t.Fatal(err)
	}
	for range 3 { // the provider delivers it three times
		req := httptest.NewRequest(http.MethodPost, "/api/webhooks/payment", bytes.NewReader(b))
		req.Header.Set("Stripe-Signature", sig)
		w := httptest.NewRecorder()
		e.handler.ServeHTTP(w, req)
		if w.Code != http.StatusOK {
			t.Fatalf("webhook = %d %s", w.Code, w.Body)
		}
	}

	got := e.orderState(o.id)
	if got.status != "COMPLETED" || got.reason != "" {
		t.Fatalf("order = %+v, want COMPLETED", got)
	}
	if got.paidCents != o.total || got.currency != "EUR" || got.paymentID != "pi_mock_"+o.sessionID || !got.completed {
		t.Errorf("payment evidence = %+v, want %d EUR pi_mock_%s and completed_at", got, o.total, o.sessionID)
	}
	if sold, reserved := e.keysOf(o.id, "SOLD"), e.keysOf(o.id, "RESERVED"); sold != 3 || reserved != 0 {
		t.Errorf("keys: %d SOLD, %d RESERVED; want 3 and 0", sold, reserved)
	}
	if n := e.count(`
		SELECT count(*) FROM digital_keys k JOIN order_items i ON i.id = k.order_item_id
		WHERE i.order_id = $1 AND k.sold_at IS NOT NULL AND k.reserved_until IS NULL`, o.id); n != 3 {
		t.Errorf("%d sold keys with sold_at set and no reservation, want 3", n)
	}
	if a, s := e.count(`SELECT available_count FROM products WHERE id = $1`, productID(1)),
		e.count(`SELECT sold_count FROM products WHERE id = $1`, productID(1)); a != 1 || s != 2 {
		t.Errorf("product 1: available %d, sold %d; want 1 and 2 (fulfilled once)", a, s)
	}
	e.checkCounters()
}

func TestWebhook_WrongAmountOrCurrency(t *testing.T) {
	t.Parallel()
	cases := []struct {
		name     string
		amount   func(total int64) int64
		currency string
	}{
		{"underpaid", func(t int64) int64 { return t - 1 }, "eur"},
		{"overpaid", func(t int64) int64 { return t + 100 }, "eur"},
		{"other currency", func(t int64) int64 { return t }, "usd"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			e := newEnv(t)
			e.product(1, 1999, 2)
			o := e.placeOrder("buyer", line{productID(1), 2, 1999})

			e.mustWebhook("evt_amount", payment.EventSessionCompleted, o.paid(tc.amount(o.total), tc.currency))
			got := e.orderState(o.id)
			if got.status != "NEEDS_FULFILLMENT" || got.reason != "AMOUNT_MISMATCH" {
				t.Fatalf("order = %+v, want NEEDS_FULFILLMENT / AMOUNT_MISMATCH", got)
			}
			if got.paidCents != tc.amount(o.total) || got.currency != strings.ToUpper(tc.currency) || got.paymentID == "" || !got.completed {
				t.Errorf("payment evidence not kept: %+v", got)
			}
			if n := e.count(`SELECT count(*) FROM digital_keys WHERE status = 'AVAILABLE'`); n != 2 {
				t.Errorf("%d keys AVAILABLE, want both released", n)
			}
			if !e.alerted(o.id) {
				t.Errorf("no alert for the mismatch: %s", e.logs)
			}
			e.checkCounters()
		})
	}
}

func TestWebhook_ExpiredSession(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 2)
	o := e.placeOrder("buyer", line{productID(1), 2, 1999})

	e.mustWebhook("evt_expired", payment.EventSessionExpired, o.expired())
	if got := e.orderState(o.id); got.status != "EXPIRED" || got.completed {
		t.Fatalf("order = %+v, want EXPIRED", got)
	}
	if n := e.count(`SELECT available_count FROM products WHERE id = $1`, productID(1)); n != 2 {
		t.Errorf("available_count = %d, want both keys back", n)
	}
	e.checkCounters()
}

func TestWebhook_EventsThatChangeNothing(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 3)
	completed := e.placeOrder("a", line{productID(1), 1, 1999})
	e.mustWebhook("evt_a_paid", payment.EventSessionCompleted, completed.paid(completed.total, "eur"))
	stuck := e.placeOrder("b", line{productID(1), 1, 1999})
	e.mustWebhook("evt_b_paid", payment.EventSessionCompleted, stuck.paid(1, "eur")) // → NEEDS_FULFILLMENT
	pending := e.placeOrder("c", line{productID(1), 1, 1999})

	before := map[string]orderState{}
	for _, o := range []order{completed, stuck, pending} {
		before[o.id] = e.orderState(o.id)
	}
	// Edge case 5.7c: a failure never undoes a payment; a second success is ignored;
	// a declined card attempt changes nothing.
	e.mustWebhook("evt_a_expired", payment.EventSessionExpired, completed.expired())
	e.mustWebhook("evt_a_again", payment.EventSessionCompleted, completed.paid(completed.total, "eur"))
	e.mustWebhook("evt_b_expired", payment.EventSessionExpired, stuck.expired())
	e.mustWebhook("evt_b_again", payment.EventSessionCompleted, stuck.paid(stuck.total, "eur"))
	e.mustWebhook("evt_c_declined", "payment_intent.payment_failed", pending.expired())

	for _, o := range []order{completed, stuck, pending} {
		if got := e.orderState(o.id); got != before[o.id] {
			t.Errorf("order %s changed: %+v → %+v", o.id, before[o.id], got)
		}
	}
	if n := e.keysOf(completed.id, "SOLD"); n != 1 {
		t.Errorf("the completed order has %d SOLD keys, want 1", n)
	}
	if n := e.keysOf(pending.id, "RESERVED"); n != 1 {
		t.Errorf("the pending order has %d RESERVED keys, want 1", n)
	}
	e.checkCounters()
}

func TestWebhook_LatePayment(t *testing.T) {
	t.Parallel()

	t.Run("fresh keys for every line", func(t *testing.T) {
		t.Parallel()
		e := newEnv(t)
		e.product(1, 1999, 3)
		e.product(2, 500, 1)
		o := e.placeOrder("buyer", line{productID(1), 2, 1999}, line{productID(2), 1, 500})
		e.mustWebhook("evt_exp", payment.EventSessionExpired, o.expired())

		e.mustWebhook("evt_late", payment.EventSessionCompleted, o.paid(o.total, "eur"))
		got := e.orderState(o.id)
		if got.status != "COMPLETED" || got.paidCents != o.total || !got.completed {
			t.Fatalf("order = %+v, want COMPLETED with the payment recorded", got)
		}
		if n := e.keysOf(o.id, "SOLD"); n != 3 {
			t.Errorf("%d keys SOLD, want 3", n)
		}
		e.checkCounters()
	})

	t.Run("a short line allocates nothing", func(t *testing.T) {
		t.Parallel()
		e := newEnv(t)
		e.product(1, 1999, 3)
		e.product(2, 500, 1)
		o := e.placeOrder("buyer", line{productID(1), 2, 1999}, line{productID(2), 1, 500})
		e.mustWebhook("evt_exp", payment.EventSessionExpired, o.expired())
		other := e.placeOrder("other", line{productID(2), 1, 500}) // takes product 2's only key

		e.mustWebhook("evt_late", payment.EventSessionCompleted, o.paid(o.total, "eur"))
		got := e.orderState(o.id)
		if got.status != "NEEDS_FULFILLMENT" || got.reason != "NO_KEYS" || got.paidCents != o.total {
			t.Fatalf("order = %+v, want NEEDS_FULFILLMENT / NO_KEYS with the payment recorded", got)
		}
		if n := e.keysOf(o.id, "SOLD"); n != 0 {
			t.Errorf("%d keys SOLD to the order, want none (all or nothing)", n)
		}
		if n := e.keysOf(other.id, "RESERVED"); n != 1 {
			t.Errorf("the other buyer's reservation was taken: %d RESERVED", n)
		}
		if !e.alerted(o.id) {
			t.Errorf("no alert for NO_KEYS: %s", e.logs)
		}
		e.checkCounters()
	})

	t.Run("a key locked for a moment is found on a retry", func(t *testing.T) {
		t.Parallel()
		e := newEnv(t)
		e.product(1, 1999, 1)
		o := e.placeOrder("buyer", line{productID(1), 1, 1999})
		e.mustWebhook("evt_exp", payment.EventSessionExpired, o.expired())

		// Another transaction (a checkout about to fail) holds the only key briefly.
		ctx := context.Background()
		tx, err := e.pool.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := tx.Exec(ctx, `SELECT id FROM digital_keys WHERE product_id = $1 FOR UPDATE`, productID(1)); err != nil {
			t.Fatal(err)
		}
		go func() {
			time.Sleep(30 * time.Millisecond)
			_ = tx.Rollback(ctx)
		}()

		e.mustWebhook("evt_late", payment.EventSessionCompleted, o.paid(o.total, "eur"))
		if got := e.orderState(o.id); got.status != "COMPLETED" {
			t.Fatalf("order = %+v, want COMPLETED after a retry", got)
		}
		e.checkCounters()
	})
}

func TestWebhook_KeyCountMismatch(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 3)
	o := e.placeOrder("buyer", line{productID(1), 3, 1999})
	// A bug elsewhere lost one of the order's reservations.
	e.exec(`
		UPDATE digital_keys SET status = 'AVAILABLE', order_item_id = NULL, reserved_until = NULL
		WHERE id = (SELECT k.id FROM digital_keys k JOIN order_items i ON i.id = k.order_item_id
		            WHERE i.order_id = $1 LIMIT 1)`, o.id)

	e.mustWebhook("evt_paid", payment.EventSessionCompleted, o.paid(o.total, "eur"))
	got := e.orderState(o.id)
	if got.status != "NEEDS_FULFILLMENT" || got.reason != "KEY_COUNT_MISMATCH" || got.paidCents != o.total {
		t.Fatalf("order = %+v, want NEEDS_FULFILLMENT / KEY_COUNT_MISMATCH with the payment recorded", got)
	}
	if sold, reserved := e.keysOf(o.id, "SOLD"), e.keysOf(o.id, "RESERVED"); sold != 0 || reserved != 0 {
		t.Errorf("keys: %d SOLD, %d RESERVED; want the sale rolled back and the keys released", sold, reserved)
	}
	if !e.alerted(o.id) {
		t.Errorf("no alert: %s", e.logs)
	}
	e.checkCounters()
}

func TestWebhook_RacesTheSessionExpiry(t *testing.T) {
	t.Parallel()
	// Success and expiry for the same order arrive at once: the order row lock
	// serialises them, and whichever wins, the buyer's payment is never lost.
	for round := range 5 {
		e := newEnv(t)
		e.product(1, 1999, 1)
		o := e.placeOrder("buyer", line{productID(1), 1, 1999})
		done := make(chan int, 2)
		go func() { done <- e.webhook("evt_paid", payment.EventSessionCompleted, o.paid(o.total, "eur")) }()
		go func() { done <- e.webhook("evt_exp", payment.EventSessionExpired, o.expired()) }()
		for range 2 {
			if code := <-done; code != http.StatusOK {
				t.Fatalf("round %d: webhook = %d", round, code)
			}
		}
		if got := e.orderState(o.id); got.status != "COMPLETED" {
			t.Errorf("round %d: order = %+v, want COMPLETED either way", round, got)
		}
		e.checkCounters()
	}
}
