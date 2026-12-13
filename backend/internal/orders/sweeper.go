package orders

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
)

// Sweeper timing and limits (orders.md §4).
const (
	SweepInterval = 60 * time.Second
	sweepBatch    = 100
	// providerSessionGrace: once now() > expires_at + 32 min, the provider
	// session has ended on its own (it ends at expires_at + 31 min), so the
	// order is expired without asking the provider.
	providerSessionGrace = providerSessionAfterExpiry + time.Minute
	webhookRetention     = 90 * 24 * time.Hour
)

// RunSweeper runs Sweep at once (the free instance may just have woken up
// with expired reservations), then every SweepInterval until ctx ends.
func (s *Service) RunSweeper(ctx context.Context) {
	ticker := time.NewTicker(SweepInterval)
	defer ticker.Stop()
	for {
		if _, err := s.Sweep(ctx); err != nil && ctx.Err() == nil {
			s.logger.ErrorContext(ctx, "sweeper run failed", "alert", true, "error", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

// expiredOrder is a PENDING order whose reservation has ended.
type expiredOrder struct {
	id         uuid.UUID
	checkoutID *string
	pastGrace  bool
}

// Sweep is one run: expire abandoned reservations, complete paid ones whose
// webhook never came, and clean up. It reports false when another instance
// holds the sweeper lock and the run was skipped.
func (s *Service) Sweep(ctx context.Context) (bool, error) {
	conn, err := database.Acquire(ctx, s.pool)
	if err != nil {
		return false, err
	}
	defer conn.Release()

	// Only one instance sweeps; the lock belongs to this connection's session.
	var locked bool
	if err := conn.QueryRow(ctx, `SELECT pg_try_advisory_lock(hashtextextended('orders:sweeper', 0))`).Scan(&locked); err != nil {
		return false, fmt.Errorf("sweeper lock: %w", err)
	}
	if !locked {
		return false, nil
	}
	defer func() {
		// Unlock even if ctx ended, or the pooled connection keeps the lock.
		_, _ = conn.Exec(context.WithoutCancel(ctx), `SELECT pg_advisory_unlock(hashtextextended('orders:sweeper', 0))`)
	}()

	orders, err := expiredOrders(ctx, conn)
	if err != nil {
		return true, err
	}
	failed := s.sweepBatch(ctx, conn, orders)
	if err := housekeeping(ctx, conn); err != nil {
		failed = errors.Join(failed, err)
	}
	return true, failed
}

func (s *Service) sweepBatch(ctx context.Context, conn *pgxpool.Conn, orders []expiredOrder) error {
	var failed error
	providerDown := false
	for _, o := range orders {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if providerDown && needsProviderCheck(o) {
			continue
		}
		err := s.sweepOrder(ctx, conn, o)
		if errors.Is(err, payment.ErrUnavailable) {
			providerDown = true
			continue
		}
		if err != nil {
			failed = errors.Join(failed, fmt.Errorf("order %s: %w", o.id, err))
		}
	}
	return failed
}

func needsProviderCheck(o expiredOrder) bool {
	if o.checkoutID == nil {
		return false
	}
	return !o.pastGrace
}

func expiredOrders(ctx context.Context, conn *pgxpool.Conn) ([]expiredOrder, error) {
	rows, err := conn.Query(ctx, `
		SELECT id, provider_checkout_id, now() > expires_at + $1 * interval '1 second'
		FROM orders
		WHERE status = 'PENDING' AND expires_at < now()
		ORDER BY expires_at
		LIMIT $2`, int(providerSessionGrace.Seconds()), sweepBatch)
	if err != nil {
		return nil, fmt.Errorf("read expired orders: %w", err)
	}
	var out []expiredOrder
	var o expiredOrder
	if _, err := pgx.ForEachRow(rows, []any{&o.id, &o.checkoutID, &o.pastGrace}, func() error {
		out = append(out, o)
		return nil
	}); err != nil {
		return nil, fmt.Errorf("read expired orders: %w", err)
	}
	return out, nil
}

// sweepOrder asks the provider first (outside any transaction), then applies
// the result in one short transaction (orders.md §4).
func (s *Service) sweepOrder(ctx context.Context, conn *pgxpool.Conn, o expiredOrder) error {
	if o.checkoutID == nil {
		return s.expireInTx(ctx, conn, o.id) // no session was ever saved
	}
	if o.pastGrace {
		// The provider session has ended on its own. The sweeper did not get
		// to this order in time (provider unreachable, or the instance
		// asleep), so a person should know (operations.md §6).
		s.logger.ErrorContext(ctx, "order past expires_at + 32 min expired without asking the provider", "alert", true,
			"order_id", o.id, "provider_checkout_id", *o.checkoutID)
		return s.expireInTx(ctx, conn, o.id)
	}

	sess, err := s.askProvider(ctx, *o.checkoutID)
	switch {
	case errors.Is(err, payment.ErrNotFound):
		return s.expireInTx(ctx, conn, o.id)
	case errors.Is(err, payment.ErrUnavailable):
		s.logger.WarnContext(ctx, "provider unreachable; deferring remaining open checks until next run", "order_id", o.id)
		return payment.ErrUnavailable
	case err != nil:
		return err
	}

	switch {
	case sess.Status == payment.SessionComplete && sess.Paid:
		return s.paidInTx(ctx, conn, o.id, sess)
	case sess.Status == payment.SessionExpired:
		return s.expireInTx(ctx, conn, o.id)
	case sess.Status == payment.SessionOpen:
		return s.closeAndExpire(ctx, conn, o.id, *o.checkoutID)
	default:
		s.logger.WarnContext(ctx, "provider session in an unexpected state; order left for the next run",
			"order_id", o.id, "session_status", sess.Status, "paid", sess.Paid)
		return nil
	}
}

// closeAndExpire expires the open session at the provider, so the buyer can
// no longer pay, then the order. If the buyer paid in that instant, the
// payment wins.
func (s *Service) closeAndExpire(ctx context.Context, conn *pgxpool.Conn, orderID uuid.UUID, checkoutID string) error {
	callCtx, cancel := context.WithTimeout(ctx, payment.CallTimeout)
	_, err := s.provider.ExpireCheckoutSession(callCtx, checkoutID)
	cancel()
	if errors.Is(err, payment.ErrUnavailable) {
		s.logger.WarnContext(ctx, "provider unreachable; deferring remaining open checks until next run", "order_id", orderID)
		return payment.ErrUnavailable
	}
	if err == nil {
		return s.expireInTx(ctx, conn, orderID)
	}

	sess, getErr := s.askProvider(ctx, checkoutID)
	if getErr == nil && sess.Status == payment.SessionComplete && sess.Paid {
		return s.paidInTx(ctx, conn, orderID, sess)
	}
	s.logger.WarnContext(ctx, "could not expire the provider session; order left for the next run",
		"order_id", orderID, "error", err)
	return nil
}

func (s *Service) askProvider(ctx context.Context, checkoutID string) (payment.CheckoutSession, error) {
	callCtx, cancel := context.WithTimeout(ctx, payment.CallTimeout)
	defer cancel()
	return s.provider.GetCheckoutSession(callCtx, checkoutID)
}

// expireInTx moves the order to EXPIRED and releases its keys, if it is still
// PENDING (a webhook may have got there first). Runs with WithoutCancel so a
// SIGTERM shutdown does not abort an order after the provider session closed.
func (s *Service) expireInTx(ctx context.Context, conn *pgxpool.Conn, orderID uuid.UUID) error {
	dbCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), cleanupTimeout)
	defer cancel()
	return pgx.BeginFunc(dbCtx, conn, func(tx pgx.Tx) error {
		_, err := expireOrder(dbCtx, tx, orderID)
		return err
	})
}

// paidInTx runs the success path, exactly as the webhook would (edge case 5.7d).
func (s *Service) paidInTx(ctx context.Context, conn *pgxpool.Conn, orderID uuid.UUID, sess payment.CheckoutSession) error {
	dbCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), cleanupTimeout)
	defer cancel()
	return pgx.BeginFunc(dbCtx, conn, func(tx pgx.Tx) error {
		return s.MarkPaid(dbCtx, tx, orderID, sess)
	})
}

const housekeepingBatch = 1000

// housekeeping deletes ended sign-in sessions and webhook events past their
// 90-day retention (orders.md §4), batched to stay safely inside statement_timeout.
func housekeeping(ctx context.Context, conn *pgxpool.Conn) error {
	if _, err := conn.Exec(ctx, `
		DELETE FROM sessions WHERE id IN (
			SELECT id FROM sessions WHERE expires_at < now() LIMIT $1
		)`, housekeepingBatch); err != nil {
		return fmt.Errorf("delete ended sessions: %w", err)
	}
	if _, err := conn.Exec(ctx, `
		DELETE FROM webhook_events WHERE ctid IN (
			SELECT ctid FROM webhook_events WHERE received_at < now() - $1 * interval '1 second' LIMIT $2
		)`, int(webhookRetention.Seconds()), housekeepingBatch); err != nil {
		return fmt.Errorf("delete old webhook events: %w", err)
	}
	return nil
}
