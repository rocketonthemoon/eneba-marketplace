package payment

import (
	"context"
	"fmt"
	"sync"
	"time"
)

// Mock is the in-memory provider for tests and local runs (Payment-provider.md
// §4). Its webhooks are signed exactly like Stripe's, with the same secret
// setting (PAYMENT_WEBHOOK_SECRET), so the webhook code path is the same.
// There is no payment page: paying is Pay in tests, or a signed webhook.
type Mock struct {
	webhookSecret string
	now           func() time.Time

	mu          sync.Mutex
	sessions    map[string]*Session
	byOrder     map[string]string
	next        int
	unavailable bool
}

// NewMock returns an empty mock provider.
func NewMock(webhookSecret string) *Mock {
	return &Mock{
		webhookSecret: webhookSecret,
		now:           time.Now,
		sessions:      map[string]*Session{},
		byOrder:       map[string]string{},
	}
}

// Name is the provider name stored on orders.
func (m *Mock) Name() string { return "mock" }

// SetUnavailable makes every call fail with ErrUnavailable, like an outage
// (edge case 5.12), until it is set back to false.
func (m *Mock) SetUnavailable(down bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.unavailable = down
}

// CreateSession opens a session. A second call for the same order returns the
// first session, as the provider's idempotency key does.
func (m *Mock) CreateSession(_ context.Context, in CreateSessionInput) (Session, error) {
	total, err := validate(in)
	if err != nil {
		return Session{}, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.unavailable {
		return Session{}, ErrUnavailable
	}
	if id, ok := m.byOrder[in.OrderID]; ok {
		return *m.sessions[id], nil
	}
	m.next++
	s := &Session{
		ID:               fmt.Sprintf("cs_mock_%d", m.next),
		URL:              in.SuccessURL,
		OrderID:          in.OrderID,
		Status:           SessionOpen,
		AmountTotalCents: total,
		Currency:         "eur",
	}
	m.sessions[s.ID] = s
	m.byOrder[in.OrderID] = s.ID
	return *s, nil
}

// GetSession reads a session.
func (m *Mock) GetSession(_ context.Context, id string) (Session, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	s, err := m.find(id)
	if err != nil {
		return Session{}, err
	}
	return *s, nil
}

// ExpireSession closes an open session; a paid or expired one is an error.
func (m *Mock) ExpireSession(_ context.Context, id string) (Session, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	s, err := m.find(id)
	if err != nil {
		return Session{}, err
	}
	if s.Status != SessionOpen {
		return Session{}, fmt.Errorf("payment: session %s is %s, not open", id, s.Status)
	}
	s.Status = SessionExpired
	s.URL = ""
	return *s, nil
}

// Pay completes an open session as if the buyer paid.
func (m *Mock) Pay(id string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	s, ok := m.sessions[id]
	if !ok {
		return ErrNotFound
	}
	if s.Status != SessionOpen {
		return fmt.Errorf("payment: session %s is %s, not open", id, s.Status)
	}
	s.Status, s.Paid, s.URL = SessionComplete, true, ""
	s.PaymentID = "pi_mock_" + s.ID
	return nil
}

// SignedEvent returns a webhook body about session id and its signature
// header, signed now: what the provider would send after Pay or expiry.
func (m *Mock) SignedEvent(eventID, eventType, sessionID string) (payload []byte, header string, err error) {
	s, err := m.GetSession(context.Background(), sessionID)
	if err != nil {
		return nil, "", err
	}
	payload = EventPayload(eventID, eventType, s)
	return payload, SignatureHeader(m.webhookSecret, m.now(), payload), nil
}

// VerifyWebhook checks the signature, then decodes the event.
func (m *Mock) VerifyWebhook(payload []byte, header string) (Event, error) {
	if err := verifySignature(m.webhookSecret, payload, header, SignatureTolerance, m.now()); err != nil {
		return Event{}, err
	}
	return decodeEvent(payload)
}

func (m *Mock) find(id string) (*Session, error) {
	if m.unavailable {
		return nil, ErrUnavailable
	}
	s, ok := m.sessions[id]
	if !ok {
		return nil, ErrNotFound
	}
	return s, nil
}
