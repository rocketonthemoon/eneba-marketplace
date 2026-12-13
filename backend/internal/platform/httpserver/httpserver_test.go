package httpserver_test

import (
	"bytes"
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"
	"time"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
)

const origin = "https://shop.example"

type errorBody struct {
	Error struct {
		Code      string         `json:"code"`
		RequestID string         `json:"requestId"`
		Details   map[string]any `json:"details"`
	} `json:"error"`
}

// newTestHandler wires the real middleware chain around a few test routes.
func newTestHandler(t *testing.T, logs *bytes.Buffer) http.Handler {
	t.Helper()
	rt := httpserver.NewRouter()
	rt.HandleFunc("GET /ok", func(w http.ResponseWriter, r *http.Request) {
		httpserver.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	rt.HandleFunc("POST /echo", func(w http.ResponseWriter, r *http.Request) {
		var body map[string]any
		if !httpserver.DecodeJSON(w, r, &body) {
			return
		}
		httpserver.WriteJSON(w, http.StatusOK, body)
	})
	rt.HandleFunc("GET /panic", func(w http.ResponseWriter, r *http.Request) {
		panic("boom")
	})
	deadline := func(w http.ResponseWriter, r *http.Request) {
		dl, ok := r.Context().Deadline()
		if !ok {
			httpserver.WriteJSON(w, http.StatusOK, map[string]float64{"seconds": 0})
			return
		}
		httpserver.WriteJSON(w, http.StatusOK, map[string]float64{"seconds": time.Until(dl).Seconds()})
	}
	rt.HandleFunc("GET /deadline", deadline)
	rt.HandleFunc("POST /api/orders/checkout", deadline)
	rt.HandleFunc("GET /cached", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "public, max-age=30")
		httpserver.WriteJSON(w, http.StatusOK, nil)
	})
	rt.HandleFunc("POST /api/webhooks/payment", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	})
	if logs == nil {
		logs = &bytes.Buffer{}
	}
	return httpserver.NewHandler(httpserver.Options{
		FrontendOrigin: origin,
		ProxyTrust:     httpserver.ProxyTrust{Hops: 1},
		Logger:         slog.New(slog.NewJSONHandler(logs, nil)),
	}, rt)
}

func do(t *testing.T, h http.Handler, r *http.Request) *httptest.ResponseRecorder {
	t.Helper()
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

func decodeError(t *testing.T, w *httptest.ResponseRecorder) errorBody {
	t.Helper()
	if ct := w.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
		t.Errorf("Content-Type = %q, want application/json", ct)
	}
	var b errorBody
	if err := json.Unmarshal(w.Body.Bytes(), &b); err != nil {
		t.Fatalf("body %q is not JSON: %v", w.Body.String(), err)
	}
	if b.Error.RequestID == "" || b.Error.RequestID != w.Header().Get("X-Request-ID") {
		t.Errorf("requestId %q does not match X-Request-ID %q", b.Error.RequestID, w.Header().Get("X-Request-ID"))
	}
	return b
}

