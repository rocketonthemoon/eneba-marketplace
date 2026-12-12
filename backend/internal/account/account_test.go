package account_test

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/account"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/auth"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database/dbtest"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
)

func TestMain(m *testing.M) { dbtest.Main(m) }

const origin = "http://localhost:5173"

// ---------------------------------------------------------------------------
// Test environment: real auth middleware, real database.
// ---------------------------------------------------------------------------

type env struct {
	t       *testing.T
	pool    *pgxpool.Pool
	handler http.Handler
}

func newEnv(t *testing.T) *env {
	t.Helper()
	ctx := context.Background()
	pool, err := database.Open(ctx, dbtest.NewDatabase(t))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))

	authSvc, err := auth.New(pool, auth.Config{
		ClientID: "id", ClientSecret: "secret", CallbackURL: origin + "/api/auth/google/callback",
		StateSecret: bytes.Repeat([]byte{3}, 32), Logger: logger,
	})
	if err != nil {
		t.Fatal(err)
	}
	rt := httpserver.NewRouter()
	account.New(pool, logger).Register(rt, func(h http.Handler) http.Handler {
		return authSvc.Authenticate(auth.RequireUser(h))
	})
	return &env{t: t, pool: pool, handler: httpserver.NewHandler(httpserver.Options{
		FrontendOrigin: origin, RateLimitPerMinute: 100000, Logger: logger,
	}, rt)}
}

// signIn creates a user (name, Google avatar, English) with a live session
// and returns its cookie.
func (e *env) signIn(name string) *http.Cookie {
	e.t.Helper()
	var userID string
	if err := e.pool.QueryRow(context.Background(), `
		INSERT INTO users (id, email, full_name, avatar_url)
		VALUES (gen_random_uuid(), $1, $2, 'https://lh3.example.com/a.png') RETURNING id`,
		name+"@example.com", "Buyer "+name).Scan(&userID); err != nil {
		e.t.Fatal(err)
	}
	value := "session-cookie-" + name
	sum := sha256.Sum256([]byte(value)) // the auth package stores only this hash
	if _, err := e.pool.Exec(context.Background(),
		`INSERT INTO sessions (id, user_id, session_version, expires_at) VALUES ($1, $2, 1, now() + interval '1 day')`,
		hex.EncodeToString(sum[:]), userID); err != nil {
		e.t.Fatal(err)
	}
	return &http.Cookie{Name: auth.SessionCookieName, Value: value}
}

type response struct {
	code int
	body []byte
}

func (e *env) do(method, body string, cookie *http.Cookie) response {
	e.t.Helper()
	var r io.Reader
	if body != "" {
		r = strings.NewReader(body)
	}
	req := httptest.NewRequest(method, "/api/account", r)
	if method != http.MethodGet {
		req.Header.Set("Origin", origin)
		req.Header.Set("Content-Type", "application/json")
	}
	if cookie != nil {
		req.AddCookie(cookie)
	}
	rec := httptest.NewRecorder()
	e.handler.ServeHTTP(rec, req)
	return response{rec.Code, rec.Body.Bytes()}
}

func (e *env) patch(c *http.Cookie, body string) response {
	e.t.Helper()
	return e.do(http.MethodPatch, body, c)
}

type user struct {
	ID        string  `json:"id"`
	Email     string  `json:"email"`
	Username  *string `json:"username"`
	FullName  *string `json:"fullName"`
	AvatarURL *string `json:"avatarUrl"`
	Language  string  `json:"language"`
	CreatedAt string  `json:"createdAt"`
}

func (r response) user(t *testing.T) user {
	t.Helper()
	var body struct {
		User *user `json:"user"`
	}
	if err := json.Unmarshal(r.body, &body); err != nil || body.User == nil {
		t.Fatalf("body %s: want {user}: %v", r.body, err)
	}
	return *body.User
}

type apiError struct {
	Error struct {
		Code    string `json:"code"`
		Details struct {
			Fields []struct {
				Field  string `json:"field"`
				Reason string `json:"reason"`
			} `json:"fields"`
		} `json:"details"`
	} `json:"error"`
}

func (r response) errorCode(t *testing.T) (string, []string) {
	t.Helper()
	var e apiError
	if err := json.Unmarshal(r.body, &e); err != nil {
		t.Fatalf("body %s: %v", r.body, err)
	}
	var fields []string
	for _, f := range e.Error.Details.Fields {
		if f.Reason != "format" {
			t.Errorf("field %s reason %q, want format", f.Field, f.Reason)
		}
		fields = append(fields, f.Field)
	}
	slices.Sort(fields)
	return e.Error.Code, fields
}

func str(p *string) string {
	if p == nil {
		return "<nil>"
	}
	return *p
}

// ---------------------------------------------------------------------------
// GET /api/account (US-6.1)
// ---------------------------------------------------------------------------

