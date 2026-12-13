package payment

import (
	"context"
	"errors"
	"time"
)

// CallTimeout bounds every call to the provider (edge case 5.12).
const CallTimeout = 10 * time.Second

// MinSessionLifetime is the provider's minimum Checkout Session lifetime.
// Our reservation is shorter (15 min), so the sweeper expires open sessions
// itself (orders.md §2).
const MinSessionLifetime = 30 * time.Minute

// SignatureTolerance is how old a signed webhook may be (orders.md §5).
const SignatureTolerance = 5 * time.Minute

// Event types this package names (orders.md §5); everything else is stored and ignored.
const (
	EventSessionCompleted = "checkout.session.completed"
	EventSessionExpired   = "checkout.session.expired"
)

var (
	// ErrUnavailable: the provider timed out, could not be reached, or answered
	// 429 or 5xx. Checkout answers 503; the sweeper tries again on its next run.
	ErrUnavailable = errors.New("payment: provider unavailable")
	// ErrSessionInProgress: a concurrent create with the same idempotency key
	// is currently running at the provider (HTTP 409). Callers must not expire
	// the pending order while the first request may still succeed.
	ErrSessionInProgress = errors.New("payment: session creation in progress")
	// ErrNotFound: the provider has no such session.
	ErrNotFound = errors.New("payment: session not found")
	// ErrInvalidSignature: a webhook that is unsigned, badly signed or too old.
	ErrInvalidSignature = errors.New("payment: invalid webhook signature")
)

// SessionStatus is the Checkout Session's lifecycle state.
type SessionStatus string

const (
	SessionOpen     SessionStatus = "open"
	SessionComplete SessionStatus = "complete"
	SessionExpired  SessionStatus = "expired"
)

// Line is one order line as the buyer will see it on the payment page.
type Line struct {
	Name           string
	UnitPriceCents int64
	Quantity       int64
}

// CheckoutRequest is what checkout sends (orders.md §1).
type CheckoutRequest struct {
	// OrderID becomes client_reference_id and the provider's idempotency key.
	OrderID string
	Lines   []Line
	// SuccessURL and CancelURL: /orders/:id/confirmation, and the same with
	// ?cancelled=1 (US-4.3).
	SuccessURL string
	CancelURL  string
	// ExpiresAt is when the provider session ends. Checkout fixes it per
	// order (expires_at + 31 min, orders.md §2), so a retry with the same
	// idempotency key sends the provider an identical request.
	ExpiresAt time.Time
}

// CheckoutSession is the provider's view of one Checkout Session.
type CheckoutSession struct {
	ID               string
	URL              string // where the buyer pays; empty once the session is closed
	OrderID          string // client_reference_id
	Status           SessionStatus
	Paid             bool   // payment_status = paid
	AmountTotalCents int64  // what the buyer is charged
	Currency         string // lower case ISO code, "eur"
	PaymentID        string // the provider's payment id once paid
}

// Event is a verified webhook. CheckoutSession is set for checkout.session.* events.
type Event struct {
	ID      string
	Type    string
	Session *CheckoutSession
}

// PaymentProvider is one payment provider (Payment-provider.md §4).
type PaymentProvider interface {
	// Name is stored in orders.provider and webhook_events.provider.
	Name() string
	CreateCheckoutSession(ctx context.Context, in CheckoutRequest) (CheckoutSession, error)
	GetCheckoutSession(ctx context.Context, id string) (CheckoutSession, error)
	// ExpireCheckoutSession closes an open session so the buyer can no longer pay.
	ExpireCheckoutSession(ctx context.Context, id string) (CheckoutSession, error)
	// VerifyWebhook checks the signature on the raw body before anything is
	// decoded, and returns ErrInvalidSignature when it fails.
	VerifyWebhook(payload []byte, signatureHeader string) (Event, error)
}
