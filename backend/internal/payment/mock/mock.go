// Package mock is the in-memory payment provider for tests and local runs
// (Payment-provider.md §4). Its webhooks are signed exactly like Stripe's,
// with the same PAYMENT_WEBHOOK_SECRET setting, so the webhook code path is
// the same. There is no payment page: paying is Pay in tests, or a signed
// webhook. Production refuses PAYMENT_PROVIDER=mock (operations.md).
package mock

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment"
)

// Provider is the mock adapter.
type Provider struct {
	webhookSecret string
	now           func() time.Time

	mu          sync.Mutex
	sessions    map[string]*payment.CheckoutSession
	byOrder     map[string]string
	requests    map[string]payment.CheckoutRequest // first request per order
	next        int
	unavailable bool
	page        string // the dev mock payment page; empty: URL is the success URL
}

var _ payment.PaymentProvider = (*Provider)(nil)

// New returns an empty mock provider.
func New(webhookSecret string) *Provider {
	return &Provider{
		webhookSecret: webhookSecret,
		now:           time.Now,
		sessions:      map[string]*payment.CheckoutSession{},
		byOrder:       map[string]string{},
		requests:      map[string]payment.CheckoutRequest{},
	}
}

// Name is the provider name stored on orders.
func (m *Provider) Name() string { return "mock" }

// SetCheckoutPage makes each new session's URL base + "/" + session id: the
// dev mock payment page, where a buyer pays or cancels in the browser
// (Payment-provider.md §4). Without it the URL is the success URL.
func (m *Provider) SetCheckoutPage(base string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.page = strings.TrimSuffix(base, "/")
}

// SetUnavailable makes every call fail with payment.ErrUnavailable, like an
// outage (edge case 5.12), until it is set back to false.
func (m *Provider) SetUnavailable(down bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.unavailable = down
}

// CreateCheckoutSession opens a session. A second call for the same order
// returns the first session, as the provider's idempotency key does, and
// like Stripe it refuses a second call whose request differs.
func (m *Provider) CreateCheckoutSession(_ context.Context, in payment.CheckoutRequest) (payment.CheckoutSession, error) {
	total, err := payment.Validate(in)
	if err != nil {
		return payment.CheckoutSession{}, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.unavailable {
		return payment.CheckoutSession{}, payment.ErrUnavailable
	}
	if id, ok := m.byOrder[in.OrderID]; ok {
		if !sameRequest(m.requests[in.OrderID], in) {
			return payment.CheckoutSession{}, fmt.Errorf("payment: order %s was already sent with a different request", in.OrderID)
		}
		return *m.sessions[id], nil
	}
	m.next++
	s := &payment.CheckoutSession{
		ID:               fmt.Sprintf("cs_mock_%d", m.next),
		URL:              in.SuccessURL,
		OrderID:          in.OrderID,
		Status:           payment.SessionOpen,
		AmountTotalCents: total,
		Currency:         "eur",
	}
	if m.page != "" {
		s.URL = m.page + "/" + s.ID
	}
	m.sessions[s.ID] = s
	m.byOrder[in.OrderID] = s.ID
	in.Lines = slices.Clone(in.Lines)
	m.requests[in.OrderID] = in
	return *s, nil
}

// GetCheckoutSession reads a session.
func (m *Provider) GetCheckoutSession(_ context.Context, id string) (payment.CheckoutSession, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	s, err := m.find(id)
	if err != nil {
		return payment.CheckoutSession{}, err
	}
	return *s, nil
}

// ExpireCheckoutSession closes an open session; a paid or expired one is an error.
func (m *Provider) ExpireCheckoutSession(_ context.Context, id string) (payment.CheckoutSession, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	s, err := m.find(id)
	if err != nil {
		return payment.CheckoutSession{}, err
	}
	if s.Status != payment.SessionOpen {
		return payment.CheckoutSession{}, fmt.Errorf("payment: session %s is %s, not open", id, s.Status)
	}
	s.Status = payment.SessionExpired
	s.URL = ""
	return *s, nil
}

// Request returns the first request sent for orderID, for tests.
func (m *Provider) Request(orderID string) (payment.CheckoutRequest, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	in, ok := m.requests[orderID]
	return in, ok
}

// Pay completes an open session as if the buyer paid.
func (m *Provider) Pay(id string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	s, ok := m.sessions[id]
	if !ok {
		return payment.ErrNotFound
	}
	if s.Status != payment.SessionOpen {
		return fmt.Errorf("payment: session %s is %s, not open", id, s.Status)
	}
	s.Status, s.Paid, s.URL = payment.SessionComplete, true, ""
	s.PaymentID = "pi_mock_" + s.ID
	return nil
}

// SignedEvent returns a webhook body about session id and its signature
// header, signed now: what the provider would send after Pay or expiry.
func (m *Provider) SignedEvent(eventID, eventType, sessionID string) (body []byte, header string, err error) {
	s, err := m.GetCheckoutSession(context.Background(), sessionID)
	if err != nil {
		return nil, "", err
	}
	body = payment.EventPayload(eventID, eventType, s)
	return body, payment.SignatureHeader(m.webhookSecret, m.now(), body), nil
}

// VerifyWebhook checks the signature on the raw body, then decodes the event.
func (m *Provider) VerifyWebhook(body []byte, header string) (payment.Event, error) {
	if err := payment.VerifySignature(m.webhookSecret, body, header, payment.SignatureTolerance, m.now()); err != nil {
		return payment.Event{}, err
	}
	return payment.DecodeEvent(body)
}

func sameRequest(a, b payment.CheckoutRequest) bool {
	return a.OrderID == b.OrderID && a.SuccessURL == b.SuccessURL && a.CancelURL == b.CancelURL &&
		a.ExpiresAt.Equal(b.ExpiresAt) && slices.Equal(a.Lines, b.Lines)
}

func (m *Provider) find(id string) (*payment.CheckoutSession, error) {
	if m.unavailable {
		return nil, payment.ErrUnavailable
	}
	s, ok := m.sessions[id]
	if !ok {
		return nil, payment.ErrNotFound
	}
	return s, nil
}