func TestGetAccount(t *testing.T) {
	e := newEnv(t)
	c := e.signIn("ada")

	r := e.do(http.MethodGet, "", c)
	if r.code != http.StatusOK {
		t.Fatalf("GET = %d %s", r.code, r.body)
	}
	u := r.user(t)
	if u.Email != "ada@example.com" || str(u.FullName) != "Buyer ada" || u.Username != nil ||
		str(u.AvatarURL) != "https://lh3.example.com/a.png" || u.Language != "en" || u.ID == "" || u.CreatedAt == "" {
		t.Errorf("user = %+v", u)
	}
}

func TestSignedOutIsRefused(t *testing.T) {
	e := newEnv(t)
	for _, method := range []string{http.MethodGet, http.MethodPatch} {
		if r := e.do(method, `{"language":"lt"}`, nil); r.code != http.StatusUnauthorized {
			t.Errorf("%s signed out = %d, want 401", method, r.code)
		}
	}
}

// ---------------------------------------------------------------------------
// PATCH /api/account (US-6.2, US-6.3)
// ---------------------------------------------------------------------------

func TestPatchChangesOnlyTheFieldsSent(t *testing.T) {
	e := newEnv(t)
	c := e.signIn("ada")

	r := e.patch(c, `{"username":"keyhunter"}`)
	if r.code != http.StatusOK {
		t.Fatalf("username = %d %s", r.code, r.body)
	}
	if u := r.user(t); str(u.Username) != "keyhunter" || str(u.FullName) != "Buyer ada" || u.Language != "en" {
		t.Errorf("after username: %+v", u)
	}

	r = e.patch(c, `{"language":"lt"}`)
	if u := r.user(t); r.code != http.StatusOK || u.Language != "lt" || str(u.Username) != "keyhunter" {
		t.Errorf("after language: %d %+v", r.code, u)
	}

	r = e.patch(c, `{"fullName":"  Ada Lovelace  "}`)
	if u := r.user(t); r.code != http.StatusOK || str(u.FullName) != "Ada Lovelace" || u.Language != "lt" {
		t.Errorf("after fullName (trimmed): %d %+v", r.code, u)
	}

	r = e.patch(c, `{}`)
	if u := r.user(t); r.code != http.StatusOK || str(u.FullName) != "Ada Lovelace" || str(u.Username) != "keyhunter" || u.Language != "lt" {
		t.Errorf("empty body: %d %+v", r.code, u)
	}

	// Saved: a fresh GET shows the same.
	if u := e.do(http.MethodGet, "", c).user(t); str(u.FullName) != "Ada Lovelace" || str(u.Username) != "keyhunter" || u.Language != "lt" {
		t.Errorf("GET after PATCH: %+v", u)
	}
}

func TestPatchAllFieldsAtOnce(t *testing.T) {
	e := newEnv(t)
	c := e.signIn("ada")
	r := e.patch(c, `{"fullName":"Ada Buyer","username":"ada_99","language":"lt"}`)
	if u := r.user(t); r.code != http.StatusOK || str(u.FullName) != "Ada Buyer" || str(u.Username) != "ada_99" || u.Language != "lt" {
		t.Errorf("%d %+v", r.code, u)
	}
}

func TestEmailAndAvatarAreIgnored(t *testing.T) {
	e := newEnv(t)
	c := e.signIn("ada")
	r := e.patch(c, `{"email":"evil@example.com","avatarUrl":"https://evil.example.com/x.png","role":"ADMIN","language":"lt"}`)
	u := r.user(t)
	if r.code != http.StatusOK || u.Email != "ada@example.com" || str(u.AvatarURL) != "https://lh3.example.com/a.png" || u.Language != "lt" {
		t.Errorf("%d %+v", r.code, u)
	}
}

// Edge case 7.1: another buyer's name is refused, and the refused request
// saves nothing.
func TestUsernameTaken(t *testing.T) {
	e := newEnv(t)
	ada := e.signIn("ada")
	bob := e.signIn("bob")
	if r := e.patch(ada, `{"username":"keyhunter"}`); r.code != http.StatusOK {
		t.Fatalf("ada = %d %s", r.code, r.body)
	}

	r := e.patch(bob, `{"username":"keyhunter","language":"lt"}`)
	if r.code != http.StatusConflict {
		t.Fatalf("taken = %d %s, want 409", r.code, r.body)
	}
	if code, _ := r.errorCode(t); code != "USERNAME_TAKEN" {
		t.Errorf("code = %s", code)
	}
	// Nothing in the refused request was saved.
	if u := e.do(http.MethodGet, "", bob).user(t); u.Username != nil || u.Language != "en" {
		t.Errorf("bob after 409: %+v", u)
	}
}

// Edge case 7.1: two buyers racing for one name. The lower(username) index
// decides, so exactly one wins; there is no check-then-update gap.
func TestUsernameRace(t *testing.T) {
	e := newEnv(t)
	const buyers = 8
	cookies := make([]*http.Cookie, buyers)
	for i := range cookies {
		cookies[i] = e.signIn(fmt.Sprintf("racer%d", i))
	}
	codes := make([]int, buyers)
	var wg sync.WaitGroup
	start := make(chan struct{})
	for i, c := range cookies {
		wg.Go(func() {
			<-start
			codes[i] = e.patch(c, `{"username":"keyhunter"}`).code
		})
	}
	close(start)
	wg.Wait()
	won, lost := 0, 0
	for _, code := range codes {
		switch code {
		case http.StatusOK:
			won++
		case http.StatusConflict:
			lost++
		}
	}
	if won != 1 || lost != buyers-1 {
		t.Errorf("codes = %v, want one 200 and the rest 409", codes)
	}
}

