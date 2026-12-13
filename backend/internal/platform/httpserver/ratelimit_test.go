package httpserver_test

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
)

// fakeClock is a manual clock, so tests never sleep.
type fakeClock struct {
	mu sync.Mutex
	t  time.Time
}

func newClock() *fakeClock { return &fakeClock{t: time.Date(2026, 12, 11, 12, 0, 0, 0, time.UTC)} }

func (c *fakeClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *fakeClock) Advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.t = c.t.Add(d)
}

func TestLimiter_AllowsTheLimitThenRefuses(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name      string
		perMinute int
		wantRetry time.Duration
	}{
		{name: "60 per minute: one token per second", perMinute: 60, wantRetry: time.Second},
		{name: "10 per minute: one token per 6 s", perMinute: 10, wantRetry: 6 * time.Second},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			l := httpserver.NewLimiter(tt.perMinute, newClock().Now)
			for i := range tt.perMinute {
				if ok, _ := l.Allow("ip"); !ok {
					t.Fatalf("request %d refused, want the first %d allowed", i+1, tt.perMinute)
				}
			}
			ok, retry := l.Allow("ip")
			if ok {
				t.Fatalf("request %d allowed, want refused", tt.perMinute+1)
			}
			if retry != tt.wantRetry {
				t.Errorf("retryAfter = %v, want %v", retry, tt.wantRetry)
			}
		})
	}
}

func TestLimiter_RefillsOverTime(t *testing.T) {
	t.Parallel()
	clock := newClock()
	l := httpserver.NewLimiter(60, clock.Now)
	for range 60 {
		l.Allow("ip")
	}
	if ok, _ := l.Allow("ip"); ok {
		t.Fatal("61st request allowed")
	}
	clock.Advance(time.Second)
	if ok, _ := l.Allow("ip"); !ok {
		t.Fatal("refused one second later, want one token back")
	}
	if ok, _ := l.Allow("ip"); ok {
		t.Fatal("two requests allowed after one second, want one")
	}
	clock.Advance(10 * time.Minute)
	for i := range 60 {
		if ok, _ := l.Allow("ip"); !ok {
			t.Fatalf("after a long pause, request %d refused; the bucket must refill to 60, not beyond", i+1)
		}
	}
	if ok, _ := l.Allow("ip"); ok {
		t.Fatal("bucket refilled past its size")
	}
}

func TestLimiter_KeysAreIndependent(t *testing.T) {
	t.Parallel()
	l := httpserver.NewLimiter(1, newClock().Now)
	if ok, _ := l.Allow("a"); !ok {
		t.Fatal("a refused")
	}
	if ok, _ := l.Allow("b"); !ok {
		t.Fatal("b refused because a used its token")
	}
}

func TestLimiter_SweepsIdleBuckets(t *testing.T) {
	t.Parallel()
	clock := newClock()
	l := httpserver.NewLimiter(60, clock.Now)
	l.Allow("old")
	clock.Advance(2 * time.Minute) // "old" is full again: nothing to remember
	l.Allow("new")
	if n := l.Len(); n != 1 {
		t.Errorf("Len() = %d after the idle bucket refilled, want 1", n)
	}
}

// newLimitedHandler wires the real chain with a small limit and a fake clock.
func newLimitedHandler(t *testing.T, perMinute, hops int, clock *fakeClock) http.Handler {
	t.Helper()
	return newTrustedHandler(t, perMinute, httpserver.ProxyTrust{Hops: hops}, clock)
}

// newTrustedHandler is newLimitedHandler with a full ProxyTrust.
func newTrustedHandler(t *testing.T, perMinute int, trust httpserver.ProxyTrust, clock *fakeClock) http.Handler {
	t.Helper()
	rt := httpserver.NewRouter()
	ok := func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(http.StatusOK) }
	rt.HandleFunc("GET /api/things", ok)
	rt.HandleFunc("GET /api/orders/{id}", ok)
	rt.HandleFunc("GET /api/products/autocomplete", ok)
	rt.HandleFunc("POST /api/webhooks/payment", ok)
	rt.HandleFunc("GET /healthz", ok)
	return httpserver.NewHandler(httpserver.Options{
		FrontendOrigin:     origin,
		ProxyTrust:         trust,
		RateLimitPerMinute: perMinute,
		Now:                clock.Now,
	}, rt)
}

