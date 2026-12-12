package orders

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment"
)

// Order statuses and the reasons a paid order needs a person (orders.md §4).
const (
	statusPending          = "PENDING"
	statusCompleted        = "COMPLETED"
	statusExpired          = "EXPIRED"
	statusNeedsFulfillment = "NEEDS_FULFILLMENT"

	reasonAmountMismatch   = "AMOUNT_MISMATCH"
	reasonNoKeys           = "NO_KEYS"
	reasonKeyCountMismatch = "KEY_COUNT_MISMATCH"
)

// lateAllocationTries is how often a late payment looks for fresh keys: a key
// can be locked for a moment by a checkout that then fails (orders.md §4).
const (
	lateAllocationTries = 3
	lateAllocationPause = 50 * time.Millisecond
)

// errOrderMissing means the order row is gone; the webhook only calls with an
// order it found, so this is a bug and the transaction rolls back.
var errOrderMissing = errors.New("orders: order not found")

// orderLine is one order_items row, read in product_id order.
type orderLine struct {
	itemID, productID uuid.UUID
	quantity          int
}

// MarkPaid applies a paid session to the order inside tx (the transition
// table, orders.md §4). The payment evidence is stored whatever the result.
func (s *Service) MarkPaid(ctx context.Context, tx pgx.Tx, orderID uuid.UUID, sess payment.CheckoutSession) error {
	status, total, err := lockOrder(ctx, tx, orderID)
	if err != nil {
		return err
	}
	if status != statusPending && status != statusExpired {
		return nil // COMPLETED or NEEDS_FULFILLMENT: already paid, ignore
	}

	currency := strings.ToUpper(sess.Currency)
	if _, err := tx.Exec(ctx, `
		UPDATE orders
		SET paid_amount_cents = $2, paid_currency = $3, provider_payment_id = NULLIF($4, ''),
		    completed_at = now(), updated_at = now()
		WHERE id = $1`, orderID, sess.AmountTotalCents, currency, sess.PaymentID); err != nil {
		return fmt.Errorf("record payment: %w", err)
	}

	if sess.AmountTotalCents != total || currency != "EUR" {
		// Underpaid, overpaid or another currency: a person checks the
		// payment. Reserved keys go back so they never stay stuck.
		if err := releaseKeys(ctx, tx, orderID); err != nil {
			return err
		}
		return s.needsFulfillment(ctx, tx, orderID, status, reasonAmountMismatch)
	}

	lines, err := orderLines(ctx, tx, orderID)
	if err != nil {
		return err
	}
	if status == statusPending {
		return s.sellReserved(ctx, tx, orderID, lines)
	}
	return s.sellLate(ctx, tx, orderID, lines)
}

// MarkFailed applies an expired session: only a PENDING order changes, so a
// failure never undoes a payment (edge case 5.7c).
func (s *Service) MarkFailed(ctx context.Context, tx pgx.Tx, orderID uuid.UUID) error {
	if _, _, err := lockOrder(ctx, tx, orderID); err != nil {
		return err
	}
	_, err := expireOrder(ctx, tx, orderID)
	return err
}

// lockOrder locks the order row, so a success and a failure for one order
// are applied one after the other.
func lockOrder(ctx context.Context, tx pgx.Tx, orderID uuid.UUID) (status string, total int64, err error) {
	err = tx.QueryRow(ctx, `SELECT status, total_cents FROM orders WHERE id = $1 FOR UPDATE`, orderID).
		Scan(&status, &total)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", 0, fmt.Errorf("%w: %s", errOrderMissing, orderID)
	}
	if err != nil {
		return "", 0, fmt.Errorf("lock order: %w", err)
	}
	return status, total, nil
}

func orderLines(ctx context.Context, tx pgx.Tx, orderID uuid.UUID) ([]orderLine, error) {
	rows, err := tx.Query(ctx, `
		SELECT id, product_id, quantity FROM order_items WHERE order_id = $1 ORDER BY product_id`, orderID)
	if err != nil {
		return nil, fmt.Errorf("read order lines: %w", err)
	}
	var lines []orderLine
	var l orderLine
	if _, err := pgx.ForEachRow(rows, []any{&l.itemID, &l.productID, &l.quantity}, func() error {
		lines = append(lines, l)
		return nil
	}); err != nil {
		return nil, fmt.Errorf("read order lines: %w", err)
	}
	return lines, nil
}

