package payment

import (
	"errors"
	"fmt"
)

// ErrInvalidRequest marks a request refused before calling any provider.
var ErrInvalidRequest = errors.New("payment: invalid session input")

// Validate checks a CheckoutRequest before any provider is called and
// returns its total in cents. Adapters call it first.
func Validate(in CheckoutRequest) (int64, error) {
	if in.OrderID == "" {
		return 0, fmt.Errorf("%w: missing order id", ErrInvalidRequest)
	}
	if in.SuccessURL == "" || in.CancelURL == "" {
		return 0, fmt.Errorf("%w: missing success or cancel url", ErrInvalidRequest)
	}
	if in.ExpiresAt.IsZero() {
		return 0, fmt.Errorf("%w: missing session expiry", ErrInvalidRequest)
	}
	if len(in.Lines) == 0 {
		return 0, fmt.Errorf("%w: no lines", ErrInvalidRequest)
	}
	var total int64
	for i, l := range in.Lines {
		if l.Name == "" || l.UnitPriceCents <= 0 || l.Quantity <= 0 {
			return 0, fmt.Errorf("%w: line %d needs a name, a positive price and a positive quantity", ErrInvalidRequest, i)
		}
		total += l.UnitPriceCents * l.Quantity
	}
	return total, nil
}
