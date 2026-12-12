package payment

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"testing"
	"time"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment/stripefake"
)

func newTestStripe(t *testing.T, timeout time.Duration) (*Stripe, *stripefake.Server) {
	t.Helper()
	fake := stripefake.New()
	t.Cleanup(fake.Close)
	return NewStripe(StripeConfig{
		SecretKey:     "sk_test_fake",
		WebhookSecret: testWebhookSecret,
		BaseURL:       fake.URL,
		Timeout:       timeout,
	}), fake
}

func TestStripeContract(t *testing.T) {
	runContract(t, func(t *testing.T) harness {
		p, fake := newTestStripe(t, CallTimeout)
		return harness{
			provider: p,
			pay: func(t *testing.T, id string) {
				t.Helper()
				if err := fake.Pay(id); err != nil {
					t.Fatal(err)
				}
			},
			down: func(*testing.T) { fake.FailWith(http.StatusInternalServerError) },
		}
	})
}

// The create call carries everything orders.md §1–2 asks for.
func TestStripeCreateRequest(t *testing.T) {
	p, fake := newTestStripe(t, CallTimeout)
	before := time.Now()
	if _, err := p.CreateSession(context.Background(), sampleInput("order-42")); err != nil {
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
	if got := time.Unix(exp, 0).Sub(before); got < SessionLifetime || got > SessionLifetime+2*time.Minute {
		t.Errorf("session lifetime = %v, want just over %v (the provider minimum)", got, SessionLifetime)
	}
}

// A provider that does not answer within the timeout is ErrUnavailable (edge case 5.12).
func TestStripeTimeout(t *testing.T) {
	p, fake := newTestStripe(t, 200*time.Millisecond)
	fake.Delay(2 * time.Second)
	start := time.Now()
	_, err := p.CreateSession(context.Background(), sampleInput("order-slow"))
	if !errors.Is(err, ErrUnavailable) {
		t.Fatalf("err = %v, want ErrUnavailable", err)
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
	}{
		{http.StatusTooManyRequests, true},
		{http.StatusInternalServerError, true},
		{http.StatusBadGateway, true},
		{http.StatusServiceUnavailable, true},
		{http.StatusBadRequest, false},
		{http.StatusUnauthorized, false},
	} {
		p, fake := newTestStripe(t, CallTimeout)
		fake.FailWith(c.status)
		_, err := p.CreateSession(context.Background(), sampleInput("order-err"))
		if err == nil {
			t.Fatalf("%d: no error", c.status)
		}
		if errors.Is(err, ErrUnavailable) != c.unavailable {
			t.Errorf("%d: errors.Is(err, ErrUnavailable) = %v, want %v (err %v)", c.status, !c.unavailable, c.unavailable, err)
		}
	}
}
