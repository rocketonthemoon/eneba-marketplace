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

func (e *env) mustPatchUser(c *http.Cookie, body string) user {
	e.t.Helper()
	r := e.patch(c, body)
	if r.code != http.StatusOK {
		e.t.Fatalf("PATCH %s = %d %s, want 200", body, r.code, r.body)
	}
	return r.user(e.t)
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

type wantProfile struct {
	username string
	fullName string
	language string
}

func assertProfile(t *testing.T, u user, want wantProfile) {
	t.Helper()
	if str(u.Username) != want.username {
		t.Errorf("username = %s, want %s", str(u.Username), want.username)
	}
	if str(u.FullName) != want.fullName {
		t.Errorf("fullName = %s, want %s", str(u.FullName), want.fullName)
	}
	if u.Language != want.language {
		t.Errorf("language = %s, want %s", u.Language, want.language)
	}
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
	assertProfile(t, u, wantProfile{username: "<nil>", fullName: "Buyer ada", language: "en"})
	if u.Email != "ada@example.com" || str(u.AvatarURL) != "https://lh3.example.com/a.png" {
		t.Errorf("identity fields = %+v", u)
	}
	if u.ID == "" || u.CreatedAt == "" {
		t.Errorf("metadata fields = %+v", u)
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

	assertProfile(t, e.mustPatchUser(c, `{"username":"keyhunter"}`),
		wantProfile{username: "keyhunter", fullName: "Buyer ada", language: "en"})
	assertProfile(t, e.mustPatchUser(c, `{"language":"lt"}`),
		wantProfile{username: "keyhunter", fullName: "Buyer ada", language: "lt"})
	assertProfile(t, e.mustPatchUser(c, `{"fullName":"  Ada Lovelace  "}`),
		wantProfile{username: "keyhunter", fullName: "Ada Lovelace", language: "lt"})
	assertProfile(t, e.mustPatchUser(c, `{}`),
		wantProfile{username: "keyhunter", fullName: "Ada Lovelace", language: "lt"})

	// Saved: a fresh GET shows the same.
	assertProfile(t, e.do(http.MethodGet, "", c).user(t),
		wantProfile{username: "keyhunter", fullName: "Ada Lovelace", language: "lt"})
}

func TestPatchAllFieldsAtOnce(t *testing.T) {
	e := newEnv(t)
	c := e.signIn("ada")
	u := e.mustPatchUser(c, `{"fullName":"Ada Buyer","username":"ada_99","language":"lt"}`)
	assertProfile(t, u, wantProfile{username: "ada_99", fullName: "Ada Buyer", language: "lt"})
}

func TestEmailAndAvatarAreIgnored(t *testing.T) {
	e := newEnv(t)
	c := e.signIn("ada")
	u := e.mustPatchUser(c, `{"email":"evil@example.com","avatarUrl":"https://evil.example.com/x.png","role":"ADMIN","language":"lt"}`)
	if u.Email != "ada@example.com" || str(u.AvatarURL) != "https://lh3.example.com/a.png" {
		t.Errorf("immutable fields changed: %+v", u)
	}
	if u.Language != "lt" {
		t.Errorf("language = %s, want lt", u.Language)
	}
}

// Edge case 7.1: another buyer's name is refused, and the refused request
// saves nothing.
func TestUsernameTaken(t *testing.T) {
	e := newEnv(t)
	ada := e.signIn("ada")
	bob := e.signIn("bob")
	e.mustPatchUser(ada, `{"username":"keyhunter"}`)

	r := e.patch(bob, `{"username":"keyhunter","language":"lt"}`)
	if r.code != http.StatusConflict {
		t.Fatalf("taken = %d %s, want 409", r.code, r.body)
	}
	if code, _ := r.errorCode(t); code != "USERNAME_TAKEN" {
		t.Errorf("code = %s", code)
	}
	// Nothing in the refused request was saved.
	assertProfile(t, e.do(http.MethodGet, "", bob).user(t),
		wantProfile{username: "<nil>", fullName: "Buyer bob", language: "en"})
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
		e.mustPatchUser(c, `{"username":"keyhunter"}`)
	}
}

func assertValidationFailure(t *testing.T, r response, wantFields []string) {
	t.Helper()
	if r.code != http.StatusBadRequest {
		t.Fatalf("= %d %s, want 400", r.code, r.body)
	}
	code, fields := r.errorCode(t)
	if code != "VALIDATION_FAILED" {
		t.Errorf("code = %s", code)
	}
	if wantFields != nil && !slices.Equal(fields, wantFields) {
		t.Errorf("fields = %v, want %v", fields, wantFields)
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
			assertValidationFailure(t, e.patch(c, tt.body), tt.fields)
		})
	}
	// Nothing was saved by any refused request.
	assertProfile(t, e.do(http.MethodGet, "", c).user(t),
		wantProfile{username: "<nil>", fullName: "Buyer ada", language: "en"})
}

func TestLongestValidValues(t *testing.T) {
	e := newEnv(t)
	c := e.signIn("ada")
	name := strings.Repeat("ą", 100) // 100 characters, 200 bytes
	u := e.mustPatchUser(c, `{"fullName":"`+name+`","username":"`+strings.Repeat("z", 30)+`"}`)
	if str(u.FullName) != name {
		t.Errorf("fullName = %s, want %s", str(u.FullName), name)
	}
}

// A buyer only ever changes their own row.
func TestOnlyYourOwnAccount(t *testing.T) {
	e := newEnv(t)
	ada := e.signIn("ada")
	bob := e.signIn("bob")
	e.mustPatchUser(ada, `{"fullName":"Ada Changed","language":"lt"}`)
	assertProfile(t, e.do(http.MethodGet, "", bob).user(t),
		wantProfile{username: "<nil>", fullName: "Buyer bob", language: "en"})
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
