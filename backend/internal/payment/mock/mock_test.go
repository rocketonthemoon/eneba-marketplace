package mock_test

import (
	"testing"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment/mock"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment/paymenttest"
)

func TestMockContract(t *testing.T) {
	paymenttest.RunContract(t, func(t *testing.T) paymenttest.Harness {
		m := mock.New(paymenttest.WebhookSecret)
		return paymenttest.Harness{
			Provider: m,
			Pay: func(t *testing.T, id string) {
				t.Helper()
				if err := m.Pay(id); err != nil {
					t.Fatalf("Pay: %v", err)
				}
			},
			Down: func(*testing.T) { m.SetUnavailable(true) },
		}
	})
}

// With a checkout page set, the session URL is that page for the session
// (the dev mock payment page); without one it is the success URL.
func TestMockCheckoutPageURL(t *testing.T) {
	ctx := t.Context()
	plain := mock.New(paymenttest.WebhookSecret)
	s, err := plain.CreateCheckoutSession(ctx, paymenttest.SampleRequest("order-1"))
	if err != nil {
		t.Fatal(err)
	}
	if want := paymenttest.SampleRequest("order-1").SuccessURL; s.URL != want {
		t.Errorf("URL = %q, want the success URL %q", s.URL, want)
	}

	paged := mock.New(paymenttest.WebhookSecret)
	paged.SetCheckoutPage("http://localhost:5173/api/dev/mock-checkout")
	s, err = paged.CreateCheckoutSession(ctx, paymenttest.SampleRequest("order-2"))
	if err != nil {
		t.Fatal(err)
	}
	if want := "http://localhost:5173/api/dev/mock-checkout/" + s.ID; s.URL != want {
		t.Errorf("URL = %q, want %q", s.URL, want)
	}
	again, err := paged.GetCheckoutSession(ctx, s.ID)
	if err != nil || again.URL != s.URL {
		t.Errorf("GetCheckoutSession URL = %q (%v), want %q", again.URL, err, s.URL)
	}
}
