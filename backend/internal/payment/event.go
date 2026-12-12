package payment

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
	"time"
)

// stripeSession is the part of a Stripe Checkout CheckoutSession object we read. The
// mock writes and reads the same shape, so both adapters decode one format.
type stripeSession struct {
	ID                string `json:"id"`
	Object            string `json:"object"`
	URL               string `json:"url,omitempty"`
	ClientReferenceID string `json:"client_reference_id"`
	Status            string `json:"status"`
	PaymentStatus     string `json:"payment_status"`
	AmountTotal       int64  `json:"amount_total"`
	Currency          string `json:"currency"`
	PaymentIntent     string `json:"payment_intent,omitempty"`
}

type stripeEvent struct {
	ID     string `json:"id"`
	Object string `json:"object"`
	Type   string `json:"type"`
	Data   struct {
		Object json.RawMessage `json:"object"`
	} `json:"data"`
}

func toStripeSession(s CheckoutSession) stripeSession {
	ps := "unpaid"
	if s.Paid {
		ps = "paid"
	}
	return stripeSession{
		ID: s.ID, Object: "checkout.session", URL: s.URL, ClientReferenceID: s.OrderID,
		Status: string(s.Status), PaymentStatus: ps, AmountTotal: s.AmountTotalCents,
		Currency: s.Currency, PaymentIntent: s.PaymentID,
	}
}

func (s stripeSession) session() CheckoutSession {
	return CheckoutSession{
		ID: s.ID, URL: s.URL, OrderID: s.ClientReferenceID, Status: SessionStatus(s.Status),
		Paid: s.PaymentStatus == "paid", AmountTotalCents: s.AmountTotal,
		Currency: s.Currency, PaymentID: s.PaymentIntent,
	}
}

// EventPayload is a Stripe-format event body about session s. The mock's
// webhooks use it, and tests use it for both adapters.
func EventPayload(eventID, eventType string, s CheckoutSession) []byte {
	obj, err := json.Marshal(toStripeSession(s))
	if err != nil {
		panic(err) // a struct of strings and ints always marshals
	}
	ev := stripeEvent{ID: eventID, Object: "event", Type: eventType}
	ev.Data.Object = obj
	body, err := json.Marshal(ev)
	if err != nil {
		panic(err)
	}
	return body
}

// DecodeEvent reads an event body that VerifySignature has accepted.
func DecodeEvent(payload []byte) (Event, error) {
	var ev stripeEvent
	if err := json.Unmarshal(payload, &ev); err != nil {
		return Event{}, fmt.Errorf("payment: decode event: %w", err)
	}
	if ev.ID == "" || ev.Type == "" {
		return Event{}, fmt.Errorf("payment: decode event: missing id or type")
	}
	out := Event{ID: ev.ID, Type: ev.Type}
	if strings.HasPrefix(ev.Type, "checkout.session.") {
		var s stripeSession
		if err := json.Unmarshal(ev.Data.Object, &s); err != nil {
			return Event{}, fmt.Errorf("payment: decode session: %w", err)
		}
		session := s.session()
		session.URL = "" // a closed session's URL is of no use
		out.Session = &session
	}
	return out, nil
}

// signature is Stripe's scheme: HMAC-SHA256 of "<unix time>.<raw body>".
func signature(secret string, at time.Time, payload []byte) []byte {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(strconv.FormatInt(at.Unix(), 10)))
	mac.Write([]byte("."))
	mac.Write(payload)
	return mac.Sum(nil)
}

// SignatureHeader is the Stripe-Signature header for payload signed at `at`.
func SignatureHeader(secret string, at time.Time, payload []byte) string {
	return fmt.Sprintf("t=%d,v1=%s", at.Unix(), hex.EncodeToString(signature(secret, at, payload)))
}

// VerifySignature checks a Stripe-Signature header on the raw body, the way
// Stripe's own webhook.ConstructEvent does: any v1 entry may match, in
// constant time, and the timestamp may be at most `tolerance` old. With no
// secret configured nothing verifies.
func VerifySignature(secret string, payload []byte, header string, tolerance time.Duration, now time.Time) error {
	if secret == "" {
		return ErrInvalidSignature // anyone can sign with an empty key
	}
	var ts int64
	var sigs [][]byte
	haveTS := false
	for _, part := range strings.Split(header, ",") {
		k, v, ok := strings.Cut(strings.TrimSpace(part), "=")
		if !ok {
			continue
		}
		switch k {
		case "t":
			n, err := strconv.ParseInt(v, 10, 64)
			if err != nil {
				return ErrInvalidSignature
			}
			ts, haveTS = n, true
		case "v1":
			if b, err := hex.DecodeString(v); err == nil {
				sigs = append(sigs, b)
			}
		}
	}
	if !haveTS || len(sigs) == 0 {
		return ErrInvalidSignature
	}
	at := time.Unix(ts, 0)
	want := signature(secret, at, payload)
	match := false
	for _, s := range sigs {
		if hmac.Equal(s, want) {
			match = true
		}
	}
	if !match || now.Sub(at) > tolerance {
		return ErrInvalidSignature
	}
	return nil
}
