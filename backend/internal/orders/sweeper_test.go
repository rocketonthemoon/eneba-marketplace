package orders_test

import (
	"context"
	"testing"
	"time"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment/mock"
)

// ---------------------------------------------------------------------------
// The expiry sweeper (US-4.5, orders.md §2 and §4, edge cases 5.3 and 5.7d).
// ---------------------------------------------------------------------------

// expireAgo moves the order's reservation end into the past.
func (e *env) expireAgo(o order, ago time.Duration) {
	e.t.Helper()
	e.exec(`UPDATE orders SET expires_at = now() - $2 * interval '1 second' WHERE id = $1`, o.id, int(ago.Seconds()))
}

func (e *env) sweep() {
	e.t.Helper()
	ran, err := e.svc.Sweep(context.Background())
	if err != nil || !ran {
		e.t.Fatalf("Sweep = %v, %v; want a run without error", ran, err)
	}
}

func (e *env) session(o order) payment.CheckoutSession {
	e.t.Helper()
	s, err := e.provider.GetCheckoutSession(context.Background(), o.sessionID)
	if err != nil {
		e.t.Fatal(err)
	}
	return s
}

func TestSweep_ExpiresTheProviderSessionThenTheOrder(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 2)
	o := e.placeOrder("buyer", line{productID(1), 2, 1999})
	e.expireAgo(o, time.Minute)

	e.sweep()
	if s := e.session(o); s.Status != payment.SessionExpired {
		t.Errorf("provider session is %s, want expired so the buyer can no longer pay", s.Status)
	}
	if got := e.orderState(o.id); got.status != "EXPIRED" {
		t.Fatalf("order = %+v, want EXPIRED", got)
	}
	if n := e.count(`SELECT available_count FROM products WHERE id = $1`, productID(1)); n != 2 {
		t.Errorf("available_count = %d, want both keys back", n)
	}
	e.checkCounters()
}

func TestSweep_PaidSessionWithoutWebhookCompletes(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 2)
	o := e.placeOrder("buyer", line{productID(1), 2, 1999})
	if err := e.provider.Pay(o.sessionID); err != nil { // the webhook is lost
		t.Fatal(err)
	}
	e.expireAgo(o, time.Minute)

	e.sweep()
	got := e.orderState(o.id)
	if got.status != "COMPLETED" || got.paidCents != o.total || got.paymentID != "pi_mock_"+o.sessionID {
		t.Fatalf("order = %+v, want COMPLETED with the payment recorded", got)
	}
	if n := e.keysOf(o.id, "SOLD"); n != 2 {
		t.Errorf("%d keys SOLD, want 2", n)
	}
	e.checkCounters()
}

func TestSweep_ProviderDown(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 1)
	o := e.placeOrder("buyer", line{productID(1), 1, 1999})
	e.provider.SetUnavailable(true)

	e.expireAgo(o, time.Minute)
	e.sweep()
	if got := e.orderState(o.id); got.status != "PENDING" {
		t.Fatalf("order = %+v, want PENDING: skipped until the provider answers", got)
	}

	// 32 minutes later the provider session has ended on its own (it ends at
	// expires_at + 31 min), so the order is expired without asking.
	e.expireAgo(o, 33*time.Minute)
	e.sweep()
	if got := e.orderState(o.id); got.status != "EXPIRED" {
		t.Fatalf("order = %+v, want EXPIRED after expires_at + 32 min", got)
	}
	if !e.alerted(o.id) {
		t.Errorf("no alert for an order the provider never answered for: %s", e.logs)
	}
	e.checkCounters()
}

func TestSweep_OnlyOneSweeperRuns(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 1)
	o := e.placeOrder("buyer", line{productID(1), 1, 1999})
	e.expireAgo(o, time.Minute)

	// Another instance holds the sweeper lock (same key as sweeper.go).
	ctx := context.Background()
	other, err := e.pool.Acquire(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer other.Release()
	if _, err := other.Exec(ctx, `SELECT pg_advisory_lock(hashtextextended('orders:sweeper', 0))`); err != nil {
		t.Fatal(err)
	}

	ran, err := e.svc.Sweep(ctx)
	if err != nil || ran {
		t.Fatalf("Sweep = %v, %v; want a skipped run", ran, err)
	}
	if got := e.orderState(o.id); got.status != "PENDING" {
		t.Errorf("order = %+v, want untouched by the skipped run", got)
	}

	if _, err := other.Exec(ctx, `SELECT pg_advisory_unlock(hashtextextended('orders:sweeper', 0))`); err != nil {
		t.Fatal(err)
	}
	e.sweep()
	if got := e.orderState(o.id); got.status != "EXPIRED" {
		t.Errorf("order = %+v, want EXPIRED once the lock is free", got)
	}
}

