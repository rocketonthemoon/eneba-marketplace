// Package paymenttest is the behaviour every payment.PaymentProvider must
// have (implementation.md PR 11: "both adapters pass the same interface test
// suite"), plus helpers to sign webhooks like Stripe in tests.
package paymenttest

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"github.com/stripe/stripe-go/v87/webhook"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment"
)

// WebhookSecret is the secret the contract signs its webhooks with.
const WebhookSecret = "whsec_test_contract_secret"

// Harness is one adapter plus the test-only controls the contract needs.
type Harness struct {
	Provider payment.PaymentProvider
	// Pay completes a session as if the buyer paid on the provider's page.
	Pay func(t *testing.T, sessionID string)
	// Down makes every provider call fail as an outage would.
	Down func(t *testing.T)
}

// SampleExpiry is the session end SampleRequest uses: fixed for the whole
// run, as orders fixes it per order, so a repeated request is identical.
var SampleExpiry = time.Now().Add(46 * time.Minute).Truncate(time.Second)

// SampleRequest is a two-line cart for orderID with the US-4.3 return URLs.
func SampleRequest(orderID string) payment.CheckoutRequest {
	return payment.CheckoutRequest{
		OrderID:   orderID,
		ExpiresAt: SampleExpiry,
		Lines: []payment.Line{
			{Name: "The Witcher 3", UnitPriceCents: 1999, Quantity: 2},
			{Name: "Steam Gift Card 20 EUR", UnitPriceCents: 2000, Quantity: 1},
		},
		SuccessURL: "https://shop.example/orders/" + orderID + "/confirmation",
		CancelURL:  "https://shop.example/orders/" + orderID + "/confirmation?cancelled=1",
	}
}

// SignedEventSpec describes a synthetic webhook event to sign in tests.
type SignedEventSpec struct {
	Secret    string
	EventID   string
	EventType string
	Session   payment.CheckoutSession
	At        time.Time
}

// SignEvent returns a Stripe-format event body and its Stripe signature header
// using Stripe's own test signer.
func SignEvent(t *testing.T, spec SignedEventSpec) ([]byte, string) {
	t.Helper()
	body := payment.EventPayload(spec.EventID, spec.EventType, spec.Session)
	p := webhook.GenerateTestSignedPayload(&webhook.UnsignedPayload{
		Payload:   body,
		Secret:    spec.Secret,
		Timestamp: spec.At,
	})
	return body, p.Header
}

// RunContract runs the shared suite against adapters made by newHarness,
// one fresh adapter per subtest.
func RunContract(t *testing.T, newHarness func(t *testing.T) Harness) {
	ctx := context.Background()
	runCreationContract(t, ctx, newHarness)
	runLifecycleContract(t, ctx, newHarness)
	runWebhookContract(t, newHarness)
}

func runCreationContract(t *testing.T, ctx context.Context, newHarness func(t *testing.T) Harness) {
	t.Run("create opens a card session for the order", func(t *testing.T) {
		testCreateOpensSession(t, ctx, newHarness(t))
	})
	t.Run("create with the same order id returns the same session", func(t *testing.T) {
		testCreateIdempotent(t, ctx, newHarness(t))
	})
	t.Run("the same order id with a changed request is refused, not retried", func(t *testing.T) {
		testCreateChangedRequestRefused(t, ctx, newHarness(t))
	})
	t.Run("create rejects an empty or non-positive cart before calling the provider", func(t *testing.T) {
		testCreateRejectsInvalidCart(t, ctx, newHarness(t))
	})
}

func runLifecycleContract(t *testing.T, ctx context.Context, newHarness func(t *testing.T) Harness) {
	t.Run("get reads the session; paying completes it", func(t *testing.T) {
		testGetAndPayCompletesSession(t, ctx, newHarness(t))
	})
	t.Run("expire closes an open session", func(t *testing.T) {
		testExpireClosesOpenSession(t, ctx, newHarness(t))
	})
	t.Run("expire of a paid session fails and leaves it paid", func(t *testing.T) {
		testExpirePaidSessionFails(t, ctx, newHarness(t))
	})
	t.Run("unknown session is payment.ErrNotFound", func(t *testing.T) {
		testUnknownSessionNotFound(t, ctx, newHarness(t))
	})
	t.Run("an outage is payment.ErrUnavailable", func(t *testing.T) {
		testOutageReturnsUnavailable(t, ctx, newHarness(t))
	})
}

