package diag_test

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/diag"
)

func assertDiagCookie(t *testing.T, cookies []*http.Cookie) {
	t.Helper()
	if len(cookies) != 1 {
		t.Fatalf("got %d cookies, want 1", len(cookies))
	}
	c := cookies[0]
	// The same attributes as the real session cookie (api-conventions.md §3).
	if c.Name != "__Host-diag" || c.Path != "/" {
		t.Errorf("cookie name/path = %+v", c)
	}
	if !c.HttpOnly || !c.Secure {
		t.Errorf("cookie flags = %+v, want HttpOnly and Secure", c)
	}
	if c.SameSite != http.SameSiteLaxMode || c.Domain != "" {
		t.Errorf("cookie SameSite/Domain = %+v", c)
	}
}

func TestCookie(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name       string
		sendCookie bool
		want       bool
	}{
		{name: "first call: no cookie yet", sendCookie: false, want: false},
		{name: "second call: the cookie came back", sendCookie: true, want: true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			req := httptest.NewRequest(http.MethodGet, "/api/diag/cookie", nil)
			if tt.sendCookie {
				req.AddCookie(&http.Cookie{Name: diag.CookieName, Value: "1"})
			}
			rec := httptest.NewRecorder()
			diag.Cookie(rec, req)

			var body struct {
				CookieReceived bool `json:"cookieReceived"`
			}
			if err := json.NewDecoder(rec.Body).Decode(&body); err != nil || rec.Code != http.StatusOK {
				t.Fatalf("status %d, decode error %v", rec.Code, err)
			}
			if body.CookieReceived != tt.want {
				t.Errorf("cookieReceived = %v, want %v", body.CookieReceived, tt.want)
			}
			assertDiagCookie(t, rec.Result().Cookies())
		})
	}
}

func TestForwarded(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name    string
		headers []string
		want    []string
	}{
		{name: "no header", headers: nil, want: []string{}},
		{name: "one header, two proxies", headers: []string{"203.0.113.7, 10.0.0.2"}, want: []string{"203.0.113.7", "10.0.0.2"}},
		{name: "repeated header lines", headers: []string{"1.1.1.1", "10.0.0.2, 10.0.0.3"}, want: []string{"1.1.1.1", "10.0.0.2", "10.0.0.3"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			req := httptest.NewRequest(http.MethodGet, "/api/diag/forwarded", nil)
			req.RemoteAddr = "10.0.0.9:4321"
			for _, h := range tt.headers {
				req.Header.Add("X-Forwarded-For", h)
			}
			rec := httptest.NewRecorder()
			diag.Forwarded(rec, req)

			var body struct {
				XForwardedFor []string `json:"xForwardedFor"`
				RemoteAddr    string   `json:"remoteAddr"`
			}
			if err := json.NewDecoder(rec.Body).Decode(&body); err != nil || rec.Code != http.StatusOK {
				t.Fatalf("status %d, decode error %v", rec.Code, err)
			}
			if !slices.Equal(body.XForwardedFor, tt.want) || body.RemoteAddr != "10.0.0.9:4321" {
				t.Errorf("body = %+v, want entries %v and remoteAddr 10.0.0.9:4321", body, tt.want)
			}
		})
	}
}
