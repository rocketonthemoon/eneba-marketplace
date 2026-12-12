// Package stripetest is the Stripe Test adapter (Payment-provider.md §4), on
// the official SDK. The MVP uses Stripe in test mode only.
package stripetest

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	stripe "github.com/stripe/stripe-go/v87"
	"github.com/stripe/stripe-go/v87/webhook"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment"
)

// expiryMargin keeps expires_at safely above Stripe's 30-minute minimum, so
// request latency or clock skew can't make Stripe refuse the session.
const expiryMargin = time.Minute

// Config configures the adapter.
type Config struct {
	SecretKey     string // STRIPE_SECRET_KEY (test mode only in the MVP)
	WebhookSecret string // PAYMENT_WEBHOOK_SECRET: Stripe's webhook signing secret
	// BaseURL overrides https://api.stripe.com; tests point it at stripefake.
	BaseURL string
	// Timeout bounds each call; payment.CallTimeout when zero.
	Timeout time.Duration
}

// Provider is the Stripe Test adapter.
type Provider struct {
	client        *stripe.Client
	webhookSecret string
	timeout       time.Duration
	now           func() time.Time
}

var _ payment.PaymentProvider = (*Provider)(nil)

// New builds the adapter. SDK retries are off: one attempt fits the
// timeout exactly, and callers retry (the buyer, or the sweeper's next run).
func New(cfg Config) *Provider {
	timeout := cfg.Timeout
	if timeout <= 0 {
		timeout = payment.CallTimeout
	}
	bc := &stripe.BackendConfig{
		HTTPClient:        &http.Client{Timeout: timeout},
		MaxNetworkRetries: stripe.Int64(0),
		LeveledLogger:     &stripe.LeveledLogger{Level: stripe.LevelNull},
	}
	if cfg.BaseURL != "" {
		bc.URL = stripe.String(cfg.BaseURL)
	}
	return &Provider{
		client:        stripe.NewClient(cfg.SecretKey, stripe.WithBackends(stripe.NewBackendsWithConfig(bc))),
		webhookSecret: cfg.WebhookSecret,
		timeout:       timeout,
		now:           time.Now,
	}
}

// Name is the provider name stored on orders.
func (s *Provider) Name() string { return "stripe" }

// CreateCheckoutSession opens a card-only Checkout Session for the order (orders.md §1).
// The order id is both client_reference_id and the idempotency key, so a
// retried checkout never opens a second session.
func (s *Provider) CreateCheckoutSession(ctx context.Context, in payment.CheckoutRequest) (payment.CheckoutSession, error) {
	if _, err := payment.Validate(in); err != nil {
		return payment.CheckoutSession{}, err
	}
	params := &stripe.CheckoutSessionCreateParams{
		Mode:                      stripe.String(string(stripe.CheckoutSessionModePayment)),
		ClientReferenceID:         stripe.String(in.OrderID),
		AllowedPaymentMethodTypes: stripe.StringSlice([]string{"card"}),
		SuccessURL:                stripe.String(in.SuccessURL),
		CancelURL:                 stripe.String(in.CancelURL),
		ExpiresAt:                 stripe.Int64(s.now().Add(payment.SessionLifetime + expiryMargin).Unix()),
	}
	for _, l := range in.Lines {
		params.LineItems = append(params.LineItems, &stripe.CheckoutSessionCreateLineItemParams{
			Quantity: stripe.Int64(l.Quantity),
			PriceData: &stripe.CheckoutSessionCreateLineItemPriceDataParams{
				Currency:    stripe.String("eur"),
				UnitAmount:  stripe.Int64(l.UnitPriceCents),
				ProductData: &stripe.CheckoutSessionCreateLineItemPriceDataProductDataParams{Name: stripe.String(l.Name)},
			},
		})
	}
	params.SetIdempotencyKey(in.OrderID)

	ctx, cancel := context.WithTimeout(ctx, s.timeout)
	defer cancel()
	cs, err := s.client.V1CheckoutSessions.Create(ctx, params)
	if err != nil {
		return payment.CheckoutSession{}, mapStripeError("create session", err)
	}
	return fromStripe(cs), nil
}

