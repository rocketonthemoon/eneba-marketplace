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
