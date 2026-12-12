package payment

import (
	"context"
	"testing"
)

func TestMockContract(t *testing.T) {
	runContract(t, func(t *testing.T) harness {
		m := NewMock(testWebhookSecret)
		return harness{
			provider: m,
			pay: func(t *testing.T, id string) {
				t.Helper()
				if err := m.Pay(id); err != nil {
					t.Fatalf("Pay: %v", err)
				}
			},
			down: func(*testing.T) { m.SetUnavailable(true) },
		}
	})
}

// The mock signs like Stripe: its own events pass Stripe's verifier.
func TestMockEventsPassStripeVerification(t *testing.T) {
	m := NewMock(testWebhookSecret)
	s, err := m.CreateSession(context.Background(), sampleInput("order-x"))
	if err != nil {
		t.Fatal(err)
	}
	if err := m.Pay(s.ID); err != nil {
		t.Fatal(err)
	}
	body, header, err := m.SignedEvent("evt_mock_1", EventSessionCompleted, s.ID)
	if err != nil {
		t.Fatal(err)
	}
	st := NewStripe(StripeConfig{SecretKey: "sk_test_unused", WebhookSecret: testWebhookSecret})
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
