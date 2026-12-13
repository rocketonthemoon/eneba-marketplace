package orders

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"

	"github.com/google/uuid"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/auth"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
)

// checkoutRequest is the body of POST /api/orders/checkout (orders.md §1).
type checkoutRequest struct {
	Items          []cartLine `json:"items"`
	WaiverAccepted bool       `json:"waiverAccepted"`
}

// cartLine is one line as the cart showed it. UnitPriceCents is only
// compared with the database price, never charged.
type cartLine struct {
	ProductID      string `json:"productId"`
	Quantity       int    `json:"quantity"`
	UnitPriceCents int64  `json:"unitPriceCents"`
}

// line is a validated cart line.
type line struct {
	productID      uuid.UUID
	quantity       int
	unitPriceCents int64
}

type fieldError struct {
	Field  string `json:"field"`
	Reason string `json:"reason"`
}

// validate checks the lines (400 VALIDATION_FAILED); the waiver is checked
// apart, because it has its own code.
func (req checkoutRequest) validate() ([]line, []fieldError) {
	switch {
	case len(req.Items) == 0:
		return nil, []fieldError{{Field: "items", Reason: "required"}}
	case len(req.Items) > MaxLines:
		return nil, []fieldError{{Field: "items", Reason: "too_many"}}
	}
	lines := make([]line, 0, len(req.Items))
	problems := []fieldError{}
	seen := make(map[uuid.UUID]bool, len(req.Items))
	for i, it := range req.Items {
		field := fmt.Sprintf("items[%d]", i)
		id, err := uuid.Parse(it.ProductID)
		switch {
		case err != nil:
			problems = append(problems, fieldError{Field: field + ".productId", Reason: "format"})
		case seen[id]:
			problems = append(problems, fieldError{Field: field + ".productId", Reason: "duplicate"})
		default:
			seen[id] = true
		}
		if it.Quantity < 1 || it.Quantity > MaxQuantity {
			problems = append(problems, fieldError{Field: field + ".quantity", Reason: "range"})
		}
		if it.UnitPriceCents < 0 {
			problems = append(problems, fieldError{Field: field + ".unitPriceCents", Reason: "range"})
		}
		lines = append(lines, line{productID: id, quantity: it.Quantity, unitPriceCents: it.UnitPriceCents})
	}
	if len(problems) > 0 {
		return nil, problems
	}
	return lines, nil
}

// hash is the SHA-256 of the request re-encoded, so spacing and key order
// in the original body don't make the same cart look different (orders.md §3).
func (req checkoutRequest) hash() (string, error) {
	b, err := json.Marshal(req)
	if err != nil {
		return "", fmt.Errorf("hash checkout request: %w", err)
	}
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:]), nil
}

// refusal is an expected answer that isn't a success: it carries the
// status, code and details the buyer gets.
type refusal struct {
	status  int
	code    string
	details any
}

func (r *refusal) Error() string { return fmt.Sprintf("checkout refused: %d %s", r.status, r.code) }

// answer is a successful checkout: 201 for a new order, 200 for a replay.
type answer struct {
	status      int
	orderID     uuid.UUID
	checkoutURL string
}

// checkout handles POST /api/orders/checkout.
func (s *Service) checkout(w http.ResponseWriter, r *http.Request) {
	user, _ := auth.UserFrom(r.Context())
	key, err := uuid.Parse(r.Header.Get("Idempotency-Key"))
	if err != nil {
		httpserver.WriteError(w, r, http.StatusBadRequest, httpserver.CodeValidationFailed,
			map[string]any{"fields": []fieldError{{Field: "Idempotency-Key", Reason: "format"}}})
		return
	}
	var req checkoutRequest
	if !httpserver.DecodeJSON(w, r, &req) {
		return
	}
	lines, problems := req.validate()
	if problems != nil {
		httpserver.WriteError(w, r, http.StatusBadRequest, httpserver.CodeValidationFailed, map[string]any{"fields": problems})
		return
	}
	if !req.WaiverAccepted {
		httpserver.WriteError(w, r, http.StatusBadRequest, CodeWaiverRequired, nil)
		return
	}
	hash, err := req.hash()
	if err != nil {
		s.failed(w, r, "checkout", err)
		return
	}

	res, err := s.placeOrder(r.Context(), user.ID, key.String(), hash, lines)
	var ref *refusal
	switch {
	case err == nil:
		httpserver.WriteJSON(w, res.status, map[string]string{
			"orderId":     res.orderID.String(),
			"checkoutUrl": res.checkoutURL,
		})
	case errors.As(err, &ref):
		if ref.status == http.StatusServiceUnavailable {
			s.logger.Warn("payment provider unavailable; order released", "requestId", httpserver.RequestID(r))
		}
		httpserver.WriteError(w, r, ref.status, ref.code, ref.details)
	case errors.Is(err, database.ErrBusy):
		httpserver.WriteError(w, r, http.StatusServiceUnavailable, httpserver.CodeServiceUnavailable, nil)
	default:
		s.failed(w, r, "checkout", err)
	}
}

// failed answers 503 when no database connection was free, else 500, and
// logs the error with the request id.
func (s *Service) failed(w http.ResponseWriter, r *http.Request, what string, err error) {
	if errors.Is(err, database.ErrBusy) {
		httpserver.WriteError(w, r, http.StatusServiceUnavailable, httpserver.CodeServiceUnavailable, nil)
		return
	}
	s.logger.ErrorContext(r.Context(), what+" failed", "error", err, "requestId", httpserver.RequestID(r))
	httpserver.WriteError(w, r, http.StatusInternalServerError, httpserver.CodeInternal, nil)
}
