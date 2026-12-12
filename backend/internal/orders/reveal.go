package orders

import (
	"errors"
	"fmt"
	"net/http"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/auth"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
)

// Reveal rules (orders.md §7, api-conventions.md §5).
const (
	// RevealPerMinute keeps a stolen session from pulling every key at
	// machine speed (edge case 6.2a).
	RevealPerMinute = 10
	// OrderPerMinute lets the confirmation page poll every 2 s without a 429.
	OrderPerMinute = 120
	// CodeOrderNotCompleted refuses a reveal on any order that isn't COMPLETED
	// (edge case 6.4).
	CodeOrderNotCompleted = "ORDER_NOT_COMPLETED"
)

type revealRequest struct {
	OrderItemID string `json:"orderItemId"`
}

type revealResponse struct {
	OrderItemID     uuid.UUID `json:"orderItemId"`
	Codes           []string  `json:"codes"`
	ActivationSteps []string  `json:"activationSteps"`
}

// sealedKey is one key as stored: the ciphertext and the ids bound into it.
type sealedKey struct {
	id, productID uuid.UUID
	ciphertext    []byte
}

// reveal handles POST /api/orders/:id/keys/reveal. Ownership and the line are
// checked first (404), then the status (400); only then is anything
// decrypted. Every reveal decrypts again: plaintext is never stored or cached
// (edge case 6.2) and never logged.
func (s *Service) reveal(w http.ResponseWriter, r *http.Request) {
	user, _ := auth.UserFrom(r.Context())
	orderID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		httpserver.WriteError(w, r, http.StatusNotFound, CodeOrderNotFound, nil)
		return
	}
	var req revealRequest
	if !httpserver.DecodeJSON(w, r, &req) {
		return
	}
	itemID, err := uuid.Parse(req.OrderItemID)
	if err != nil {
		httpserver.WriteError(w, r, http.StatusBadRequest, httpserver.CodeValidationFailed,
			map[string]any{"fields": []fieldError{{Field: "orderItemId", Reason: "format"}}})
		return
	}

	var (
		status string
		steps  []string
	)
	err = s.pool.QueryRow(r.Context(), `
		SELECT o.status, p.activation_steps
		FROM orders o
		JOIN order_items i ON i.order_id = o.id
		JOIN products p ON p.id = i.product_id
		WHERE o.id = $1 AND o.user_id = $2 AND i.id = $3`, orderID, user.ID, itemID).Scan(&status, &steps)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		httpserver.WriteError(w, r, http.StatusNotFound, CodeOrderNotFound, nil)
		return
	case err != nil:
		s.failed(w, r, "reveal keys", err)
		return
	case status != statusCompleted:
		httpserver.WriteError(w, r, http.StatusBadRequest, CodeOrderNotCompleted, nil)
		return
	}

	codes, err := s.openLine(r, itemID)
	if err != nil {
		s.failed(w, r, "reveal keys", err)
		return
	}
	if _, err := s.pool.Exec(r.Context(), `
		UPDATE digital_keys SET revealed_at = now()
		WHERE order_item_id = $1 AND status = 'SOLD' AND revealed_at IS NULL`, itemID); err != nil {
		s.failed(w, r, "reveal keys", err)
		return
	}
	// The audit line (orders.md §7): who, which line, from where; never the codes.
	s.logger.InfoContext(r.Context(), "keys revealed",
		"userId", user.ID, "orderId", orderID, "orderItemId", itemID, "keys", len(codes),
		"requestId", httpserver.RequestID(r), "clientIp", httpserver.ClientIP(r, s.hops))

	if steps == nil {
		steps = []string{}
	}
	httpserver.WriteJSON(w, http.StatusOK, revealResponse{OrderItemID: itemID, Codes: codes, ActivationSteps: steps})
}

// openLine decrypts every sold key of the line. One key that fails to
// decrypt fails the whole line, with an alert naming the key, not its code.
func (s *Service) openLine(r *http.Request, itemID uuid.UUID) ([]string, error) {
	rows, err := s.pool.Query(r.Context(), `
		SELECT id, product_id, encrypted_code FROM digital_keys
		WHERE order_item_id = $1 AND status = 'SOLD'
		ORDER BY id`, itemID)
	if err != nil {
		return nil, fmt.Errorf("read keys of line %s: %w", itemID, err)
	}
	keys, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (sealedKey, error) {
		var k sealedKey
		err := row.Scan(&k.id, &k.productID, &k.ciphertext)
		return k, err
	})
	if err != nil {
		return nil, fmt.Errorf("read keys of line %s: %w", itemID, err)
	}
	codes := make([]string, 0, len(keys))
	for _, k := range keys {
		code, err := s.vault.Decrypt(k.ciphertext, k.id, k.productID)
		if err != nil {
			s.logger.ErrorContext(r.Context(), "cannot decrypt a sold key", "alert", true,
				"keyId", k.id, "orderItemId", itemID, "requestId", httpserver.RequestID(r))
			return nil, fmt.Errorf("decrypt key %s: %w", k.id, err)
		}
		codes = append(codes, code)
	}
	return codes, nil
}
