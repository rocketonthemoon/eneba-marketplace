package orders

import (
	"bytes"
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
)

const (
	// lockRetryDelay: SKIP LOCKED can skip keys another checkout is about
	// to release, so a shortfall is retried once after this pause (edge case 5.1).
	lockRetryDelay = 50 * time.Millisecond
	// cleanupTimeout bounds the database writes after the provider call,
	// which run even if the buyer has gone away.
	cleanupTimeout = 5 * time.Second
	// maxAttempts covers one lock retry and one unique-violation retry.
	maxAttempts = 3
)

// pendingOrder is an order Tx 1 just created.
type pendingOrder struct {
	id        uuid.UUID
	expiresAt time.Time
	lines     []payment.Line // sorted by product id, as on every attempt
}

// storedOrder is an order found by its idempotency key.
type storedOrder struct {
	id          uuid.UUID
	status      string
	requestHash string
	checkoutURL *string
	checkoutID  *string
	expiresAt   time.Time
	expired     bool // expires_at has passed, by the database clock
}

// shortfall is the OUT_OF_STOCK details for lines that couldn't lock enough keys.
type shortfall struct {
	items []map[string]any
}

func (e *shortfall) Error() string { return "not enough keys" }

// placeOrder runs Tx 1, then (with no connection held) the provider call
// and Tx 2; or, for a key already used, the replay rules (orders.md §1–3).
func (s *Service) placeOrder(ctx context.Context, userID uuid.UUID, key, hash string, lines []line) (answer, error) {
	created, existing, err := s.reserveWithRetry(ctx, userID, key, hash, lines)
	if err != nil {
		var short *shortfall
		if errors.As(err, &short) {
			return answer{}, &refusal{status: http.StatusConflict, code: CodeOutOfStock, details: map[string]any{"items": short.items}}
		}
		return answer{}, err
	}
	if existing != nil {
		return s.replay(ctx, *existing, hash)
	}
	return s.openSession(ctx, *created, http.StatusCreated)
}

// reserveWithRetry runs Tx 1, retrying once after a shortfall (keys may
// have been about to be released) and once after a unique violation (a
// parallel request with the same key won, or an order-number collision).
func (s *Service) reserveWithRetry(ctx context.Context, userID uuid.UUID, key, hash string, lines []line) (*pendingOrder, *storedOrder, error) {
	conn, err := database.Acquire(ctx, s.pool)
	if err != nil {
		return nil, nil, err
	}
	defer conn.Release()

	retriedLock, retriedUnique := false, false
	for range maxAttempts {
		created, existing, err := s.reserve(ctx, conn, userID, key, hash, lines)
		var short *shortfall
		var pgErr *pgconn.PgError
		switch {
		case errors.As(err, &short) && !retriedLock:
			retriedLock = true
			if err := sleep(ctx, lockRetryDelay); err != nil {
				return nil, nil, err
			}
		case errors.As(err, &pgErr) && pgErr.Code == "23505" && !retriedUnique:
			retriedUnique = true
		default:
			return created, existing, err
		}
	}
	return nil, nil, errors.New("checkout: reservation retries exhausted")
}

