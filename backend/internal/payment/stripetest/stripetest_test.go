package stripetest_test

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"testing"
	"time"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment/mock"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment/paymenttest"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment/stripefake"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment/stripetest"
)

func newTestStripe(t *testing.T, timeout time.Duration) (*stripetest.Provider, *stripefake.Server) {
	t.Helper()
	fake := stripefake.New()
	t.Cleanup(fake.Close)
	return stripetest.New(stripetest.Config{
		SecretKey:     "sk_test_fake",
		WebhookSecret: paymenttest.WebhookSecret,
		BaseURL:       fake.URL,
		Timeout:       timeout,
	}), fake
}

func TestStripeContract(t *testing.T) {
	paymenttest.RunContract(t, func(t *testing.T) paymenttest.Harness {
		p, fake := newTestStripe(t, payment.CallTimeout)
		return paymenttest.Harness{
			Provider: p,
			Pay: func(t *testing.T, id string) {
				t.Helper()
				if err := fake.Pay(id); err != nil {
					t.Fatal(err)
				}
			},
			Down: func(*testing.T) { fake.FailWith(http.StatusInternalServerError) },
		}
	})
}

// The create call carries everything orders.md §1–2 asks for.
func TestStripeCreateRequest(t *testing.T) {
	p, fake := newTestStripe(t, payment.CallTimeout)
	if _, err := p.CreateCheckoutSession(context.Background(), paymenttest.SampleRequest("order-42")); err != nil {
		t.Fatal(err)
	}
	reqs := fake.Creates()
	if len(reqs) != 1 {
		t.Fatalf("%d create requests, want 1", len(reqs))
	}
	r := reqs[0]
	if r.IdempotencyKey != "order-42" {
		t.Errorf("Idempotency-Key = %q, want the order id", r.IdempotencyKey)
	}
	if r.Authorization != "Bearer sk_test_fake" {
		t.Errorf("Authorization = %q", r.Authorization)
	}
	if missing := stripefake.FormHas(r.Form, map[string]string{
		"mode":                                          "payment",
		"client_reference_id":                           "order-42",
		"allowed_payment_method_types[0]":               "card",
		"success_url":                                   "https://shop.example/orders/order-42/confirmation",
		"cancel_url":                                    "https://shop.example/orders/order-42/confirmation?cancelled=1",
		"line_items[0][quantity]":                       "2",
		"line_items[0][price_data][currency]":           "eur",
		"line_items[0][price_data][unit_amount]":        "1999",
		"line_items[0][price_data][product_data][name]": "The Witcher 3",
		"line_items[1][quantity]":                       "1",
		"line_items[1][price_data][unit_amount]":        "2000",
	}); len(missing) > 0 {
		t.Errorf("create form is missing %v", missing)
	}
	if r.Form.Get("allowed_payment_method_types[1]") != "" {
		t.Errorf("more than one payment method type: %v", r.Form["allowed_payment_method_types[1]"])
	}
	exp, err := strconv.ParseInt(r.Form.Get("expires_at"), 10, 64)
	if err != nil {
		t.Fatalf("expires_at = %q", r.Form.Get("expires_at"))
	}
	if exp != paymenttest.SampleExpiry.Unix() {
		t.Errorf("expires_at = %d, want the request's ExpiresAt %d", exp, paymenttest.SampleExpiry.Unix())
	}
}

// A provider that does not answer within the timeout is payment.ErrUnavailable (edge case 5.12).
func TestStripeTimeout(t *testing.T) {
	p, fake := newTestStripe(t, 200*time.Millisecond)
	fake.Delay(2 * time.Second)
	start := time.Now()
	_, err := p.CreateCheckoutSession(context.Background(), paymenttest.SampleRequest("order-slow"))
	if !errors.Is(err, payment.ErrUnavailable) {
		t.Fatalf("err = %v, want payment.ErrUnavailable", err)
	}
	if took := time.Since(start); took > time.Second {
		t.Fatalf("took %v; the timeout is 200ms and nothing may be retried", took)
	}
	if n := len(fake.Creates()); n > 0 {
		t.Logf("fake saw %d create(s) after the client gave up", n)
	}
}