func TestKeepingYourOwnUsername(t *testing.T) {
	e := newEnv(t)
	c := e.signIn("ada")
	for range 2 {
		if r := e.patch(c, `{"username":"keyhunter"}`); r.code != http.StatusOK {
			t.Fatalf("= %d %s", r.code, r.body)
		}
	}
}

func TestValidation(t *testing.T) {
	long := strings.Repeat("é", 101)
	tests := []struct {
		name   string
		body   string
		fields []string // nil: the body itself is malformed
	}{
		{"username too short", `{"username":"ab"}`, []string{"username"}},
		{"username too long", `{"username":"` + strings.Repeat("a", 31) + `"}`, []string{"username"}},
		{"username capitals", `{"username":"KeyHunter"}`, []string{"username"}},
		{"username space", `{"username":"key hunter"}`, []string{"username"}},
		{"username HTML", `{"username":"<b>x</b>"}`, []string{"username"}},
		{"username null", `{"username":null}`, []string{"username"}},
		{"username number", `{"username":42}`, nil},
		{"fullName empty", `{"fullName":""}`, []string{"fullName"}},
		{"fullName spaces only", `{"fullName":"   "}`, []string{"fullName"}},
		{"fullName too long", `{"fullName":"` + long + `"}`, []string{"fullName"}},
		{"fullName HTML", `{"fullName":"<script>alert(1)</script>"}`, []string{"fullName"}},
		{"fullName angle bracket", `{"fullName":"Ada > Bob"}`, []string{"fullName"}},
		{"fullName newline", `{"fullName":"Ada\nBuyer"}`, []string{"fullName"}},
		{"fullName tab", `{"fullName":"Ada\tBuyer"}`, []string{"fullName"}},
		{"fullName null", `{"fullName":null}`, []string{"fullName"}},
		{"fullName right-to-left override", `{"fullName":"Ada\u202eBuyer"}`, []string{"fullName"}},
		{"fullName zero-width space", `{"fullName":"Ada\u200bBuyer"}`, []string{"fullName"}},
		{"language other", `{"language":"de"}`, []string{"language"}},
		{"language upper", `{"language":"LT"}`, []string{"language"}},
		{"language null", `{"language":null}`, []string{"language"}},
		{"every field bad", `{"username":"A","fullName":"","language":"fr"}`, []string{"fullName", "language", "username"}},
		{"not JSON", `{"language":`, nil},
		{"array", `[]`, nil},
	}
	e := newEnv(t)
	c := e.signIn("ada")
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r := e.patch(c, tt.body)
			if r.code != http.StatusBadRequest {
				t.Fatalf("= %d %s, want 400", r.code, r.body)
			}
			code, fields := r.errorCode(t)
			if code != "VALIDATION_FAILED" {
				t.Errorf("code = %s", code)
			}
			if tt.fields != nil && !slices.Equal(fields, tt.fields) {
				t.Errorf("fields = %v, want %v", fields, tt.fields)
			}
		})
	}
	// Nothing was saved by any refused request.
	if u := e.do(http.MethodGet, "", c).user(t); u.Username != nil || str(u.FullName) != "Buyer ada" || u.Language != "en" {
		t.Errorf("after the refused requests: %+v", u)
	}
}

func TestLongestValidValues(t *testing.T) {
	e := newEnv(t)
	c := e.signIn("ada")
	name := strings.Repeat("ą", 100) // 100 characters, 200 bytes
	r := e.patch(c, `{"fullName":"`+name+`","username":"`+strings.Repeat("z", 30)+`"}`)
	if u := r.user(t); r.code != http.StatusOK || str(u.FullName) != name {
		t.Errorf("%d %s", r.code, r.body)
	}
}

// A buyer only ever changes their own row.
func TestOnlyYourOwnAccount(t *testing.T) {
	e := newEnv(t)
	ada := e.signIn("ada")
	bob := e.signIn("bob")
	if r := e.patch(ada, `{"fullName":"Ada Changed","language":"lt"}`); r.code != http.StatusOK {
		t.Fatalf("= %d", r.code)
	}
	if u := e.do(http.MethodGet, "", bob).user(t); str(u.FullName) != "Buyer bob" || u.Language != "en" {
		t.Errorf("bob = %+v", u)
	}
}

func TestResponsesAreNotCached(t *testing.T) {
	e := newEnv(t)
	c := e.signIn("ada")
	req := httptest.NewRequest(http.MethodGet, "/api/account", nil)
	req.AddCookie(c)
	rec := httptest.NewRecorder()
	e.handler.ServeHTTP(rec, req)
	if got := rec.Header().Get("Cache-Control"); got != "no-store" {
		t.Errorf("Cache-Control = %q", got)
	}
}