// sellReserved turns the order's RESERVED keys into SOLD. If any line moves a
// different number of keys than was ordered, the sale is undone and the order
// needs a person (KEY_COUNT_MISMATCH).
func (s *Service) sellReserved(ctx context.Context, tx pgx.Tx, orderID uuid.UUID, lines []orderLine) error {
	sale, err := tx.Begin(ctx) // a savepoint, so a mismatch can undo just the sale
	if err != nil {
		return fmt.Errorf("begin sale: %w", err)
	}
	defer func() { _ = sale.Rollback(ctx) }() // no-op after Commit

	for _, l := range lines {
		tag, err := sale.Exec(ctx, `
			WITH held AS (
				SELECT id FROM digital_keys
				WHERE order_item_id = $1 AND status = 'RESERVED'
				ORDER BY id
				FOR UPDATE
			)
			UPDATE digital_keys SET status = 'SOLD', sold_at = now(), reserved_until = NULL
			WHERE id IN (SELECT id FROM held)`, l.itemID)
		if err != nil {
			return fmt.Errorf("sell reserved keys: %w", err)
		}
		if tag.RowsAffected() != int64(l.quantity) {
			if err := sale.Rollback(ctx); err != nil {
				return fmt.Errorf("undo sale: %w", err)
			}
			if err := releaseKeys(ctx, tx, orderID); err != nil {
				return err
			}
			return s.needsFulfillment(ctx, tx, orderID, statusPending, reasonKeyCountMismatch)
		}
		if err := addSold(ctx, sale, l); err != nil {
			return err
		}
	}
	if err := complete(ctx, sale, orderID, statusPending); err != nil {
		return err
	}
	if err := sale.Commit(ctx); err != nil {
		return fmt.Errorf("commit sale: %w", err)
	}
	return nil
}

// sellLate handles a payment for an EXPIRED order: fresh AVAILABLE keys for
// every line, or none at all (orders.md §4, edge case 5.5).
func (s *Service) sellLate(ctx context.Context, tx pgx.Tx, orderID uuid.UUID, lines []orderLine) error {
	var picked map[uuid.UUID][]uuid.UUID
	for try := 1; ; try++ {
		var err error
		picked, err = pickAvailable(ctx, tx, lines)
		if err != nil {
			return err
		}
		if picked != nil {
			break
		}
		if try == lateAllocationTries {
			return s.needsFulfillment(ctx, tx, orderID, statusExpired, reasonNoKeys)
		}
		if err := sleep(ctx, lateAllocationPause); err != nil {
			return err
		}
	}
	for _, l := range lines {
		if _, err := tx.Exec(ctx, `
			UPDATE digital_keys SET status = 'SOLD', order_item_id = $1, sold_at = now()
			WHERE id = ANY($2)`, l.itemID, picked[l.itemID]); err != nil {
			return fmt.Errorf("sell fresh keys: %w", err)
		}
		if err := addSold(ctx, tx, l); err != nil {
			return err
		}
	}
	return complete(ctx, tx, orderID, statusExpired)
}

// pickAvailable locks enough AVAILABLE keys for every line, products in
// product_id order and keys in id order. It returns nil when a line is short.
// Keys this transaction locked on an earlier try are found again.
func pickAvailable(ctx context.Context, tx pgx.Tx, lines []orderLine) (map[uuid.UUID][]uuid.UUID, error) {
	picked := make(map[uuid.UUID][]uuid.UUID, len(lines))
	short := false
	for _, l := range lines {
		rows, err := tx.Query(ctx, `
			SELECT id FROM digital_keys
			WHERE product_id = $1 AND status = 'AVAILABLE'
			ORDER BY id
			LIMIT $2
			FOR UPDATE SKIP LOCKED`, l.productID, l.quantity)
		if err != nil {
			return nil, fmt.Errorf("lock fresh keys: %w", err)
		}
		ids, err := pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
		if err != nil {
			return nil, fmt.Errorf("lock fresh keys: %w", err)
		}
		if len(ids) < l.quantity {
			short = true
		}
		picked[l.itemID] = ids
	}
	if short {
		return nil, nil
	}
	return picked, nil
}

// addSold counts a sold line towards the product's popularity (sort=popular).
func addSold(ctx context.Context, tx pgx.Tx, l orderLine) error {
	if _, err := tx.Exec(ctx, `UPDATE products SET sold_count = sold_count + $2 WHERE id = $1`,
		l.productID, l.quantity); err != nil {
		return fmt.Errorf("count sold keys: %w", err)
	}
	return nil
}

func complete(ctx context.Context, tx pgx.Tx, orderID uuid.UUID, from string) error {
	return transition(ctx, tx, orderID, from, statusCompleted, nil)
}

// needsFulfillment parks a paid order for a person and raises an alert
// (operations.md §6).
func (s *Service) needsFulfillment(ctx context.Context, tx pgx.Tx, orderID uuid.UUID, from, reason string) error {
	if err := transition(ctx, tx, orderID, from, statusNeedsFulfillment, &reason); err != nil {
		return err
	}
	s.logger.ErrorContext(ctx, "paid order needs fulfilment by hand", "alert", true,
		"order_id", orderID, "status_reason", reason)
	return nil
}

// transition is the guarded status change every path uses (orders.md §4). The
// order row is locked, so zero rows means a bug, not a race.
func transition(ctx context.Context, tx pgx.Tx, orderID uuid.UUID, from, to string, reason *string) error {
	tag, err := tx.Exec(ctx, `
		UPDATE orders SET status = $3, status_reason = $4, updated_at = now()
		WHERE id = $1 AND status = $2`, orderID, from, to, reason)
	if err != nil {
		return fmt.Errorf("order %s → %s: %w", from, to, err)
	}
	if tag.RowsAffected() != 1 {
		return fmt.Errorf("order %s is no longer %s", orderID, from)
	}
	return nil
}