// Rate limiting and 5xx are outages; other 4xx are not.
func TestStripeErrorMapping(t *testing.T) {
	for _, c := range []struct {
		status      int
		unavailable bool
		inProgress  bool
	}{
		{http.StatusTooManyRequests, true, false},
		{http.StatusConflict, true, true},
		{http.StatusInternalServerError, true, false},
		{http.StatusBadGateway, true, false},
		{http.StatusServiceUnavailable, true, false},
		{http.StatusBadRequest, false, false},
		{http.StatusUnauthorized, false, false},
	} {
		p, fake := newTestStripe(t, payment.CallTimeout)
		fake.FailWith(c.status)
		_, err := p.CreateCheckoutSession(context.Background(), paymenttest.SampleRequest("order-err"))
		if err == nil {
			t.Fatalf("%d: no error", c.status)
		}
		if errors.Is(err, payment.ErrUnavailable) != c.unavailable {
			t.Errorf("%d: errors.Is(err, payment.ErrUnavailable) = %v, want %v (err %v)", c.status, !c.unavailable, c.unavailable, err)
		}
		if errors.Is(err, payment.ErrSessionInProgress) != c.inProgress {
			t.Errorf("%d: errors.Is(err, payment.ErrSessionInProgress) = %v, want %v (err %v)", c.status, !c.inProgress, c.inProgress, err)
		}
	}
}

// The mock signs like Stripe: its own events pass Stripe's verifier.
func TestMockEventsPassStripeVerification(t *testing.T) {
	m := mock.New(paymenttest.WebhookSecret)
	s, err := m.CreateCheckoutSession(context.Background(), paymenttest.SampleRequest("order-x"))
	if err != nil {
		t.Fatal(err)
	}
	if err := m.Pay(s.ID); err != nil {
		t.Fatal(err)
	}
	body, header, err := m.SignedEvent("evt_mock_1", payment.EventSessionCompleted, s.ID)
	if err != nil {
		t.Fatal(err)
	}
	st := stripetest.New(stripetest.Config{SecretKey: "sk_test_unused", WebhookSecret: paymenttest.WebhookSecret})
	ev, err := st.VerifyWebhook(body, header)
	if err != nil {
		t.Fatalf("Stripe rejected the mock's event: %v", err)
	}
	if ev.Session == nil || !ev.Session.Paid || ev.Session.OrderID != "order-x" || ev.Session.PaymentID != "pi_mock_"+s.ID {
		t.Fatalf("event = %+v, session %+v", ev, ev.Session)
	}
	mine, err := m.VerifyWebhook(body, header)
	if err != nil || *mine.Session != *ev.Session {
		t.Fatalf("mock and Stripe decode differently: %+v vs %+v (%v)", mine.Session, ev.Session, err)
	}
}

// An empty secret would make signatures forgeable, so it verifies nothing.
func TestEmptyWebhookSecretRejectsEverything(t *testing.T) {
	s := payment.CheckoutSession{ID: "cs_1", OrderID: "o", Status: payment.SessionComplete, Paid: true, AmountTotalCents: 1, Currency: "eur"}
	body, header := paymenttest.SignEvent(t, paymenttest.SignedEventSpec{
		Secret: "", EventID: "evt_empty", EventType: payment.EventSessionCompleted, Session: s, At: time.Now(),
	})
	for name, p := range map[string]payment.PaymentProvider{
		"mock":   mock.New(""),
		"stripe": stripetest.New(stripetest.Config{SecretKey: "sk_test_unused"}),
	} {
		if _, err := p.VerifyWebhook(body, header); !errors.Is(err, payment.ErrInvalidSignature) {
			t.Errorf("%s: err = %v, want ErrInvalidSignature", name, err)
		}
	}
}