// reserve is Tx 1. Under a per-user advisory lock it looks the key up,
// checks the pending-order cap, the products and their prices, locks keys
// with SKIP LOCKED in product_id, id order, and writes the order. A
// refusal or shortfall is returned as an error, which rolls everything back.
func (s *Service) reserve(ctx context.Context, conn *pgxpool.Conn, userID uuid.UUID, key, hash string, lines []line) (*pendingOrder, *storedOrder, error) {
	var created *pendingOrder
	var existing *storedOrder
	err := pgx.BeginFunc(ctx, conn, func(tx pgx.Tx) error {
		// One checkout per user at a time: the pending count and the insert
		// become one step, and parallel requests with one key queue up.
		if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended('checkout:' || $1::text, 0))`, userID); err != nil {
			return fmt.Errorf("lock user checkout: %w", err)
		}
		found, err := findByKey(ctx, tx, userID, key)
		if err != nil {
			return err
		}
		if found != nil {
			existing = found
			return nil
		}

		var pending int
		if err := tx.QueryRow(ctx,
			`SELECT count(*) FROM orders WHERE user_id = $1 AND status = 'PENDING'`, userID).Scan(&pending); err != nil {
			return fmt.Errorf("count pending orders: %w", err)
		}
		if pending >= MaxPendingOrders {
			return &refusal{status: http.StatusConflict, code: CodePendingOrderLimit}
		}

		products, err := currentProducts(ctx, tx, lines)
		if err != nil {
			return err
		}
		sorted := slices.SortedFunc(slices.Values(lines), func(a, b line) int {
			return bytes.Compare(a.productID[:], b.productID[:]) // the order Postgres sorts uuids in
		})
		keys, err := lockKeys(ctx, tx, lines, sorted)
		if err != nil {
			return err
		}
		created, err = s.insertOrder(ctx, tx, userID, key, hash, sorted, products, keys)
		return err
	})
	if err != nil {
		return nil, nil, err
	}
	return created, existing, nil
}

func findByKey(ctx context.Context, tx pgx.Tx, userID uuid.UUID, key string) (*storedOrder, error) {
	var o storedOrder
	err := tx.QueryRow(ctx, `
		SELECT id, status, request_hash, checkout_url, provider_checkout_id, expires_at, expires_at <= now()
		FROM orders WHERE user_id = $1 AND idempotency_key = $2`, userID, key).
		Scan(&o.id, &o.status, &o.requestHash, &o.checkoutURL, &o.checkoutID, &o.expiresAt, &o.expired)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("find order by idempotency key: %w", err)
	}
	return &o, nil
}

type product struct {
	title      string
	priceCents int64
}

// currentProducts reads the active products of the cart. An unknown or
// inactive one is 404 PRODUCT_NOT_FOUND; a price that differs from the
// cart is 409 PRICE_CHANGED with the current prices (edge case 4.5).
func currentProducts(ctx context.Context, tx pgx.Tx, lines []line) (map[uuid.UUID]product, error) {
	ids := make([]uuid.UUID, len(lines))
	for i, l := range lines {
		ids[i] = l.productID
	}
	rows, err := tx.Query(ctx, `SELECT id, title, price_cents FROM products WHERE id = ANY($1) AND is_active`, ids)
	if err != nil {
		return nil, fmt.Errorf("read cart products: %w", err)
	}
	products := make(map[uuid.UUID]product, len(lines))
	var (
		id uuid.UUID
		p  product
	)
	if _, err := pgx.ForEachRow(rows, []any{&id, &p.title, &p.priceCents}, func() error {
		products[id] = p
		return nil
	}); err != nil {
		return nil, fmt.Errorf("read cart products: %w", err)
	}

	missing := []map[string]any{}
	changed := []map[string]any{}
	for _, l := range lines {
		p, ok := products[l.productID]
		switch {
		case !ok:
			missing = append(missing, map[string]any{"productId": l.productID})
		case p.priceCents != l.unitPriceCents:
			changed = append(changed, map[string]any{"productId": l.productID, "unitPriceCents": p.priceCents})
		}
	}
	if len(missing) > 0 {
		return nil, &refusal{status: http.StatusNotFound, code: CodeProductNotFound, details: map[string]any{"items": missing}}
	}
	if len(changed) > 0 {
		return nil, &refusal{status: http.StatusConflict, code: CodePriceChanged, details: map[string]any{"items": changed}}
	}
	return products, nil
}

// lockKeys locks quantity AVAILABLE keys per line, always in product_id,
// id order so two checkouts never deadlock (orders.md §1). A line short of
// keys makes the whole call a *shortfall, reported in cart order.
func lockKeys(ctx context.Context, tx pgx.Tx, cart, sorted []line) (map[uuid.UUID][]uuid.UUID, error) {
	keys := make(map[uuid.UUID][]uuid.UUID, len(sorted))
	for _, l := range sorted {
		rows, err := tx.Query(ctx, `
			SELECT id FROM digital_keys
			WHERE product_id = $1 AND status = 'AVAILABLE'
			ORDER BY id
			LIMIT $2
			FOR UPDATE SKIP LOCKED`, l.productID, l.quantity)
		if err != nil {
			return nil, fmt.Errorf("lock keys: %w", err)
		}
		ids, err := pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
		if err != nil {
			return nil, fmt.Errorf("lock keys: %w", err)
		}
		keys[l.productID] = ids
	}
	short := &shortfall{items: []map[string]any{}}
	for _, l := range cart {
		if got := len(keys[l.productID]); got < l.quantity {
			short.items = append(short.items, map[string]any{"productId": l.productID, "available": got})
		}
	}
	if len(short.items) > 0 {
		return nil, short
	}
	return keys, nil
}

// insertOrder writes the PENDING order, its lines and the key reservations.
// Prices and the total come from the database, never from the cart (edge case 5.10).
func (s *Service) insertOrder(
	ctx context.Context,
	tx pgx.Tx,
	userID uuid.UUID,
	key, hash string,
	sorted []line,
	products map[uuid.UUID]product,
	keys map[uuid.UUID][]uuid.UUID,
) (*pendingOrder, error) {
	orderID, err := uuid.NewV7()
	if err != nil {
		return nil, fmt.Errorf("new order id: %w", err)
	}
	order := &pendingOrder{id: orderID, lines: make([]payment.Line, 0, len(sorted))}
	var total int64
	for _, l := range sorted {
		p := products[l.productID]
		total += p.priceCents * int64(l.quantity)
		order.lines = append(order.lines, payment.Line{Name: p.title, UnitPriceCents: p.priceCents, Quantity: int64(l.quantity)})
	}

	if err := tx.QueryRow(ctx, `
		INSERT INTO orders (id, order_number, user_id, idempotency_key, request_hash, total_cents, provider,
		                    expires_at, waiver_accepted_at, waiver_version)
		VALUES ($1, $2, $3, $4, $5, $6, $7, now() + $8 * interval '1 second', now(), $9)
		RETURNING expires_at`,
		orderID, orderNumber(time.Now()), userID, key, hash, total, s.provider.Name(),
		int(ReservationTime.Seconds()), WaiverVersion,
	).Scan(&order.expiresAt); err != nil {
		return nil, fmt.Errorf("insert order: %w", err)
	}

	batch := &pgx.Batch{}
	for _, l := range sorted {
		itemID, err := uuid.NewV7()
		if err != nil {
			return nil, fmt.Errorf("new order item id: %w", err)
		}
		batch.Queue(`INSERT INTO order_items (id, order_id, product_id, quantity, unit_price_cents) VALUES ($1, $2, $3, $4, $5)`,
			itemID, orderID, l.productID, l.quantity, products[l.productID].priceCents)
		batch.Queue(`UPDATE digital_keys SET status = 'RESERVED', order_item_id = $1, reserved_until = $2 WHERE id = ANY($3)`,
			itemID, order.expiresAt, keys[l.productID])
	}
	if err := tx.SendBatch(ctx, batch).Close(); err != nil {
		return nil, fmt.Errorf("reserve keys: %w", err)
	}
	return order, nil
}

// orderNumber is EM-YYMMDD- plus 6 random base32 characters (database-schema.md).
func orderNumber(now time.Time) string {
	return "EM-" + now.UTC().Format("060102") + "-" + rand.Text()[:6]
}

// openSession asks the provider for a checkout session, then saves it (Tx 2).
// Concurrent replays for the same order wait on the active in-flight call so
// they never send duplicate parallel creates to the provider. If the provider
// fails (except ErrSessionInProgress), the order is expired and keys released.
func (s *Service) openSession(ctx context.Context, order pendingOrder, status int) (answer, error) {
	s.sessionMu.Lock()
	if call, ok := s.inFlight[order.id]; ok {
		s.sessionMu.Unlock()
		select {
		case <-call.done:
			ans := call.ans
			if call.err == nil {
				ans.status = status
			}
			return ans, call.err
		case <-ctx.Done():
			return answer{}, ctx.Err()
		}
	}
	call := &inFlightCall{done: make(chan struct{})}
	s.inFlight[order.id] = call
	s.sessionMu.Unlock()

	call.ans, call.err = s.createAndSaveSession(ctx, order, status)
	s.sessionMu.Lock()
	delete(s.inFlight, order.id)
	s.sessionMu.Unlock()
	close(call.done)
	return call.ans, call.err
}

func (s *Service) createAndSaveSession(ctx context.Context, order pendingOrder, status int) (answer, error) {
	ctx = context.WithoutCancel(ctx)
	callCtx, cancel := context.WithTimeout(ctx, payment.CallTimeout)
	session, callErr := s.provider.CreateCheckoutSession(callCtx, s.checkoutRequest(order))
	cancel()

	dbCtx, cancelDB := context.WithTimeout(ctx, cleanupTimeout)
	defer cancelDB()
	if callErr != nil {
		if errors.Is(callErr, payment.ErrSessionInProgress) {
			return answer{}, &refusal{status: http.StatusServiceUnavailable, code: httpserver.CodeServiceUnavailable}
		}
		if _, err := s.release(dbCtx, order.id); err != nil {
			return answer{}, errors.Join(fmt.Errorf("create checkout session: %w", callErr), err)
		}
		if errors.Is(callErr, payment.ErrUnavailable) {
			return answer{}, &refusal{status: http.StatusServiceUnavailable, code: httpserver.CodeServiceUnavailable}
		}
		return answer{}, fmt.Errorf("create checkout session: %w", callErr)
	}

	tag, err := s.pool.Exec(dbCtx, `
		UPDATE orders SET provider_checkout_id = $2, checkout_url = $3, updated_at = now()
		WHERE id = $1 AND status = 'PENDING'`, order.id, session.ID, session.URL)
	if err != nil {
		return answer{}, fmt.Errorf("save checkout session: %w", err)
	}
	if tag.RowsAffected() == 0 {
		// Finished meanwhile (expired by the sweeper, or paid).
		var current string
		if err := s.pool.QueryRow(dbCtx, `SELECT status FROM orders WHERE id = $1`, order.id).Scan(&current); err != nil {
			return answer{}, fmt.Errorf("read order status: %w", err)
		}
		return answer{}, finalized(order.id, current)
	}
	return answer{status: status, orderID: order.id, checkoutURL: session.URL}, nil
}

// checkoutRequest builds the provider request. Every field is fixed by the
// order, so each attempt sends exactly the same request (orders.md §2–3).
func (s *Service) checkoutRequest(order pendingOrder) payment.CheckoutRequest {
	confirmation := s.origin + "/orders/" + order.id.String() + "/confirmation"
	return payment.CheckoutRequest{
		OrderID:    order.id.String(),
		Lines:      order.lines,
		SuccessURL: confirmation,
		CancelURL:  confirmation + "?cancelled=1",
		ExpiresAt:  order.expiresAt.Add(providerSessionAfterExpiry),
	}
}

// replay answers a request whose idempotency key is already used (orders.md §3).
func (s *Service) replay(ctx context.Context, o storedOrder, hash string) (answer, error) {
	switch {
	case o.requestHash != hash:
		return answer{}, &refusal{status: http.StatusUnprocessableEntity, code: CodeIdempotencyKeyReused}
	case o.status != "PENDING":
		return answer{}, finalized(o.id, o.status)
	case o.expired:
		return answer{}, s.expireLate(ctx, o)
	case o.checkoutURL != nil:
		return answer{status: http.StatusOK, orderID: o.id, checkoutURL: *o.checkoutURL}, nil
	}
	// PENDING with no URL: the provider call failed or the server stopped
	// before Tx 2. Ask again with the same request.
	lines, err := s.orderLines(ctx, o.id)
	if err != nil {
		return answer{}, err
	}
	return s.openSession(ctx, pendingOrder{id: o.id, expiresAt: o.expiresAt, lines: lines}, http.StatusOK)
}

// expireLate expires a PENDING order past expires_at, as the sweeper would:
// close the provider session first so nobody can pay after the keys are
// released (orders.md §2). A session that can't be closed because it was
// paid is left for the webhook and the sweeper.
func (s *Service) expireLate(ctx context.Context, o storedOrder) error {
	ctx = context.WithoutCancel(ctx)
	if o.checkoutID != nil {
		callCtx, cancel := context.WithTimeout(ctx, payment.CallTimeout)
		defer cancel()
		_, err := s.provider.ExpireCheckoutSession(callCtx, *o.checkoutID)
		switch {
		case errors.Is(err, payment.ErrUnavailable):
			return &refusal{status: http.StatusServiceUnavailable, code: httpserver.CodeServiceUnavailable}
		case err != nil && !errors.Is(err, payment.ErrNotFound):
			session, getErr := s.provider.GetCheckoutSession(callCtx, *o.checkoutID)
			if getErr != nil {
				return fmt.Errorf("read checkout session after a failed expiry: %w", errors.Join(err, getErr))
			}
			if session.Status != payment.SessionExpired {
				return finalized(o.id, o.status) // paid at the last moment: fulfilment settles it
			}
		}
	}
	dbCtx, cancelDB := context.WithTimeout(ctx, cleanupTimeout)
	defer cancelDB()
	if _, err := s.release(dbCtx, o.id); err != nil {
		return err
	}
	return finalized(o.id, "EXPIRED")
}

// orderLines rebuilds the provider lines of an order, in the order Tx 1 sent them.
func (s *Service) orderLines(ctx context.Context, orderID uuid.UUID) ([]payment.Line, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT p.title, i.unit_price_cents, i.quantity
		FROM order_items i JOIN products p ON p.id = i.product_id
		WHERE i.order_id = $1
		ORDER BY i.product_id`, orderID)
	if err != nil {
		return nil, fmt.Errorf("read order lines: %w", err)
	}
	lines, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (payment.Line, error) {
		var l payment.Line
		err := row.Scan(&l.Name, &l.UnitPriceCents, &l.Quantity)
		return l, err
	})
	if err != nil {
		return nil, fmt.Errorf("read order lines: %w", err)
	}
	return lines, nil
}