func TestSweep_LeavesLiveOrdersAndSkipsTheProviderWithoutASession(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 3)
	live := e.placeOrder("live", line{productID(1), 1, 1999})
	noSession := e.placeOrder("crashed", line{productID(1), 1, 1999})
	// Tx 2 never ran for this one: no provider session id was saved.
	e.exec(`UPDATE orders SET provider_checkout_id = NULL, checkout_url = NULL WHERE id = $1`, noSession.id)
	e.expireAgo(noSession, time.Minute)

	e.sweep()
	if got := e.orderState(live.id); got.status != "PENDING" {
		t.Errorf("a live order = %+v, want PENDING", got)
	}
	if s := e.session(live); s.Status != payment.SessionOpen {
		t.Errorf("a live order's session is %s, want open", s.Status)
	}
	if got := e.orderState(noSession.id); got.status != "EXPIRED" {
		t.Errorf("an order with no saved session = %+v, want EXPIRED", got)
	}
	e.checkCounters()
}

func TestSweep_Housekeeping(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.signIn("fresh") // a live session (expires in a day)
	e.signIn("old")
	e.exec(`UPDATE sessions SET expires_at = now() - interval '1 minute'
	        WHERE user_id = (SELECT id FROM users WHERE email = 'old@example.com')`)
	e.exec(`INSERT INTO webhook_events (provider, event_id, event_type, payload, received_at) VALUES
	        ('mock', 'evt_old', 'x', '{}', now() - interval '91 days'),
	        ('mock', 'evt_new', 'x', '{}', now() - interval '89 days')`)

	e.sweep()
	if n := e.count(`SELECT count(*) FROM sessions`); n != 1 {
		t.Errorf("%d sessions left, want only the live one", n)
	}
	if n := e.count(`SELECT count(*) FROM webhook_events WHERE event_id = 'evt_new'`); n != 1 ||
		e.count(`SELECT count(*) FROM webhook_events`) != 1 {
		t.Errorf("webhook_events: want only the one younger than 90 days")
	}
}

func TestSweep_StartupRunFreesKeysAtOnce(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 1)
	o := e.placeOrder("buyer", line{productID(1), 1, 1999})
	e.expireAgo(o, time.Minute)

	// The instance wakes up: the first run must not wait for the 60 s tick.
	ctx, cancel := context.WithCancel(context.Background())
	stopped := make(chan struct{})
	go func() { e.svc.RunSweeper(ctx); close(stopped) }()
	deadline := time.Now().Add(5 * time.Second)
	for e.orderState(o.id).status != "EXPIRED" {
		if time.Now().After(deadline) {
			t.Fatal("the startup run did not expire the order within 5 s")
		}
		time.Sleep(20 * time.Millisecond)
	}
	cancel()
	select {
	case <-stopped:
	case <-time.After(5 * time.Second):
		t.Fatal("RunSweeper did not stop when its context ended")
	}
}

// payingAtExpiry is a provider whose buyer pays in the instant the sweeper
// expires the session.
type payingAtExpiry struct{ *mock.Provider }

func (p payingAtExpiry) ExpireCheckoutSession(ctx context.Context, id string) (payment.CheckoutSession, error) {
	if err := p.Pay(id); err != nil {
		return payment.CheckoutSession{}, err
	}
	return p.Provider.ExpireCheckoutSession(ctx, id) // refused: the session is paid
}

func TestSweep_PaidWhileExpiring(t *testing.T) {
	t.Parallel()
	e := newEnvWith(t, func(m *mock.Provider) payment.PaymentProvider { return payingAtExpiry{m} })
	e.product(1, 1999, 1)
	o := e.placeOrder("buyer", line{productID(1), 1, 1999})
	e.expireAgo(o, time.Minute)

	e.sweep()
	if got := e.orderState(o.id); got.status != "COMPLETED" {
		t.Fatalf("order = %+v, want COMPLETED: the payment won the race", got)
	}
	e.checkCounters()
}
