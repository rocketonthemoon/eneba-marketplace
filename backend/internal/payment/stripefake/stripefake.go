// Package stripefake is a small in-memory stand-in for the three Stripe
// Checkout Session endpoints the payment adapter calls, so the adapter is
// tested without a network (implementation.md PR 11). Test code only.
package stripefake

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strconv"
	"sync"
	"time"
)

// Session is the fake's record of one Checkout Session.
type Session struct {
	ID                string
	ClientReferenceID string
	Status            string // open, complete, expired
	PaymentStatus     string // unpaid, paid
	AmountTotal       int64
	Currency          string
	PaymentIntent     string
	URL               string
	ExpiresAt         int64
}

// Request is one create call as Stripe received it.
type Request struct {
	Form           url.Values
	IdempotencyKey string
	Authorization  string
}

// Server is the fake Stripe API.
type Server struct {
	*httptest.Server

	mu       sync.Mutex
	sessions map[string]*Session
	byKey    map[string]string
	params   map[string]string // form sent with each idempotency key
	next     int
	creates  []Request
	failWith int           // answer every request with this status, if set
	delay    time.Duration // wait this long before answering
}

// New starts a fake Stripe API; it stops when the test ends via Close.
func New() *Server {
	s := &Server{sessions: map[string]*Session{}, byKey: map[string]string{}, params: map[string]string{}}
	mux := http.NewServeMux()
	mux.HandleFunc("POST /v1/checkout/sessions", s.create)
	mux.HandleFunc("GET /v1/checkout/sessions/{id}", s.get)
	mux.HandleFunc("POST /v1/checkout/sessions/{id}/expire", s.expire)
	s.Server = httptest.NewServer(s.wrap(mux))
	return s
}

// FailWith makes every request answer status (0 turns it off).
func (s *Server) FailWith(status int) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.failWith = status
}

// Delay makes every request wait d before answering.
func (s *Server) Delay(d time.Duration) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.delay = d
}

// Pay completes an open session as if the buyer paid.
func (s *Server) Pay(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	cs, ok := s.sessions[id]
	if !ok || cs.Status != "open" {
		return fmt.Errorf("stripefake: no open session %q", id)
	}
	cs.Status, cs.PaymentStatus, cs.URL = "complete", "paid", ""
	cs.PaymentIntent = "pi_fake_" + id
	return nil
}

// Creates returns every create request received so far.
func (s *Server) Creates() []Request {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]Request(nil), s.creates...)
}

func (s *Server) wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		s.mu.Lock()
		fail, delay := s.failWith, s.delay
		s.mu.Unlock()
		if delay > 0 {
			select {
			case <-time.After(delay):
			case <-r.Context().Done():
				return
			}
		}
		if fail != 0 {
			writeError(w, fail, "api_error", "", "fake outage")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) create(w http.ResponseWriter, r *http.Request) {
	if err := r.ParseForm(); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request_error", "", err.Error())
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	key := r.Header.Get("Idempotency-Key")
	s.creates = append(s.creates, Request{Form: r.PostForm, IdempotencyKey: key, Authorization: r.Header.Get("Authorization")})
	if id, ok := s.byKey[key]; ok && key != "" {
		// Stripe refuses a key reused with different parameters.
		if s.params[key] != r.PostForm.Encode() {
			writeError(w, http.StatusBadRequest, "idempotency_error", "",
				"Keys for idempotent requests can only be used with the same parameters they were first used with.")
			return
		}
		writeJSON(w, http.StatusOK, s.sessions[id])
		return
	}
	var total int64
	for i := 0; ; i++ {
		p := fmt.Sprintf("line_items[%d]", i)
		if r.PostForm.Get(p+"[quantity]") == "" {
			break
		}
		qty, _ := strconv.ParseInt(r.PostForm.Get(p+"[quantity]"), 10, 64)
		unit, _ := strconv.ParseInt(r.PostForm.Get(p+"[price_data][unit_amount]"), 10, 64)
		total += qty * unit
	}
	expires, _ := strconv.ParseInt(r.PostForm.Get("expires_at"), 10, 64)
	s.next++
	cs := &Session{
		ID:                fmt.Sprintf("cs_test_fake_%d", s.next),
		ClientReferenceID: r.PostForm.Get("client_reference_id"),
		Status:            "open",
		PaymentStatus:     "unpaid",
		AmountTotal:       total,
		Currency:          r.PostForm.Get("line_items[0][price_data][currency]"),
		ExpiresAt:         expires,
	}
	cs.URL = "https://checkout.stripe.test/c/pay/" + cs.ID
	s.sessions[cs.ID] = cs
	if key != "" {
		s.byKey[key] = cs.ID
		s.params[key] = r.PostForm.Encode()
	}
	writeJSON(w, http.StatusOK, cs)
}

func (s *Server) get(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	cs, ok := s.sessions[r.PathValue("id")]
	if !ok {
		writeError(w, http.StatusNotFound, "invalid_request_error", "resource_missing", "No such checkout.session")
		return
	}
	writeJSON(w, http.StatusOK, cs)
}

func (s *Server) expire(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	cs, ok := s.sessions[r.PathValue("id")]
	if !ok {
		writeError(w, http.StatusNotFound, "invalid_request_error", "resource_missing", "No such checkout.session")
		return
	}
	if cs.Status != "open" {
		writeError(w, http.StatusBadRequest, "invalid_request_error", "", "Only Checkout Sessions with a status in [\"open\"] can be expired.")
		return
	}
	cs.Status, cs.URL = "expired", ""
	writeJSON(w, http.StatusOK, cs)
}

func writeJSON(w http.ResponseWriter, status int, cs *Session) {
	body := map[string]any{
		"id":                  cs.ID,
		"object":              "checkout.session",
		"client_reference_id": cs.ClientReferenceID,
		"status":              cs.Status,
		"payment_status":      cs.PaymentStatus,
		"amount_total":        cs.AmountTotal,
		"currency":            cs.Currency,
		"expires_at":          cs.ExpiresAt,
		"url":                 nil,
		"payment_intent":      nil,
	}
	if cs.URL != "" {
		body["url"] = cs.URL
	}
	if cs.PaymentIntent != "" {
		body["payment_intent"] = cs.PaymentIntent
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func writeError(w http.ResponseWriter, status int, typ, code, msg string) {
	e := map[string]any{"type": typ, "message": msg}
	if code != "" {
		e["code"] = code
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{"error": e})
}

// FormHas reports whether every key=value pair is in form; for test messages.
func FormHas(form url.Values, pairs map[string]string) []string {
	var missing []string
	for k, v := range pairs {
		if form.Get(k) != v {
			missing = append(missing, fmt.Sprintf("%s=%q (got %q)", k, v, form.Get(k)))
		}
	}
	return missing
}