func runWebhookContract(t *testing.T, newHarness func(t *testing.T) Harness) {
	t.Run("a signed completed event is verified and decoded", func(t *testing.T) {
		testVerifySignedCompletedEvent(t, newHarness(t))
	})
	t.Run("an event that is not about a session has no session", func(t *testing.T) {
		testVerifyNonSessionEvent(t, newHarness(t))
	})
	t.Run("bad, stale or missing signatures are rejected", func(t *testing.T) {
		testVerifyRejectsInvalidSignatures(t, newHarness(t))
	})
}

func testCreateOpensSession(t *testing.T, ctx context.Context, h Harness) {
	s, err := h.Provider.CreateCheckoutSession(ctx, SampleRequest("order-1"))
	if err != nil {
		t.Fatalf("CreateCheckoutSession: %v", err)
	}
	if s.ID == "" || s.URL == "" {
		t.Fatalf("session without id or url: %+v", s)
	}
	want := payment.CheckoutSession{
		ID: s.ID, URL: s.URL, OrderID: "order-1",
		Status: payment.SessionOpen, AmountTotalCents: 1999*2 + 2000, Currency: "eur",
	}
	if s != want {
		t.Fatalf("session = %+v\nwant %+v", s, want)
	}
}

func testCreateIdempotent(t *testing.T, ctx context.Context, h Harness) {
	a, err := h.Provider.CreateCheckoutSession(ctx, SampleRequest("order-2"))
	if err != nil {
		t.Fatal(err)
	}
	b, err := h.Provider.CreateCheckoutSession(ctx, SampleRequest("order-2"))
	if err != nil {
		t.Fatal(err)
	}
	if a.ID != b.ID {
		t.Fatalf("two sessions for one order: %s, %s", a.ID, b.ID)
	}
}

func isNonRetryableError(err error) bool {
	return err != nil && !errors.Is(err, payment.ErrUnavailable)
}

func testCreateChangedRequestRefused(t *testing.T, ctx context.Context, h Harness) {
	first := SampleRequest("order-2b")
	if _, err := h.Provider.CreateCheckoutSession(ctx, first); err != nil {
		t.Fatal(err)
	}
	later := first
	later.ExpiresAt = first.ExpiresAt.Add(time.Minute)
	fewer := first
	fewer.Lines = first.Lines[:1]
	for name, in := range map[string]payment.CheckoutRequest{"later expiry": later, "fewer lines": fewer} {
		if _, err := h.Provider.CreateCheckoutSession(ctx, in); !isNonRetryableError(err) {
			t.Errorf("%s: err = %v, want a non-retryable error", name, err)
		}
	}
}

func testCreateRejectsInvalidCart(t *testing.T, ctx context.Context, h Harness) {
	for name, in := range map[string]payment.CheckoutRequest{
		"no order id": {Lines: SampleRequest("x").Lines, SuccessURL: "https://a/s", CancelURL: "https://a/c"},
		"no lines":    {OrderID: "o", SuccessURL: "https://a/s", CancelURL: "https://a/c"},
		"zero price":  {OrderID: "o", Lines: []payment.Line{{Name: "x", UnitPriceCents: 0, Quantity: 1}}, SuccessURL: "https://a/s", CancelURL: "https://a/c"},
		"zero qty":    {OrderID: "o", Lines: []payment.Line{{Name: "x", UnitPriceCents: 100, Quantity: 0}}, SuccessURL: "https://a/s", CancelURL: "https://a/c"},
		"no urls":     {OrderID: "o", Lines: []payment.Line{{Name: "x", UnitPriceCents: 100, Quantity: 1}}, ExpiresAt: SampleExpiry},
		"no expiry":   {OrderID: "o", Lines: []payment.Line{{Name: "x", UnitPriceCents: 100, Quantity: 1}}, SuccessURL: "https://a/s", CancelURL: "https://a/c"},
	} {
		if _, err := h.Provider.CreateCheckoutSession(ctx, in); !isNonRetryableError(err) {
			t.Errorf("%s: err = %v, want a validation error", name, err)
		}
	}
}