// release is the compensating step: the order becomes EXPIRED and its keys
// AVAILABLE again, in its own transaction. It reports whether this call moved
// the order (another path may have got there first).
func (s *Service) release(ctx context.Context, orderID uuid.UUID) (bool, error) {
	released := false
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		var err error
		released, err = expireOrder(ctx, tx, orderID)
		return err
	})
	if err != nil {
		return false, err
	}
	return released, nil
}

// expireOrder moves a PENDING order to EXPIRED and releases its keys, inside
// tx. It reports false, changing nothing, when the order is not PENDING.
func expireOrder(ctx context.Context, tx pgx.Tx, orderID uuid.UUID) (bool, error) {
	tag, err := tx.Exec(ctx, `
		UPDATE orders SET status = 'EXPIRED', updated_at = now()
		WHERE id = $1 AND status = 'PENDING'`, orderID)
	if err != nil {
		return false, fmt.Errorf("expire order: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return false, nil
	}
	return true, releaseKeys(ctx, tx, orderID)
}

// releaseKeys puts the order's RESERVED keys back to AVAILABLE, one product at
// a time in product_id order: the stock trigger then touches product rows in
// the same order checkout does, so the two can't deadlock (orders.md §4).
func releaseKeys(ctx context.Context, tx pgx.Tx, orderID uuid.UUID) error {
	productIDs, err := orderProducts(ctx, tx, orderID)
	if err != nil {
		return err
	}
	for _, productID := range productIDs {
		if _, err := tx.Exec(ctx, `
			WITH held AS (
				SELECT k.id FROM digital_keys k
				JOIN order_items i ON i.id = k.order_item_id
				WHERE i.order_id = $1 AND k.product_id = $2 AND k.status = 'RESERVED'
				ORDER BY k.id
				FOR UPDATE OF k
			)
			UPDATE digital_keys SET status = 'AVAILABLE', order_item_id = NULL, reserved_until = NULL
			WHERE id IN (SELECT id FROM held)`, orderID, productID); err != nil {
			return fmt.Errorf("release keys: %w", err)
		}
	}
	return nil
}

func orderProducts(ctx context.Context, tx pgx.Tx, orderID uuid.UUID) ([]uuid.UUID, error) {
	rows, err := tx.Query(ctx, `
		SELECT DISTINCT product_id FROM order_items WHERE order_id = $1 ORDER BY product_id`, orderID)
	if err != nil {
		return nil, fmt.Errorf("read order products: %w", err)
	}
	ids, err := pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
	if err != nil {
		return nil, fmt.Errorf("read order products: %w", err)
	}
	return ids, nil
}

func finalized(orderID uuid.UUID, status string) *refusal {
	return &refusal{
		status:  http.StatusConflict,
		code:    CodeOrderAlreadyFinalized,
		details: map[string]any{"orderId": orderID, "status": status},
	}
}

func sleep(ctx context.Context, d time.Duration) error {
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-t.C:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}
