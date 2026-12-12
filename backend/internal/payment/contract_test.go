package payment

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"github.com/stripe/stripe-go/v87/webhook"
)

const testWebhookSecret = "whsec_test_contract_secret"

// harness is one adapter plus the test-only controls the contract needs.
type harness struct {
	provider Provider
	// pay completes a session as if the buyer paid on the provider's page.
	pay func(t *testing.T, sessionID string)
	// down makes every provider call fail as an outage would.
	down func(t *testing.T)
}

func sampleInput(orderID string) CreateSessionInput {
	return CreateSessionInput{
		OrderID: orderID,
		Lines: []Line{
			{Name: "The Witcher 3", UnitPriceCents: 1999, Quantity: 2},
			{Name: "Steam Gift Card 20 EUR", UnitPriceCents: 2000, Quantity: 1},
		},
		SuccessURL: "https://shop.example/orders/" + orderID + "/confirmation",
		CancelURL:  "https://shop.example/orders/" + orderID + "/confirmation?cancelled=1",
	}
}

// signed returns a Stripe-format event body for s and its Stripe signature
// header made at `at` with secret, using Stripe's own test signer.
func signed(t *testing.T, secret, eventID, eventType string, s Session, at time.Time) ([]byte, string) {
	t.Helper()
	body := EventPayload(eventID, eventType, s)
	p := webhook.GenerateTestSignedPayload(&webhook.UnsignedPayload{Payload: body, Secret: secret, Timestamp: at})
	return body, p.Header
}