func TestErrors_JSONShape(t *testing.T) {
	t.Parallel()
	h := newTestHandler(t, nil)
	big := `{"x":"` + strings.Repeat("a", 70*1024) + `"}`
	tests := []struct {
		name       string
		req        func() *http.Request
		wantStatus int
		wantCode   string
	}{
		{"unknown route", func() *http.Request { return httptest.NewRequest("GET", "/nope", nil) }, 404, "NOT_FOUND"},
		{"wrong method", func() *http.Request {
			r := httptest.NewRequest("DELETE", "/ok", nil)
			r.Header.Set("Origin", origin)
			return r
		}, 405, "METHOD_NOT_ALLOWED"},
		{"panic", func() *http.Request { return httptest.NewRequest("GET", "/panic", nil) }, 500, "INTERNAL"},
		{"malformed JSON", func() *http.Request {
			r := httptest.NewRequest("POST", "/echo", strings.NewReader(`{"x":`))
			r.Header.Set("Origin", origin)
			return r
		}, 400, "VALIDATION_FAILED"},
		{"trailing data after JSON", func() *http.Request {
			r := httptest.NewRequest("POST", "/echo", strings.NewReader(`{"x":1} {"y":2}`))
			r.Header.Set("Origin", origin)
			return r
		}, 400, "VALIDATION_FAILED"},
		{"oversized body with Content-Length", func() *http.Request {
			r := httptest.NewRequest("POST", "/echo", strings.NewReader(big))
			r.Header.Set("Origin", origin)
			return r
		}, 413, "PAYLOAD_TOO_LARGE"},
		{"oversized body without Content-Length", func() *http.Request {
			r := httptest.NewRequest("POST", "/echo", strings.NewReader(big))
			r.ContentLength = -1
			r.Header.Set("Origin", origin)
			return r
		}, 413, "PAYLOAD_TOO_LARGE"},
		{"cross-origin POST", func() *http.Request {
			r := httptest.NewRequest("POST", "/echo", strings.NewReader(`{}`))
			r.Header.Set("Origin", "https://evil.example")
			return r
		}, 403, "ORIGIN_NOT_ALLOWED"},
		{"POST without Origin", func() *http.Request {
			return httptest.NewRequest("POST", "/echo", strings.NewReader(`{}`))
		}, 403, "ORIGIN_NOT_ALLOWED"},
		{"cross-origin DELETE on an unknown route", func() *http.Request {
			r := httptest.NewRequest("DELETE", "/nope", nil)
			r.Header.Set("Origin", "https://evil.example")
			return r
		}, 403, "ORIGIN_NOT_ALLOWED"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			w := do(t, h, tt.req())
			if w.Code != tt.wantStatus {
				t.Fatalf("status = %d, want %d (body %s)", w.Code, tt.wantStatus, w.Body.String())
			}
			if got := decodeError(t, w).Error.Code; got != tt.wantCode {
				t.Errorf("code = %q, want %q", got, tt.wantCode)
			}
		})
	}
}

func TestMethodNotAllowed_KeepsAllowHeader(t *testing.T) {
	t.Parallel()
	r := httptest.NewRequest("DELETE", "/ok", nil)
	r.Header.Set("Origin", origin)
	w := do(t, newTestHandler(t, nil), r)
	if allow := w.Header().Get("Allow"); !strings.Contains(allow, "GET") {
		t.Errorf("Allow = %q, want it to list GET", allow)
	}
}

func TestOrigin_Allowed(t *testing.T) {
	t.Parallel()
	h := newTestHandler(t, nil)
	tests := []struct {
		name string
		req  func() *http.Request
	}{
		{"same-origin POST", func() *http.Request {
			r := httptest.NewRequest("POST", "/echo", strings.NewReader(`{"a":1}`))
			r.Header.Set("Origin", origin)
			return r
		}},
		{"GET from anywhere", func() *http.Request {
			r := httptest.NewRequest("GET", "/ok", nil)
			r.Header.Set("Origin", "https://evil.example")
			return r
		}},
		{"webhook is exempt (HMAC protects it)", func() *http.Request {
			return httptest.NewRequest("POST", "/api/webhooks/payment", strings.NewReader(`{}`))
		}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			if w := do(t, h, tt.req()); w.Code != http.StatusOK {
				t.Errorf("status = %d, want 200 (body %s)", w.Code, w.Body.String())
			}
		})
	}
}

func TestDecodeJSON_AcceptsBodyUnderLimit(t *testing.T) {
	t.Parallel()
	r := httptest.NewRequest("POST", "/echo", strings.NewReader(`{"name":"witcher"}`))
	r.Header.Set("Origin", origin)
	w := do(t, newTestHandler(t, nil), r)
	if w.Code != 200 || !strings.Contains(w.Body.String(), "witcher") {
		t.Fatalf("status %d body %s", w.Code, w.Body.String())
	}
}

