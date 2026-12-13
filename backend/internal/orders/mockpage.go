package orders

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"html/template"
	"net/http"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/auth"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
)

// MockPayer is what the dev mock payment page needs from the mock provider
// (payment/mock). cmd/api mounts the page only with PAYMENT_PROVIDER=mock,
// which config refuses in production (Payment-provider.md §4).
type MockPayer interface {
	GetCheckoutSession(ctx context.Context, id string) (payment.CheckoutSession, error)
	Pay(id string) error
	SignedEvent(eventID, eventType, sessionID string) (body []byte, header string, err error)
}

const mockPagePath = "/api/dev/mock-checkout/"

var mockPageHTML = template.Must(template.New("mock").Parse(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Test payment · Eneba Marketplace</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #1f0a4d; color: #fff;
         font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { width: min(420px, 92vw); background: #2a1162; padding: 32px; display: grid; gap: 16px; }
  h1 { margin: 0; font-size: 22px; }
  .note { margin: 0; font-size: 13px; color: #c9bff0; }
  .total { display: flex; justify-content: space-between; font-size: 20px; font-weight: 800;
           border-top: 1px solid #4b3196; padding-top: 12px; }
  form { margin: 0; }
  button { width: 100%; height: 46px; font: inherit; font-weight: 800; border: 0; cursor: pointer; }
  .pay { background: #fad749; color: #1f0a4d; }
  .cancel { background: transparent; color: #fff; border: 1px solid #6c55b8; }
</style>
</head>
<body>
<main>
  <h1>Test payment</h1>
  <p class="note">Development only: no money moves. Pay sends the same signed event a real provider would.</p>
  <div>Order {{.OrderNumber}}</div>
  <div class="total"><span>Total</span><span>{{.Total}}</span></div>
  <form method="post" action="{{.Action}}/pay"><button class="pay" type="submit">Pay {{.Total}}</button></form>
  <form method="post" action="{{.Action}}/cancel"><button class="cancel" type="submit">Cancel</button></form>
</main>
</body>
</html>
`))

// RegisterMockCheckout mounts the dev mock payment page behind guard
// (sign-in). webhook is the router holding POST /api/webhooks/payment: Pay
// sends the signed event through it, as the provider would.
func (s *Service) RegisterMockCheckout(rt *httpserver.Router, guard func(http.Handler) http.Handler, payer MockPayer, webhook http.Handler) {
	p := &mockPage{s: s, payer: payer, webhook: webhook}
	rt.Handle("GET "+mockPagePath+"{session}", guard(http.HandlerFunc(p.show)))
	rt.Handle("POST "+mockPagePath+"{session}/pay", guard(http.HandlerFunc(p.pay)))
	rt.Handle("POST "+mockPagePath+"{session}/cancel", guard(http.HandlerFunc(p.cancel)))
}

type mockPage struct {
	s       *Service
	payer   MockPayer
	webhook http.Handler
}

type mockOrder struct {
	id         uuid.UUID
	number     string
	totalCents int64
}

// order finds the caller's mock order for the session in the path, or
// answers 404: someone else's session looks like an unknown one.
func (p *mockPage) order(w http.ResponseWriter, r *http.Request) (string, mockOrder, bool) {
	user, _ := auth.UserFrom(r.Context())
	session := r.PathValue("session")
	var o mockOrder
	conn, err := database.Acquire(r.Context(), p.s.pool)
	if err != nil {
		p.s.failed(w, r, "mock checkout", err)
		return "", o, false
	}
	defer conn.Release()

	err = conn.QueryRow(r.Context(), `
		SELECT id, order_number, total_cents FROM orders
		WHERE provider = 'mock' AND provider_checkout_id = $1 AND user_id = $2`, session, user.ID).
		Scan(&o.id, &o.number, &o.totalCents)
	if errors.Is(err, pgx.ErrNoRows) {
		httpserver.WriteError(w, r, http.StatusNotFound, CodeOrderNotFound, nil)
		return "", o, false
	}
	if err != nil {
		p.s.failed(w, r, "mock checkout", err)
		return "", o, false
	}
	return session, o, true
}

func (p *mockPage) show(w http.ResponseWriter, r *http.Request) {
	session, o, ok := p.order(w, r)
	if !ok {
		return
	}
	var page bytes.Buffer
	if err := mockPageHTML.Execute(&page, map[string]string{
		"OrderNumber": o.number,
		"Total":       formatEUR(o.totalCents),
		"Action":      mockPagePath + session,
	}); err != nil {
		p.s.failed(w, r, "mock checkout", err)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(page.Bytes())
}

// pay marks the session paid and delivers the signed success event to our
// own webhook. A session that is no longer open (paid already, or expired)
// just goes to the order, whose page shows what happened.
func (p *mockPage) pay(w http.ResponseWriter, r *http.Request) {
	session, o, ok := p.order(w, r)
	if !ok {
		return
	}
	current, err := p.payer.GetCheckoutSession(r.Context(), session)
	if err != nil {
		p.s.failed(w, r, "mock checkout", err)
		return
	}
	if current.Status == payment.SessionOpen {
		if err := p.payer.Pay(session); err != nil {
			p.s.failed(w, r, "mock checkout", err)
			return
		}
		if err := p.deliver(r, session); err != nil {
			p.s.failed(w, r, "mock checkout", err)
			return
		}
	}
	http.Redirect(w, r, p.s.origin+"/orders/"+o.id.String()+"/confirmation", http.StatusSeeOther)
}

func (p *mockPage) cancel(w http.ResponseWriter, r *http.Request) {
	_, o, ok := p.order(w, r)
	if !ok {
		return
	}
	http.Redirect(w, r, p.s.origin+"/orders/"+o.id.String()+"/confirmation?cancelled=1", http.StatusSeeOther)
}

// deliver posts the signed checkout.session.completed event to the webhook
// handler in-process and expects its 200.
func (p *mockPage) deliver(r *http.Request, session string) error {
	body, signature, err := p.payer.SignedEvent("evt_mock_"+session, "checkout.session.completed", session)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(r.Context(), http.MethodPost, "/api/webhooks/payment", bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Stripe-Signature", signature)
	rec := &statusRecorder{header: http.Header{}}
	p.webhook.ServeHTTP(rec, req)
	if rec.status != http.StatusOK {
		return errors.New("mock checkout: webhook answered " + http.StatusText(rec.status))
	}
	return nil
}

// statusRecorder keeps only the status of the in-process webhook call.
type statusRecorder struct {
	header http.Header
	status int
}

func (s *statusRecorder) Header() http.Header { return s.header }
func (s *statusRecorder) WriteHeader(code int) {
	if s.status == 0 {
		s.status = code
	}
}
func (s *statusRecorder) Write(b []byte) (int, error) {
	if s.status == 0 {
		s.status = http.StatusOK
	}
	return len(b), nil
}

// formatEUR shows cents as euros for the page: 3998 → "€39.98".
func formatEUR(cents int64) string {
	return fmt.Sprintf("€%d.%02d", cents/100, cents%100)
}