// runContract is the behaviour every Provider must have (implementation.md PR 11:
// "both adapters pass the same interface test suite").
func runContract(t *testing.T, newHarness func(t *testing.T) harness) {
	ctx := context.Background()

	t.Run("create opens a card session for the order", func(t *testing.T) {
		h := newHarness(t)
		s, err := h.provider.CreateSession(ctx, sampleInput("order-1"))
		if err != nil {
			t.Fatalf("CreateSession: %v", err)
		}
		if s.ID == "" || s.URL == "" {
			t.Fatalf("session without id or url: %+v", s)
		}
		want := Session{ID: s.ID, URL: s.URL, OrderID: "order-1", Status: SessionOpen, AmountTotalCents: 1999*2 + 2000, Currency: "eur"}
		if s != want {
			t.Fatalf("session = %+v\nwant %+v", s, want)
		}
	})

	t.Run("create with the same order id returns the same session", func(t *testing.T) {
		h := newHarness(t)
		a, err := h.provider.CreateSession(ctx, sampleInput("order-2"))
		if err != nil {
			t.Fatal(err)
		}
		b, err := h.provider.CreateSession(ctx, sampleInput("order-2"))
		if err != nil {
			t.Fatal(err)
		}
		if a.ID != b.ID {
			t.Fatalf("two sessions for one order: %s, %s", a.ID, b.ID)
		}
	})

	t.Run("create rejects an empty or non-positive cart before calling the provider", func(t *testing.T) {
		h := newHarness(t)
		for name, in := range map[string]CreateSessionInput{
			"no order id": {Lines: sampleInput("x").Lines, SuccessURL: "https://a/s", CancelURL: "https://a/c"},
			"no lines":    {OrderID: "o", SuccessURL: "https://a/s", CancelURL: "https://a/c"},
			"zero price":  {OrderID: "o", Lines: []Line{{Name: "x", UnitPriceCents: 0, Quantity: 1}}, SuccessURL: "https://a/s", CancelURL: "https://a/c"},
			"zero qty":    {OrderID: "o", Lines: []Line{{Name: "x", UnitPriceCents: 100, Quantity: 0}}, SuccessURL: "https://a/s", CancelURL: "https://a/c"},
			"no urls":     {OrderID: "o", Lines: []Line{{Name: "x", UnitPriceCents: 100, Quantity: 1}}},
		} {
			if _, err := h.provider.CreateSession(ctx, in); err == nil || errors.Is(err, ErrUnavailable) {
				t.Errorf("%s: err = %v, want a validation error", name, err)
			}
		}
	})

	t.Run("get reads the session; paying completes it", func(t *testing.T) {
		h := newHarness(t)
		s, err := h.provider.CreateSession(ctx, sampleInput("order-3"))
		if err != nil {
			t.Fatal(err)
		}
		got, err := h.provider.GetSession(ctx, s.ID)
		if err != nil || got.Status != SessionOpen || got.Paid {
			t.Fatalf("GetSession before paying = %+v, %v", got, err)
		}
		h.pay(t, s.ID)
		got, err = h.provider.GetSession(ctx, s.ID)
		if err != nil {
			t.Fatal(err)
		}
		if got.Status != SessionComplete || !got.Paid || got.PaymentID == "" || got.OrderID != "order-3" || got.AmountTotalCents != s.AmountTotalCents {
			t.Fatalf("GetSession after paying = %+v", got)
		}
	})

	t.Run("expire closes an open session", func(t *testing.T) {
		h := newHarness(t)
		s, err := h.provider.CreateSession(ctx, sampleInput("order-4"))
		if err != nil {
			t.Fatal(err)
		}
		got, err := h.provider.ExpireSession(ctx, s.ID)
		if err != nil || got.Status != SessionExpired || got.Paid {
			t.Fatalf("ExpireSession = %+v, %v", got, err)
		}
		got, err = h.provider.GetSession(ctx, s.ID)
		if err != nil || got.Status != SessionExpired {
			t.Fatalf("GetSession after expiry = %+v, %v", got, err)
		}
	})

	t.Run("expire of a paid session fails and leaves it paid", func(t *testing.T) {
		h := newHarness(t)
		s, err := h.provider.CreateSession(ctx, sampleInput("order-5"))
		if err != nil {
			t.Fatal(err)
		}
		h.pay(t, s.ID)
		if _, err := h.provider.ExpireSession(ctx, s.ID); err == nil || errors.Is(err, ErrUnavailable) {
			t.Fatalf("ExpireSession on a paid session: err = %v, want a non-retryable error", err)
		}
		got, err := h.provider.GetSession(ctx, s.ID)
		if err != nil || !got.Paid {
			t.Fatalf("paid session changed: %+v, %v", got, err)
		}
	})

	t.Run("unknown session is ErrNotFound", func(t *testing.T) {
		h := newHarness(t)
		if _, err := h.provider.GetSession(ctx, "cs_does_not_exist"); !errors.Is(err, ErrNotFound) {
			t.Errorf("GetSession: err = %v, want ErrNotFound", err)
		}
		if _, err := h.provider.ExpireSession(ctx, "cs_does_not_exist"); !errors.Is(err, ErrNotFound) {
			t.Errorf("ExpireSession: err = %v, want ErrNotFound", err)
		}
	})

	t.Run("an outage is ErrUnavailable", func(t *testing.T) {
		h := newHarness(t)
		s, err := h.provider.CreateSession(ctx, sampleInput("order-6"))
		if err != nil {
			t.Fatal(err)
		}
		h.down(t)
		if _, err := h.provider.CreateSession(ctx, sampleInput("order-7")); !errors.Is(err, ErrUnavailable) {
			t.Errorf("CreateSession: err = %v, want ErrUnavailable", err)
		}
		if _, err := h.provider.GetSession(ctx, s.ID); !errors.Is(err, ErrUnavailable) {
			t.Errorf("GetSession: err = %v, want ErrUnavailable", err)
		}
		if _, err := h.provider.ExpireSession(ctx, s.ID); !errors.Is(err, ErrUnavailable) {
			t.Errorf("ExpireSession: err = %v, want ErrUnavailable", err)
		}
	})

	t.Run("a signed completed event is verified and decoded", func(t *testing.T) {
		h := newHarness(t)
		s := Session{ID: "cs_1", OrderID: "order-8", Status: SessionComplete, Paid: true, AmountTotalCents: 5998, Currency: "eur", PaymentID: "pi_1"}
		body, header := signed(t, testWebhookSecret, "evt_1", EventSessionCompleted, s, time.Now())
		ev, err := h.provider.VerifyWebhook(body, header)
		if err != nil {
			t.Fatalf("VerifyWebhook: %v", err)
		}
		if ev.ID != "evt_1" || ev.Type != EventSessionCompleted || ev.Session == nil {
			t.Fatalf("event = %+v", ev)
		}
		if *ev.Session != s {
			t.Fatalf("session = %+v\nwant %+v", *ev.Session, s)
		}
	})

	t.Run("an event that is not about a session has no session", func(t *testing.T) {
		h := newHarness(t)
		body := []byte(`{"id":"evt_2","object":"event","type":"payment_intent.payment_failed","data":{"object":{"id":"pi_2","object":"payment_intent"}}}`)
		p := webhook.GenerateTestSignedPayload(&webhook.UnsignedPayload{Payload: body, Secret: testWebhookSecret})
		ev, err := h.provider.VerifyWebhook(body, p.Header)
		if err != nil {
			t.Fatalf("VerifyWebhook: %v", err)
		}
		if ev.ID != "evt_2" || ev.Type != "payment_intent.payment_failed" || ev.Session != nil {
			t.Fatalf("event = %+v", ev)
		}
	})

	t.Run("bad, stale or missing signatures are rejected", func(t *testing.T) {
		h := newHarness(t)
		s := Session{ID: "cs_1", OrderID: "order-9", Status: SessionComplete, Paid: true, AmountTotalCents: 100, Currency: "eur"}
		body, header := signed(t, testWebhookSecret, "evt_3", EventSessionCompleted, s, time.Now())
		tampered := append([]byte(nil), body...)
		var obj map[string]any
		if err := json.Unmarshal(body, &obj); err != nil {
			t.Fatal(err)
		}
		tampered = []byte(string(tampered[:len(tampered)-1]) + ` ,"x":1}`)
		_, wrongSecret := signed(t, "whsec_someone_else", "evt_3", EventSessionCompleted, s, time.Now())
		staleBody, stale := signed(t, testWebhookSecret, "evt_3", EventSessionCompleted, s, time.Now().Add(-SignatureTolerance-time.Minute))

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
			if _, err := h.provider.VerifyWebhook(c.body, c.header); !errors.Is(err, ErrInvalidSignature) {
				t.Errorf("%s: err = %v, want ErrInvalidSignature", c.name, err)
			}
		}
		// Inside the window is fine.
		okBody, okHeader := signed(t, testWebhookSecret, "evt_4", EventSessionCompleted, s, time.Now().Add(-SignatureTolerance+time.Minute))
		if _, err := h.provider.VerifyWebhook(okBody, okHeader); err != nil {
			t.Errorf("4-minute-old signature: %v", err)
		}
	})
}