func TestRequestID(t *testing.T) {
	t.Parallel()
	h := newTestHandler(t, nil)
	r := httptest.NewRequest("GET", "/ok", nil)
	r.Header.Set("X-Request-ID", "client-chosen")
	w := do(t, h, r)
	id := w.Header().Get("X-Request-ID")
	if id == "" || id == "client-chosen" {
		t.Fatalf("X-Request-ID = %q, want a new server-generated id", id)
	}
	w2 := do(t, h, httptest.NewRequest("GET", "/ok", nil))
	if w2.Header().Get("X-Request-ID") == id {
		t.Error("two requests got the same id")
	}
}

func TestSecurityHeaders(t *testing.T) {
	t.Parallel()
	h := newTestHandler(t, nil)
	for _, path := range []string{"/ok", "/nope"} {
		w := do(t, h, httptest.NewRequest("GET", path, nil))
		want := map[string]string{
			"Strict-Transport-Security": "max-age=31536000",
			"X-Content-Type-Options":    "nosniff",
			"Referrer-Policy":           "strict-origin-when-cross-origin",
			"Cache-Control":             "no-store",
		}
		for k, v := range want {
			if got := w.Header().Get(k); got != v {
				t.Errorf("%s: %s = %q, want %q", path, k, got, v)
			}
		}
	}
	// A handler may choose its own caching (the catalog does).
	w := do(t, h, httptest.NewRequest("GET", "/cached", nil))
	if got := w.Header().Get("Cache-Control"); got != "public, max-age=30" {
		t.Errorf("handler Cache-Control was overwritten: %q", got)
	}
}

// Checkout gets 25 s because it includes the 10 s provider call (api-conventions.md §8).
func TestRequestDeadline(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name    string
		method  string
		path    string
		seconds float64
	}{
		{name: "every route", method: "GET", path: "/deadline", seconds: 15},
		{name: "checkout", method: "POST", path: "/api/orders/checkout", seconds: 25},
	}
	h := newTestHandler(t, nil) // shared: a checkout must not change later deadlines
	for _, tt := range append(tests, tests...) {
		t.Run(tt.name, func(t *testing.T) {
			r := httptest.NewRequest(tt.method, tt.path, nil)
			r.Header.Set("Origin", origin)
			w := do(t, h, r)
			var got map[string]float64
			if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
				t.Fatalf("%s: %v", w.Body.String(), err)
			}
			if s := got["seconds"]; s < tt.seconds-1 || s > tt.seconds {
				t.Errorf("request deadline is %.1f s away, want %.0f s", s, tt.seconds)
			}
		})
	}
}

func TestAccessLog(t *testing.T) {
	t.Parallel()
	var logs bytes.Buffer
	h := newTestHandler(t, &logs)
	r := httptest.NewRequest("GET", "/ok", nil)
	r.RemoteAddr = "10.0.0.1:1234"
	r.Header.Set("X-Forwarded-For", "6.6.6.6, 203.0.113.7")
	r.Header.Set("X-Request-ID", "client-id")
	r.Header.Set("Cookie", "__Host-session=secret-cookie")
	w := do(t, h, r)

	var line map[string]any
	if err := json.Unmarshal(bytes.TrimSpace(logs.Bytes()), &line); err != nil {
		t.Fatalf("log %q is not one JSON line: %v", logs.String(), err)
	}
	want := map[string]any{
		"request_id":        w.Header().Get("X-Request-ID"),
		"client_request_id": "client-id",
		"method":            "GET",
		"route":             "GET /ok",
		"status":            float64(200),
		"client_ip":         "203.0.113.7",
	}
	for k, v := range want {
		if line[k] != v {
			t.Errorf("log %s = %v, want %v", k, line[k], v)
		}
	}
	if _, ok := line["latency_ms"]; !ok {
		t.Error("log has no latency_ms")
	}
	if strings.Contains(logs.String(), "secret-cookie") {
		t.Error("the log contains the cookie")
	}
}