func testGetAndPayCompletesSession(t *testing.T, ctx context.Context, h Harness) {
	s, err := h.Provider.CreateCheckoutSession(ctx, SampleRequest("order-3"))
	if err != nil {
		t.Fatal(err)
	}
	got, err := h.Provider.GetCheckoutSession(ctx, s.ID)
	if err != nil {
		t.Fatalf("GetCheckoutSession before paying: %v", err)
	}
	if got.Status != payment.SessionOpen || got.Paid {
		t.Fatalf("GetCheckoutSession before paying = %+v", got)
	}
	h.Pay(t, s.ID)
	got, err = h.Provider.GetCheckoutSession(ctx, s.ID)
	if err != nil {
		t.Fatal(err)
	}
	if !isCompletedSessionForOrder(got, "order-3", s.AmountTotalCents) {
		t.Fatalf("GetCheckoutSession after paying = %+v", got)
	}
}

func isCompletedSessionForOrder(got payment.CheckoutSession, orderID string, wantCents int64) bool {
	if got.Status != payment.SessionComplete || !got.Paid {
		return false
	}
	if got.PaymentID == "" || got.OrderID != orderID {
		return false
	}
	return got.AmountTotalCents == wantCents
}

func testExpireClosesOpenSession(t *testing.T, ctx context.Context, h Harness) {
	s, err := h.Provider.CreateCheckoutSession(ctx, SampleRequest("order-4"))
	if err != nil {
		t.Fatal(err)
	}
	got, err := h.Provider.ExpireCheckoutSession(ctx, s.ID)
	if err != nil {
		t.Fatalf("ExpireCheckoutSession: %v", err)
	}
	if got.Status != payment.SessionExpired || got.Paid {
		t.Fatalf("ExpireCheckoutSession = %+v", got)
	}
	got, err = h.Provider.GetCheckoutSession(ctx, s.ID)
	if err != nil || got.Status != payment.SessionExpired {
		t.Fatalf("GetCheckoutSession after expiry = %+v, %v", got, err)
	}
}

func testExpirePaidSessionFails(t *testing.T, ctx context.Context, h Harness) {
	s, err := h.Provider.CreateCheckoutSession(ctx, SampleRequest("order-5"))
	if err != nil {
		t.Fatal(err)
	}
	h.Pay(t, s.ID)
	if _, err := h.Provider.ExpireCheckoutSession(ctx, s.ID); !isNonRetryableError(err) {
		t.Fatalf("ExpireCheckoutSession on a paid session: err = %v, want a non-retryable error", err)
	}
	got, err := h.Provider.GetCheckoutSession(ctx, s.ID)
	if err != nil || !got.Paid {
		t.Fatalf("paid session changed: %+v, %v", got, err)
	}
}

func testUnknownSessionNotFound(t *testing.T, ctx context.Context, h Harness) {
	if _, err := h.Provider.GetCheckoutSession(ctx, "cs_does_not_exist"); !errors.Is(err, payment.ErrNotFound) {
		t.Errorf("GetCheckoutSession: err = %v, want payment.ErrNotFound", err)
	}
	if _, err := h.Provider.ExpireCheckoutSession(ctx, "cs_does_not_exist"); !errors.Is(err, payment.ErrNotFound) {
		t.Errorf("ExpireCheckoutSession: err = %v, want payment.ErrNotFound", err)
	}
}

func testOutageReturnsUnavailable(t *testing.T, ctx context.Context, h Harness) {
	s, err := h.Provider.CreateCheckoutSession(ctx, SampleRequest("order-6"))
	if err != nil {
		t.Fatal(err)
	}
	h.Down(t)
	if _, err := h.Provider.CreateCheckoutSession(ctx, SampleRequest("order-7")); !errors.Is(err, payment.ErrUnavailable) {
		t.Errorf("CreateCheckoutSession: err = %v, want payment.ErrUnavailable", err)
	}
	if _, err := h.Provider.GetCheckoutSession(ctx, s.ID); !errors.Is(err, payment.ErrUnavailable) {
		t.Errorf("GetCheckoutSession: err = %v, want payment.ErrUnavailable", err)
	}
	if _, err := h.Provider.ExpireCheckoutSession(ctx, s.ID); !errors.Is(err, payment.ErrUnavailable) {
		t.Errorf("ExpireCheckoutSession: err = %v, want payment.ErrUnavailable", err)
	}
}

