package payment

import (
	"errors"
	"fmt"
)

// errInvalidInput marks a request we refuse before calling any provider.
var errInvalidInput = errors.New("payment: invalid session input")

// validate checks a CreateSessionInput and returns its total in cents.
func validate(in CreateSessionInput) (int64, error) {
	if in.OrderID == "" {
		return 0, fmt.Errorf("%w: missing order id", errInvalidInput)
	}
	if in.SuccessURL == "" || in.CancelURL == "" {
		return 0, fmt.Errorf("%w: missing success or cancel url", errInvalidInput)
	}
	if len(in.Lines) == 0 {
		return 0, fmt.Errorf("%w: no lines", errInvalidInput)
	}
	var total int64
	for i, l := range in.Lines {
		if l.Name == "" || l.UnitPriceCents <= 0 || l.Quantity <= 0 {
			return 0, fmt.Errorf("%w: line %d needs a name, a positive price and a positive quantity", errInvalidInput, i)
		}
		total += l.UnitPriceCents * l.Quantity
	}
	return total, nil
}