func TestAccessLog_PanicIsLoggedAs500(t *testing.T) {
	t.Parallel()
	var logs bytes.Buffer
	do(t, newTestHandler(t, &logs), httptest.NewRequest("GET", "/panic", nil))
	if !strings.Contains(logs.String(), `"status":500`) {
		t.Errorf("logs %q do not record status 500", logs.String())
	}
}

func TestClientIP(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name string
		hops int
		xff  []string
		want string
	}{
		{"no proxies: the TCP address", 0, []string{"6.6.6.6"}, "192.0.2.1"},
		{"one proxy: rightmost entry", 1, []string{"203.0.113.7"}, "203.0.113.7"},
		{"forged entries on the left are ignored", 2, []string{"6.6.6.6, 203.0.113.7, 10.1.1.1"}, "203.0.113.7"},
		{"entries over several headers", 2, []string{"6.6.6.6, 203.0.113.7", "10.1.1.1"}, "203.0.113.7"},
		{"fewer entries than hops: the TCP address", 3, []string{"203.0.113.7"}, "192.0.2.1"},
		{"no header: the TCP address", 1, nil, "192.0.2.1"},
		{"entry that is not an IP: the TCP address", 1, []string{"203.0.113.7\nfake"}, "192.0.2.1"},
		{"IPv6 entry", 1, []string{"2001:db8::1"}, "2001:db8::1"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			r := httptest.NewRequest("GET", "/", nil)
			r.RemoteAddr = "192.0.2.1:5555"
			for _, v := range tt.xff {
				r.Header.Add("X-Forwarded-For", v)
			}
			if got := httpserver.ClientIP(r, httpserver.ProxyTrust{Hops: tt.hops}); got != tt.want {
				t.Errorf("ClientIP = %q, want %q", got, tt.want)
			}
		})
	}
}

// liveTrust is what the live checks measured (deploy-runbook.md, Check 2):
// three proxies in front of the API, and the store site's /api/* rewrite,
// whose egress address is in 74.220.48.0/24, adds three more entries.
var liveTrust = httpserver.ProxyTrust{
	Hops:      3,
	Relays:    []netip.Prefix{netip.MustParsePrefix("74.220.48.0/24")},
	RelayHops: 3,
}

func TestClientIP_Relay(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name string
		xff  string
		want string
	}{
		{
			"through the store site: the visitor",
			"88.222.185.23, 162.159.120.167, 162.159.120.167, 74.220.48.2, 172.69.109.180, 10.30.243.106",
			"88.222.185.23",
		},
		{
			"through the store site with a forged entry: still the visitor",
			"198.51.100.1, 88.222.185.23, 162.159.120.167, 162.159.120.167, 74.220.48.2, 172.69.109.180, 10.30.243.106",
			"88.222.185.23",
		},
		{
			"direct call: the caller",
			"88.222.185.23, 172.70.246.239, 10.29.95.47",
			"88.222.185.23",
		},
		{
			// The 3rd entry from the right is written by the API's own edge
			// from the TCP connection, so a direct caller can't make it a relay
			// address, and the entries they forge further left are ignored.
			"direct call forging a relay chain: still the caller",
			"203.0.113.9, 1.1.1.1, 2.2.2.2, 74.220.48.2, 88.222.185.23, 172.70.246.239, 10.29.95.47",
			"88.222.185.23",
		},
		{
			"relay with too few entries: the relay",
			"162.159.120.167, 74.220.48.2, 172.69.109.180, 10.30.243.106",
			"74.220.48.2",
		},
		{
			"relay with a client entry that is not an IP: the relay",
			"not-an-ip, 162.159.120.167, 162.159.120.167, 74.220.48.2, 172.69.109.180, 10.30.243.106",
			"74.220.48.2",
		},
		{
			"relay written as an IPv4-mapped IPv6 address",
			"88.222.185.23, 162.159.120.167, 162.159.120.167, ::ffff:74.220.48.2, 172.69.109.180, 10.30.243.106",
			"88.222.185.23",
		},
		{
			"an address just outside the relay range is a client",
			"88.222.185.23, 162.159.120.167, 162.159.120.167, 74.220.49.2, 172.69.109.180, 10.30.243.106",
			"74.220.49.2",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			r := httptest.NewRequest("GET", "/", nil)
			r.RemoteAddr = "[::1]:5555"
			r.Header.Set("X-Forwarded-For", tt.xff)
			if got := httpserver.ClientIP(r, liveTrust); got != tt.want {
				t.Errorf("ClientIP = %q, want %q", got, tt.want)
			}
		})
	}
}