func testVerifySignedCompletedEvent(t *testing.T, h Harness) {
	s := payment.CheckoutSession{
		ID: "cs_1", OrderID: "order-8", Status: payment.SessionComplete,
		Paid: true, AmountTotalCents: 5998, Currency: "eur", PaymentID: "pi_1",
	}
	body, header := SignEvent(t, SignedEventSpec{
		Secret: WebhookSecret, EventID: "evt_1", EventType: payment.EventSessionCompleted, Session: s, At: time.Now(),
	})
	ev, err := h.Provider.VerifyWebhook(body, header)
	if err != nil {
		t.Fatalf("VerifyWebhook: %v", err)
	}
	if ev.ID != "evt_1" || ev.Type != payment.EventSessionCompleted {
		t.Fatalf("event metadata = %+v", ev)
	}
	if ev.Session == nil || *ev.Session != s {
		t.Fatalf("session = %+v\nwant %+v", ev.Session, s)
	}
}

func testVerifyNonSessionEvent(t *testing.T, h Harness) {
	body := []byte(`{"id":"evt_2","object":"event","type":"payment_intent.payment_failed","data":{"object":{"id":"pi_2","object":"payment_intent"}}}`)
	p := webhook.GenerateTestSignedPayload(&webhook.UnsignedPayload{Payload: body, Secret: WebhookSecret})
	ev, err := h.Provider.VerifyWebhook(body, p.Header)
	if err != nil {
		t.Fatalf("VerifyWebhook: %v", err)
	}
	if ev.ID != "evt_2" || ev.Type != "payment_intent.payment_failed" {
		t.Fatalf("event metadata = %+v", ev)
	}
	if ev.Session != nil {
		t.Fatalf("expected nil session, got %+v", ev.Session)
	}
}

func testVerifyRejectsInvalidSignatures(t *testing.T, h Harness) {
	s := payment.CheckoutSession{ID: "cs_1", OrderID: "order-9", Status: payment.SessionComplete, Paid: true, AmountTotalCents: 100, Currency: "eur"}
	body, header := SignEvent(t, SignedEventSpec{
		Secret: WebhookSecret, EventID: "evt_3", EventType: payment.EventSessionCompleted, Session: s, At: time.Now(),
	})
	var obj map[string]any
	if err := json.Unmarshal(body, &obj); err != nil {
		t.Fatal(err)
	}
	tampered := []byte(string(body[:len(body)-1]) + ` ,"x":1}`)
	_, wrongSecret := SignEvent(t, SignedEventSpec{
		Secret: "whsec_someone_else", EventID: "evt_3", EventType: payment.EventSessionCompleted, Session: s, At: time.Now(),
	})
	staleBody, stale := SignEvent(t, SignedEventSpec{
		Secret: WebhookSecret, EventID: "evt_3", EventType: payment.EventSessionCompleted, Session: s,
		At: time.Now().Add(-payment.SignatureTolerance - time.Minute),
	})

	cases := []struct {
		name   string
		body   []byte
		header string
	}{
		{"tampered body", tampered, header},
		{"wrong secret", body, wrongSecret},
		{"older than 5 minutes", staleBody, stale},
		{"no header", body, ""},
		{"garbage header", body, "t=abc,v1=zz"},
	}
	for _, c := range cases {
		if _, err := h.Provider.VerifyWebhook(c.body, c.header); !errors.Is(err, payment.ErrInvalidSignature) {
			t.Errorf("%s: err = %v, want payment.ErrInvalidSignature", c.name, err)
		}
	}
	// Inside the window is fine.
	okBody, okHeader := SignEvent(t, SignedEventSpec{
		Secret: WebhookSecret, EventID: "evt_4", EventType: payment.EventSessionCompleted, Session: s,
		At: time.Now().Add(-payment.SignatureTolerance + time.Minute),
	})
	if _, err := h.Provider.VerifyWebhook(okBody, okHeader); err != nil {
		t.Errorf("4-minute-old signature: %v", err)
	}
}