// GetCheckoutSession reads a session for the sweeper (orders.md §4).
func (s *Provider) GetCheckoutSession(ctx context.Context, id string) (payment.CheckoutSession, error) {
	ctx, cancel := context.WithTimeout(ctx, s.timeout)
	defer cancel()
	cs, err := s.client.V1CheckoutSessions.Retrieve(ctx, id, nil)
	if err != nil {
		return payment.CheckoutSession{}, mapStripeError("get session", err)
	}
	return fromStripe(cs), nil
}

// ExpireCheckoutSession closes an open session so the buyer can no longer pay (orders.md §2).
func (s *Provider) ExpireCheckoutSession(ctx context.Context, id string) (payment.CheckoutSession, error) {
	ctx, cancel := context.WithTimeout(ctx, s.timeout)
	defer cancel()
	cs, err := s.client.V1CheckoutSessions.Expire(ctx, id, nil)
	if err != nil {
		return payment.CheckoutSession{}, mapStripeError("expire session", err)
	}
	return fromStripe(cs), nil
}

// VerifyWebhook checks the Stripe-Signature header on the raw body with
// Stripe's own code and a 5-minute tolerance (orders.md §5). The API version
// check is skipped: the signature still proves the sender, we read only
// stable fields, and an account upgrade must not turn every webhook into 403.
func (s *Provider) VerifyWebhook(payload []byte, header string) (payment.Event, error) {
	if s.webhookSecret == "" {
		return payment.Event{}, payment.ErrInvalidSignature // anyone can sign with an empty key
	}
	ev, err := webhook.ConstructEventWithOptions(payload, header, s.webhookSecret, webhook.ConstructEventOptions{
		Tolerance:                payment.SignatureTolerance,
		IgnoreAPIVersionMismatch: true,
	})
	if err != nil {
		if isSignatureError(err) {
			return payment.Event{}, payment.ErrInvalidSignature
		}
		return payment.Event{}, fmt.Errorf("payment: decode event: %w", err)
	}
	out := payment.Event{ID: ev.ID, Type: string(ev.Type)}
	if strings.HasPrefix(out.Type, "checkout.session.") {
		if ev.Data == nil {
			return payment.Event{}, errors.New("payment: decode event: no data")
		}
		var cs stripe.CheckoutSession
		if err := json.Unmarshal(ev.Data.Raw, &cs); err != nil {
			return payment.Event{}, fmt.Errorf("payment: decode session: %w", err)
		}
		session := fromStripe(&cs)
		session.URL = ""
		out.Session = &session
	}
	return out, nil
}

func isSignatureError(err error) bool {
	for _, e := range []error{webhook.ErrNotSigned, webhook.ErrInvalidHeader, webhook.ErrNoValidSignature, webhook.ErrTooOld} {
		if errors.Is(err, e) {
			return true
		}
	}
	return false
}

func fromStripe(cs *stripe.CheckoutSession) payment.CheckoutSession {
	out := payment.CheckoutSession{
		ID:               cs.ID,
		URL:              cs.URL,
		OrderID:          cs.ClientReferenceID,
		Status:           payment.SessionStatus(cs.Status),
		Paid:             cs.PaymentStatus == stripe.CheckoutSessionPaymentStatusPaid,
		AmountTotalCents: cs.AmountTotal,
		Currency:         string(cs.Currency),
	}
	if cs.PaymentIntent != nil {
		out.PaymentID = cs.PaymentIntent.ID
	}
	return out
}

// mapStripeError sorts a failed call: no answer, 429 or 5xx is an outage the
// caller may retry later; 404 is an unknown session; anything else is a
// request Stripe refused and retrying won't fix.
func mapStripeError(op string, err error) error {
	var se *stripe.Error
	if errors.As(err, &se) {
		switch {
		case se.HTTPStatusCode == http.StatusNotFound:
			return fmt.Errorf("payment: stripe %s: %w", op, payment.ErrNotFound)
		case se.HTTPStatusCode == http.StatusTooManyRequests || se.HTTPStatusCode >= 500:
			return fmt.Errorf("payment: stripe %s: status %d: %w", op, se.HTTPStatusCode, payment.ErrUnavailable)
		default:
			return fmt.Errorf("payment: stripe %s: status %d: %s", op, se.HTTPStatusCode, se.Msg)
		}
	}
	// Timeouts, refused connections, unreadable answers.
	return fmt.Errorf("payment: stripe %s: %w: %v", op, payment.ErrUnavailable, err)
}