func TestNewServer_Timeouts(t *testing.T) {
	t.Parallel()
	s := httpserver.NewServer(":0", http.NotFoundHandler())
	if s.ReadHeaderTimeout != 5*time.Second || s.ReadTimeout != 15*time.Second || s.IdleTimeout != 60*time.Second {
		t.Errorf("timeouts = %s/%s/%s, want 5s/15s/60s", s.ReadHeaderTimeout, s.ReadTimeout, s.IdleTimeout)
	}
	if s.Addr != ":0" || s.Handler == nil {
		t.Errorf("server not wired: %+v", s)
	}
}

func TestWriteError_Details(t *testing.T) {
	t.Parallel()
	rt := httpserver.NewRouter()
	rt.HandleFunc("GET /v", func(w http.ResponseWriter, r *http.Request) {
		httpserver.WriteError(w, r, 400, "VALIDATION_FAILED",
			map[string]any{"fields": []map[string]string{{"field": "username", "reason": "format"}}})
	})
	h := httpserver.NewHandler(httpserver.Options{FrontendOrigin: origin, Logger: slog.New(slog.DiscardHandler)}, rt)
	w := do(t, h, httptest.NewRequest("GET", "/v", nil).WithContext(context.Background()))
	b := decodeError(t, w)
	if b.Error.Code != "VALIDATION_FAILED" || b.Error.Details["fields"] == nil {
		t.Errorf("body = %s", w.Body.String())
	}
}

func TestAccessLog_CapsClientRequestID(t *testing.T) {
	t.Parallel()
	var logs bytes.Buffer
	r := httptest.NewRequest("GET", "/ok", nil)
	r.Header.Set("X-Request-ID", strings.Repeat("x", 500))
	do(t, newTestHandler(t, &logs), r)
	var line map[string]any
	if err := json.Unmarshal(bytes.TrimSpace(logs.Bytes()), &line); err != nil {
		t.Fatal(err)
	}
	if got, _ := line["client_request_id"].(string); len(got) != 64 {
		t.Errorf("client_request_id has %d characters, want it capped at 64", len(got))
	}
}

// HEAD is read-only like GET, and the mux serves it from GET routes.
func TestOrigin_HeadIsExempt(t *testing.T) {
	t.Parallel()
	r := httptest.NewRequest("HEAD", "/ok", nil)
	r.Header.Set("Origin", "https://evil.example")
	if w := do(t, newTestHandler(t, nil), r); w.Code != http.StatusOK {
		t.Errorf("HEAD status = %d, want 200", w.Code)
	}
}

func TestAccessLog_StripsLineBreaksFromClientRequestID(t *testing.T) {
	t.Parallel()
	var logs bytes.Buffer
	r := httptest.NewRequest("GET", "/ok", nil)
	r.Header["X-Request-Id"] = []string{"abc\r\ndef"}
	do(t, newTestHandler(t, &logs), r)
	var line map[string]any
	if err := json.Unmarshal(bytes.TrimSpace(logs.Bytes()), &line); err != nil {
		t.Fatal(err)
	}
	if got := line["client_request_id"]; got != "abcdef" {
		t.Errorf("client_request_id = %q, want line breaks removed", got)
	}
}