func get(h http.Handler, path, xff string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(http.MethodGet, path, nil)
	r.RemoteAddr = "10.0.0.1:1234" // the proxy
	if xff != "" {
		r.Header.Set("X-Forwarded-For", xff)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

func TestRateLimit_61stRequestIs429(t *testing.T) {
	t.Parallel()
	h := newLimitedHandler(t, 60, 1, newClock())
	for i := range 60 {
		if w := get(h, "/api/things", "203.0.113.7"); w.Code != http.StatusOK {
			t.Fatalf("request %d = %d, want 200", i+1, w.Code)
		}
	}
	w := get(h, "/api/things", "203.0.113.7")
	if w.Code != http.StatusTooManyRequests {
		t.Fatalf("61st request = %d, want 429", w.Code)
	}
	if got := w.Header().Get("Retry-After"); got != "1" {
		t.Errorf("Retry-After = %q, want \"1\"", got)
	}
	if body := decodeError(t, w); body.Error.Code != "RATE_LIMITED" || body.Error.RequestID == "" {
		t.Errorf("body = %+v, want code RATE_LIMITED with a requestId", body)
	}
	if w.Header().Get("X-Content-Type-Options") != "nosniff" {
		t.Error("429 lacks the security headers")
	}
	// Another buyer behind the same proxy is not affected.
	if w := get(h, "/api/things", "198.51.100.9"); w.Code != http.StatusOK {
		t.Errorf("other client = %d, want 200", w.Code)
	}
}

func TestRateLimit_ForgedLeftmostEntryKeepsTheBucket(t *testing.T) {
	t.Parallel()
	h := newLimitedHandler(t, 2, 1, newClock())
	get(h, "/api/things", "203.0.113.7")
	get(h, "/api/things", "203.0.113.7")
	// The client writes a fake address in front; the proxy still appends the real one.
	w := get(h, "/api/things", "1.2.3.4, 203.0.113.7")
	if w.Code != http.StatusTooManyRequests {
		t.Errorf("forged entry = %d, want 429 (same bucket)", w.Code)
	}
}

func TestRateLimit_StoreVisitorsThroughTheRelayHaveOwnBuckets(t *testing.T) {
	t.Parallel()
	h := newTrustedHandler(t, 1, liveTrust, newClock())
	via := func(client string) string {
		return client + ", 162.159.120.167, 162.159.120.167, 74.220.48.2, 172.69.109.180, 10.30.243.106"
	}
	if w := get(h, "/api/things", via("88.222.185.23")); w.Code != http.StatusOK {
		t.Fatalf("first visitor = %d, want 200", w.Code)
	}
	if w := get(h, "/api/things", via("88.222.185.23")); w.Code != http.StatusTooManyRequests {
		t.Errorf("first visitor again = %d, want 429", w.Code)
	}
	// Another visitor through the same store site is not affected.
	if w := get(h, "/api/things", via("198.51.100.9")); w.Code != http.StatusOK {
		t.Errorf("second visitor = %d, want 200", w.Code)
	}
}

func TestRateLimit_DirectCallerCannotForgeThroughTheRelayRule(t *testing.T) {
	t.Parallel()
	h := newTrustedHandler(t, 1, liveTrust, newClock())
	direct := func(forged string) string { return forged + "88.222.185.23, 172.70.246.239, 10.29.95.47" }
	get(h, "/api/things", direct(""))
	// Forged entries shaped like a relay chain land left of the real address.
	w := get(h, "/api/things", direct("203.0.113.9, 162.159.120.167, 162.159.120.167, 74.220.48.2, "))
	if w.Code != http.StatusTooManyRequests {
		t.Errorf("forged relay chain = %d, want 429 (same bucket)", w.Code)
	}
}

func TestRateLimit_Exemptions(t *testing.T) {
	t.Parallel()
	clock := newClock()
	h := newLimitedHandler(t, 1, 0, clock)
	get(h, "/api/things", "")
	if w := get(h, "/api/things", ""); w.Code != http.StatusTooManyRequests {
		t.Fatalf("second /api request = %d, want 429", w.Code)
	}
	for range 5 {
		if w := get(h, "/healthz", ""); w.Code != http.StatusOK {
			t.Errorf("/healthz = %d, want never limited", w.Code)
		}
		r := httptest.NewRequest(http.MethodPost, "/api/webhooks/payment", strings.NewReader("{}"))
		r.RemoteAddr = "10.0.0.1:1234"
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != http.StatusOK {
			t.Errorf("webhook = %d, want never limited", w.Code)
		}
	}
}

func TestRateLimit_AutocompleteHasItsOwnBucket(t *testing.T) {
	t.Parallel()
	h := newLimitedHandler(t, 60, 0, newClock())
	for i := range 300 {
		if w := get(h, "/api/products/autocomplete", ""); w.Code != http.StatusOK {
			t.Fatalf("autocomplete request %d = %d, want 300 allowed per minute", i+1, w.Code)
		}
	}
	if w := get(h, "/api/products/autocomplete", ""); w.Code != http.StatusTooManyRequests {
		t.Errorf("301st autocomplete = %d, want 429", w.Code)
	}
	if w := get(h, "/api/things", ""); w.Code != http.StatusOK {
		t.Errorf("typing must not use up the general bucket: /api/things = %d", w.Code)
	}
}

func TestPerUser(t *testing.T) {
	t.Parallel()
	clock := newClock()
	userOf := func(r *http.Request) string { return r.Header.Get("X-Test-User") }
	limit := httpserver.PerUser(httpserver.NewLimiter(2, clock.Now), userOf)
	h := limit(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(http.StatusOK) }))

	call := func(user string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(http.MethodPost, "/api/orders/checkout", nil)
		r.Header.Set("X-Test-User", user)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	call("alice")
	call("alice")
	w := call("alice")
	if w.Code != http.StatusTooManyRequests || w.Header().Get("Retry-After") != "30" {
		t.Errorf("third call = %d Retry-After %q, want 429 and 30", w.Code, w.Header().Get("Retry-After"))
	}
	if w := call("bob"); w.Code != http.StatusOK {
		t.Errorf("bob = %d, want his own bucket", w.Code)
	}
	if w := call(""); w.Code != http.StatusOK {
		t.Errorf("no user = %d, want passed through (auth answers 401 itself)", w.Code)
	}
}

func TestLimiter_NeverTruncatesInterval(t *testing.T) {
	t.Parallel()
	l := httpserver.NewLimiter(70_000_000_000, newClock().Now)
	for range 2 {
		if ok, _ := l.Allow("same"); !ok {
			t.Fatal("should allow huge burst within limit")
		}
	}
}

func TestLimiter_CapsUniqueKeys(t *testing.T) {
	t.Parallel()
	capped := httpserver.NewLimiter(60, newClock().Now)
	for i := range httpserver.MaxLimiterKeys + 50 {
		ok, _ := capped.Allow(fmt.Sprintf("198.51.100.%d", i))
		if i == httpserver.MaxLimiterKeys+49 && ok {
			t.Fatal("expected excess excess key to be rejected when limiter map is saturated")
		}
	}
	if capped.Len() > httpserver.MaxLimiterKeys {
		t.Errorf("Len() = %d, exceeds MaxLimiterKeys %d", capped.Len(), httpserver.MaxLimiterKeys)
	}
}

func TestRateLimit_IPv6SharesSlash64Bucket(t *testing.T) {
	t.Parallel()
	h := newLimitedHandler(t, 2, 1, newClock())
	if w := get(h, "/api/things", "2001:db8:1:2::1"); w.Code != http.StatusOK {
		t.Fatalf("first = %d", w.Code)
	}
	if w := get(h, "/api/things", "2001:db8:1:2::2"); w.Code != http.StatusOK {
		t.Fatalf("second = %d", w.Code)
	}
	if w := get(h, "/api/things", "2001:db8:1:2::99"); w.Code != http.StatusTooManyRequests {
		t.Errorf("third in same /64 = %d, want 429", w.Code)
	}
	if w := get(h, "/api/things", "2001:db8:1:3::1"); w.Code != http.StatusOK {
		t.Errorf("different /64 = %d, want 200", w.Code)
	}
}

func TestRateLimit_OrderDetailAllowsPollingAbove60IP(t *testing.T) {
	t.Parallel()
	h := newLimitedHandler(t, 60, 0, newClock())
	for i := range 120 {
		if w := get(h, "/api/orders/00000000-0000-0000-0000-000000000001", ""); w.Code != http.StatusOK {
			t.Fatalf("order poll %d = %d, want 200", i+1, w.Code)
		}
	}
}
