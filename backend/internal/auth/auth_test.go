package auth_test

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/auth"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database/dbtest"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
)

func TestMain(m *testing.M) { dbtest.Main(m) }

const (
	clientID    = "test-client-id"
	frontend    = "http://localhost:5173"
	callbackURL = frontend + "/api/auth/google/callback"
)

// ---------------------------------------------------------------------------
// A fake Google: it hands out codes and, at the token endpoint, refuses any
// exchange whose PKCE verifier doesn't match the challenge of the code.
// ---------------------------------------------------------------------------

type grant struct {
	challenge string
	idToken   string
}

type fakeGoogle struct {
	srv    *httptest.Server
	mu     sync.Mutex
	grants map[string]grant
	next   int
}

func newFakeGoogle(t *testing.T) *fakeGoogle {
	t.Helper()
	g := &fakeGoogle{grants: map[string]grant{}}
	g.srv = httptest.NewServer(http.HandlerFunc(g.token))
	t.Cleanup(g.srv.Close)
	return g
}

func (g *fakeGoogle) issue(challenge, idToken string) string {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.next++
	code := "code-" + string(rune('a'+g.next))
	g.grants[code] = grant{challenge, idToken}
	return code
}

func (g *fakeGoogle) token(w http.ResponseWriter, r *http.Request) {
	if err := r.ParseForm(); err != nil || r.URL.Path != "/token" {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}
	g.mu.Lock()
	gr, ok := g.grants[r.PostForm.Get("code")]
	delete(g.grants, r.PostForm.Get("code")) // codes are single use
	g.mu.Unlock()

	sum := sha256.Sum256([]byte(r.PostForm.Get("code_verifier")))
	switch {
	case !ok,
		r.PostForm.Get("grant_type") != "authorization_code",
		r.PostForm.Get("redirect_uri") != callbackURL,
		r.PostForm.Get("client_id") != clientID,
		r.PostForm.Get("client_secret") != "test-client-secret",
		base64.RawURLEncoding.EncodeToString(sum[:]) != gr.challenge:
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusBadRequest)
		_, _ = io.WriteString(w, `{"error":"invalid_grant"}`)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"access_token": "access", "token_type": "Bearer", "expires_in": 3600, "id_token": gr.idToken,
	})
}

func idToken(claims map[string]any) string {
	enc := func(v any) string {
		b, _ := json.Marshal(v)
		return base64.RawURLEncoding.EncodeToString(b)
	}
	return enc(map[string]string{"alg": "RS256", "typ": "JWT"}) + "." + enc(claims) + ".c2lnbmF0dXJl"
}

// ---------------------------------------------------------------------------
// Test environment: the real middleware chain, a migrated database, a clock
// the test can move.
// ---------------------------------------------------------------------------

type env struct {
	t       *testing.T
	pool    *pgxpool.Pool
	google  *fakeGoogle
	handler http.Handler
	clock   atomic.Int64 // offset in seconds
	logs    *syncBuffer
}

type syncBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *syncBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.Write(p)
}

func (b *syncBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.String()
}

func newEnv(t *testing.T) *env {
	t.Helper()
	pool, err := pgxpool.New(context.Background(), dbtest.NewDatabase(t))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)

	e := &env{t: t, pool: pool, google: newFakeGoogle(t), logs: &syncBuffer{}}
	logger := slog.New(slog.NewJSONHandler(e.logs, nil))
	svc, err := auth.New(pool, auth.Config{
		ClientID:     clientID,
		ClientSecret: "test-client-secret",
		CallbackURL:  callbackURL,
		StateSecret:  bytes.Repeat([]byte{3}, 32),
		AuthURL:      "https://accounts.example/auth",
		TokenURL:     e.google.srv.URL + "/token",
		Now:          func() time.Time { return time.Now().Add(time.Duration(e.clock.Load()) * time.Second) },
		Logger:       logger,
	})
	if err != nil {
		t.Fatal(err)
	}
	rt := httpserver.NewRouter()
	svc.Register(rt)
	e.handler = httpserver.NewHandler(httpserver.Options{FrontendOrigin: frontend, Logger: logger}, rt)
	return e
}

func (e *env) do(req *http.Request, cookies ...*http.Cookie) *http.Response {
	e.t.Helper()
	for _, c := range cookies {
		if c != nil {
			req.AddCookie(&http.Cookie{Name: c.Name, Value: c.Value})
		}
	}
	rec := httptest.NewRecorder()
	e.handler.ServeHTTP(rec, req)
	return rec.Result()
}

func (e *env) get(target string, cookies ...*http.Cookie) *http.Response {
	return e.do(httptest.NewRequest(http.MethodGet, target, nil), cookies...)
}

func cookieNamed(resp *http.Response, name string) *http.Cookie {
	for _, c := range resp.Cookies() {
		if c.Name == name {
			return c
		}
	}
	return nil
}

// start begins a sign-in and returns Google's URL and the state cookie.
func (e *env) start(returnTo string) (*url.URL, *http.Cookie) {
	e.t.Helper()
	target := "/api/auth/google"
	if returnTo != "" {
		target += "?return_to=" + url.QueryEscape(returnTo)
	}
	resp := e.get(target)
	if resp.StatusCode != http.StatusFound {
		e.t.Fatalf("start: status %d", resp.StatusCode)
	}
	loc, err := url.Parse(resp.Header.Get("Location"))
	if err != nil {
		e.t.Fatal(err)
	}
	c := cookieNamed(resp, auth.StateCookieName)
	if c == nil {
		e.t.Fatal("start set no state cookie")
	}
	return loc, c
}

func googleClaims(nonce string) map[string]any {
	now := time.Now()
	return map[string]any{
		"iss": "https://accounts.google.com", "aud": clientID, "azp": clientID,
		"sub": "google-sub-1", "email": "ada@example.com", "email_verified": true,
		"name": "Ada Buyer", "picture": "https://lh3.googleusercontent.com/ada",
		"iat": now.Unix(), "exp": now.Add(time.Hour).Unix(), "nonce": nonce,
	}
}

// signIn runs a whole sign-in. change edits the ID token claims; cookies
// are sent to the callback too (for example an old session cookie).
func (e *env) signIn(returnTo string, change func(map[string]any), cookies ...*http.Cookie) *http.Response {
	e.t.Helper()
	loc, state := e.start(returnTo)
	q := loc.Query()
	claims := googleClaims(q.Get("nonce"))
	if change != nil {
		change(claims)
	}
	code := e.google.issue(q.Get("code_challenge"), idToken(claims))
	cb := "/api/auth/google/callback?state=" + url.QueryEscape(q.Get("state")) + "&code=" + code
	return e.get(cb, append([]*http.Cookie{state}, cookies...)...)
}

func (e *env) count(sql string, args ...any) int {
	e.t.Helper()
	var n int
	if err := e.pool.QueryRow(context.Background(), sql, args...).Scan(&n); err != nil {
		e.t.Fatalf("%s: %v", sql, err)
	}
	return n
}

func (e *env) exec(sql string, args ...any) {
	e.t.Helper()
	if _, err := e.pool.Exec(context.Background(), sql, args...); err != nil {
		e.t.Fatalf("%s: %v", sql, err)
	}
}

func sessionID(c *http.Cookie) string {
	sum := sha256.Sum256([]byte(c.Value))
	return hex.EncodeToString(sum[:])
}

func wantRedirect(t *testing.T, resp *http.Response, want string) {
	t.Helper()
	if resp.StatusCode != http.StatusFound || resp.Header.Get("Location") != want {
		t.Fatalf("got %d to %q, want 302 to %q", resp.StatusCode, resp.Header.Get("Location"), want)
	}
}

// ---------------------------------------------------------------------------
// Starting a sign-in
// ---------------------------------------------------------------------------

func assertStrictCookieFlags(t *testing.T, c *http.Cookie) {
	t.Helper()
	if !c.HttpOnly || !c.Secure {
		t.Errorf("cookie HttpOnly/Secure = %+v", c)
	}
	if c.SameSite != http.SameSiteLaxMode || c.Path != "/" {
		t.Errorf("cookie SameSite/Path = %+v", c)
	}
	if c.Domain != "" {
		t.Errorf("cookie Domain = %q, want empty", c.Domain)
	}
}

func assertOAuthRedirectParams(t *testing.T, q url.Values) {
	t.Helper()
	checks := map[string]string{
		"response_type":         "code",
		"client_id":             clientID,
		"redirect_uri":          callbackURL,
		"code_challenge_method": "S256",
	}
	for k, want := range checks {
		if got := q.Get(k); got != want {
			t.Errorf("%s = %q, want %q", k, got, want)
		}
	}
	for _, k := range []string{"state", "code_challenge", "nonce"} {
		if len(q.Get(k)) < 22 {
			t.Errorf("%s = %q, want a random value", k, q.Get(k))
		}
	}
	if scopes := strings.Fields(q.Get("scope")); strings.Join(scopes, " ") != "openid email profile" {
		t.Errorf("scope = %q", q.Get("scope"))
	}
}

func TestStartRedirectsToGoogleWithPKCEAndNonce(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	loc, state := e.start("/cart")

	q := loc.Query()
	if loc.Scheme+"://"+loc.Host+loc.Path != "https://accounts.example/auth" {
		t.Errorf("redirect goes to %s", loc)
	}
	assertOAuthRedirectParams(t, q)
	assertStrictCookieFlags(t, state)
	if state.MaxAge != 300 {
		t.Errorf("state cookie MaxAge = %d, want 300", state.MaxAge)
	}

	// Two sign-ins never share a state, verifier or nonce.
	loc2, _ := e.start("")
	for _, k := range []string{"state", "code_challenge", "nonce"} {
		if loc2.Query().Get(k) == q.Get(k) {
			t.Errorf("%s repeated across sign-ins", k)
		}
	}
}

// ---------------------------------------------------------------------------
// The callback: success
// ---------------------------------------------------------------------------

func (e *env) verifyMeEndpoint(t *testing.T, session *http.Cookie) {
	t.Helper()
	me := e.get("/api/auth/me", session)
	if me.StatusCode != http.StatusOK {
		t.Fatalf("/me status %d", me.StatusCode)
	}
	var body struct {
		User map[string]any `json:"user"`
	}
	if err := json.NewDecoder(me.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	for k, want := range map[string]any{
		"email": "ada@example.com", "fullName": "Ada Buyer", "language": "en",
		"avatarUrl": "https://lh3.googleusercontent.com/ada", "username": nil,
	} {
		if body.User[k] != want {
			t.Errorf("user.%s = %v, want %v", k, body.User[k], want)
		}
	}
	if body.User["id"] == "" || body.User["createdAt"] == nil {
		t.Errorf("user = %v", body.User)
	}
}

func TestSignInCreatesUserAndSession(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	resp := e.signIn("/cart", nil)
	wantRedirect(t, resp, "/cart")

	session := cookieNamed(resp, auth.SessionCookieName)
	if session == nil {
		t.Fatal("no session cookie")
	}
	assertStrictCookieFlags(t, session)
	if raw, err := base64.RawURLEncoding.DecodeString(session.Value); err != nil || len(raw) != 32 {
		t.Errorf("session value is not 32 random bytes")
	}
	if c := cookieNamed(resp, auth.StateCookieName); c == nil || c.MaxAge >= 0 {
		t.Error("state cookie not cleared")
	}

	if n := e.count(`SELECT count(*) FROM users WHERE email = 'ada@example.com' AND full_name = 'Ada Buyer'
		AND avatar_url = 'https://lh3.googleusercontent.com/ada' AND username IS NULL AND role = 'USER' AND language = 'en'`); n != 1 {
		t.Errorf("users matching = %d, want 1", n)
	}
	if n := e.count(`SELECT count(*) FROM oauth_accounts WHERE provider = 'google' AND provider_user_id = 'google-sub-1'`); n != 1 {
		t.Errorf("oauth_accounts = %d, want 1", n)
	}
	if n := e.count(`SELECT count(*) FROM sessions WHERE id = $1
		AND expires_at BETWEEN now() + interval '29 days 23 hours' AND now() + interval '30 days 1 minute'`, sessionID(session)); n != 1 {
		t.Errorf("sessions with the cookie's hash and a 30-day expiry = %d, want 1", n)
	}
	e.verifyMeEndpoint(t, session)
}

func TestReturningUserGetsANewSessionAndNoDuplicate(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	first := cookieNamed(e.signIn("", nil), auth.SessionCookieName)
	// Signing in again from the same browser replaces the old session
	// (session fixation, edge case 1.2).
	resp := e.signIn("", nil, first)
	wantRedirect(t, resp, "/")
	second := cookieNamed(resp, auth.SessionCookieName)

	if second == nil || second.Value == first.Value {
		t.Fatal("no fresh session")
	}
	if n := e.count(`SELECT count(*) FROM users`); n != 1 {
		t.Errorf("users = %d, want 1", n)
	}
	if n := e.count(`SELECT count(*) FROM sessions WHERE id = $1`, sessionID(first)); n != 0 {
		t.Error("the old session was not deleted")
	}
	if e.get("/api/auth/me", first).StatusCode != http.StatusUnauthorized {
		t.Error("the old cookie still works")
	}
}

func TestChangedGoogleEmailIsUpdated(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.signIn("", nil)
	wantRedirect(t, e.signIn("", func(c map[string]any) { c["email"] = "ada.new@example.com" }), "/")
	if n := e.count(`SELECT count(*) FROM users WHERE email = 'ada.new@example.com'`); n != 1 {
		t.Error("email not updated")
	}
}

func TestChangedEmailTakenByAnotherUserIsKeptAndSignInSucceeds(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.signIn("", nil)
	e.signIn("", func(c map[string]any) { c["sub"] = "google-sub-2"; c["email"] = "bob@example.com" })

	resp := e.signIn("", func(c map[string]any) { c["email"] = "BOB@example.com" })
	wantRedirect(t, resp, "/")
	if cookieNamed(resp, auth.SessionCookieName) == nil {
		t.Fatal("sign-in failed")
	}
	if n := e.count(`SELECT count(*) FROM users WHERE email = 'ada@example.com'`); n != 1 {
		t.Error("the old email was not kept")
	}
	if !strings.Contains(e.logs.String(), "email_taken") {
		t.Errorf("not logged:\n%s", e.logs)
	}
}

// ---------------------------------------------------------------------------
// The callback: refusals
// ---------------------------------------------------------------------------

func TestNewGoogleAccountWithAnExistingEmailIsRefused(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.signIn("", nil)
	resp := e.signIn("", func(c map[string]any) { c["sub"] = "attacker-sub"; c["email"] = "Ada@Example.com" })
	wantRedirect(t, resp, "/login?error=oauth_failed")
	if cookieNamed(resp, auth.SessionCookieName) != nil {
		t.Error("a session cookie was set")
	}
	if n := e.count(`SELECT count(*) FROM oauth_accounts`); n != 1 {
		t.Errorf("oauth_accounts = %d, want 1 (never merged by email)", n)
	}
	if !strings.Contains(e.logs.String(), "email_belongs_to_another_user") {
		t.Errorf("not logged:\n%s", e.logs)
	}
}

func TestBannedUserGetsNoSession(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.signIn("", nil)
	e.exec(`UPDATE users SET banned_at = now()`)

	resp := e.signIn("", nil)
	wantRedirect(t, resp, "/login?error=account_suspended")
	if n := e.count(`SELECT count(*) FROM sessions`); n != 0 {
		t.Error("a banned user retained old sessions")
	}
	if !hasClearedCookie(resp, auth.SessionCookieName) {
		t.Error("a banned user got an active session cookie instead of clearing it")
	}
}

func hasClearedCookie(resp *http.Response, name string) bool {
	c := cookieNamed(resp, name)
	if c == nil || c.MaxAge >= 0 {
		return false
	}
	return c.Value == ""
}

func TestBadIDTokensAreRefused(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name   string
		change func(map[string]any)
	}{
		{"email not verified", func(c map[string]any) { c["email_verified"] = false }},
		{"email_verified missing", func(c map[string]any) { delete(c, "email_verified") }},
		{"wrong nonce", func(c map[string]any) { c["nonce"] = "replayed" }},
		{"no nonce", func(c map[string]any) { delete(c, "nonce") }},
		{"another app's token", func(c map[string]any) { c["aud"] = "other-client" }},
		{"audience list with another azp", func(c map[string]any) { c["aud"] = []string{clientID, "other"}; c["azp"] = "other" }},
		{"wrong issuer", func(c map[string]any) { c["iss"] = "https://evil.example" }},
		{"expired", func(c map[string]any) { c["exp"] = time.Now().Add(-time.Hour).Unix() }},
		{"no subject", func(c map[string]any) { delete(c, "sub") }},
		{"no email", func(c map[string]any) { delete(c, "email") }},
	}
	e := newEnv(t)
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			resp := e.signIn("/cart", tt.change)
			wantRedirect(t, resp, "/login?error=oauth_failed")
			if cookieNamed(resp, auth.SessionCookieName) != nil {
				t.Error("a session cookie was set")
			}
		})
	}
	if n := e.count(`SELECT count(*) FROM users`); n != 0 {
		t.Errorf("users = %d, want 0", n)
	}
}

func TestStateProblemsAskToTryAgain(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	callback := func(state string, cookie *http.Cookie) *http.Response {
		return e.get("/api/auth/google/callback?code=x&state="+url.QueryEscape(state), cookie)
	}

	t.Run("no state cookie", func(t *testing.T) {
		loc, _ := e.start("")
		wantRedirect(t, callback(loc.Query().Get("state"), nil), "/login?error=try_again")
	})
	t.Run("state from another tab", func(t *testing.T) {
		_, cookieA := e.start("")
		locB, _ := e.start("")
		wantRedirect(t, callback(locB.Query().Get("state"), cookieA), "/login?error=try_again")
	})
	t.Run("tampered cookie", func(t *testing.T) {
		loc, c := e.start("")
		// Change the MAC's first character: all its 6 bits count, so the
		// decoded MAC always differs. (Replacing the last characters did not
		// always: the last one carries 2 ignored bits, a ~1-in-1000 flake.)
		forged := *c
		i := strings.LastIndex(c.Value, ".") + 1
		swap := byte('A')
		if c.Value[i] == 'A' {
			swap = 'B'
		}
		forged.Value = c.Value[:i] + string(swap) + c.Value[i+1:]
		wantRedirect(t, callback(loc.Query().Get("state"), &forged), "/login?error=try_again")
	})
	t.Run("expired after 5 minutes", func(t *testing.T) {
		loc, c := e.start("")
		e.clock.Store(301)
		defer e.clock.Store(0)
		resp := callback(loc.Query().Get("state"), c)
		wantRedirect(t, resp, "/login?error=try_again")
		if sc := cookieNamed(resp, auth.StateCookieName); sc == nil || sc.MaxAge >= 0 {
			t.Error("state cookie not cleared")
		}
	})
}

func TestGoogleErrorsFailTheSignIn(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	t.Run("user denied consent", func(t *testing.T) {
		loc, c := e.start("")
		resp := e.get("/api/auth/google/callback?error=access_denied&state="+url.QueryEscape(loc.Query().Get("state")), c)
		wantRedirect(t, resp, "/login?error=oauth_failed")
	})
	t.Run("code exchange refused", func(t *testing.T) {
		loc, c := e.start("")
		resp := e.get("/api/auth/google/callback?code=unknown&state="+url.QueryEscape(loc.Query().Get("state")), c)
		wantRedirect(t, resp, "/login?error=oauth_failed")
	})
	t.Run("PKCE verifier does not match", func(t *testing.T) {
		loc, c := e.start("")
		code := e.google.issue("a-different-challenge", idToken(googleClaims(loc.Query().Get("nonce"))))
		resp := e.get("/api/auth/google/callback?code="+code+"&state="+url.QueryEscape(loc.Query().Get("state")), c)
		wantRedirect(t, resp, "/login?error=oauth_failed")
	})
}

func TestReturnPathMustBeSameOrigin(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	tests := map[string]string{
		"//evil.example":          "/",
		"https://evil.example/x":  "/",
		"/\\evil.example":         "/",
		"cart":                    "/",
		"/orders?page=2":          "/orders?page=2",
		"/product/stardew-valley": "/product/stardew-valley",
	}
	for in, want := range tests {
		wantRedirect(t, e.signIn(in, nil), want)
	}
}

// ---------------------------------------------------------------------------
// Sessions on later requests
// ---------------------------------------------------------------------------

func TestInvalidSessionsAreUnauthenticated(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name     string
		breakSQL string
	}{
		{"expired", `UPDATE sessions SET expires_at = now() - interval '1 second'`},
		{"older than 90 days", `UPDATE sessions SET created_at = now() - interval '91 days'`},
		{"version bumped (signed out everywhere)", `UPDATE users SET session_version = session_version + 1`},
		{"banned", `UPDATE users SET banned_at = now()`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			e := newEnv(t)
			session := cookieNamed(e.signIn("", nil), auth.SessionCookieName)
			if e.get("/api/auth/me", session).StatusCode != http.StatusOK {
				t.Fatal("fresh session refused")
			}
			e.exec(tt.breakSQL)
			resp := e.get("/api/auth/me", session)
			if resp.StatusCode != http.StatusUnauthorized {
				t.Fatalf("status %d, want 401", resp.StatusCode)
			}
			var body struct {
				Error struct{ Code string } `json:"error"`
			}
			_ = json.NewDecoder(resp.Body).Decode(&body)
			if body.Error.Code != "UNAUTHENTICATED" {
				t.Errorf("code = %q", body.Error.Code)
			}
		})
	}

	t.Run("no cookie or an unknown one", func(t *testing.T) {
		t.Parallel()
		e := newEnv(t)
		if e.get("/api/auth/me").StatusCode != http.StatusUnauthorized {
			t.Error("no cookie: not 401")
		}
		unknown := &http.Cookie{Name: auth.SessionCookieName, Value: base64.RawURLEncoding.EncodeToString(make([]byte, 32))}
		if e.get("/api/auth/me", unknown).StatusCode != http.StatusUnauthorized {
			t.Error("unknown cookie: not 401")
		}
	})
}

func TestSessionsSlideButNeverPast90Days(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	session := cookieNamed(e.signIn("", nil), auth.SessionCookieName)
	id := sessionID(session)

	// Used after a while: pushed back to 30 days from now.
	e.exec(`UPDATE sessions SET created_at = now() - interval '5 days', expires_at = now() + interval '25 days' WHERE id = $1`, id)
	e.get("/api/auth/me", session)
	if n := e.count(`SELECT count(*) FROM sessions WHERE id = $1 AND expires_at > now() + interval '29 days 23 hours'`, id); n != 1 {
		t.Error("expiry did not slide to 30 days")
	}

	// Near the cap: stops at created_at + 90 days.
	e.exec(`UPDATE sessions SET created_at = now() - interval '80 days', expires_at = now() + interval '2 days' WHERE id = $1`, id)
	e.get("/api/auth/me", session)
	if n := e.count(`SELECT count(*) FROM sessions WHERE id = $1 AND expires_at = created_at + interval '90 days'`, id); n != 1 {
		t.Error("expiry not capped at 90 days")
	}

	// At the cap there is nothing left to extend: no write on every request.
	var before, after string
	if err := e.pool.QueryRow(context.Background(), `SELECT xmin::text FROM sessions WHERE id = $1`, id).Scan(&before); err != nil {
		t.Fatal(err)
	}
	e.get("/api/auth/me", session)
	if err := e.pool.QueryRow(context.Background(), `SELECT xmin::text FROM sessions WHERE id = $1`, id).Scan(&after); err != nil {
		t.Fatal(err)
	}
	if before != after {
		t.Error("a session at the 90-day cap was rewritten")
	}
}

// ---------------------------------------------------------------------------
// Logout
// ---------------------------------------------------------------------------

func TestLogoutDeletesTheSession(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	session := cookieNamed(e.signIn("", nil), auth.SessionCookieName)

	req := httptest.NewRequest(http.MethodPost, "/api/auth/logout", nil)
	req.Header.Set("Origin", frontend)
	resp := e.do(req, session)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("status %d, want 204", resp.StatusCode)
	}
	if c := cookieNamed(resp, auth.SessionCookieName); c == nil || c.MaxAge >= 0 {
		t.Error("cookie not cleared")
	}
	if n := e.count(`SELECT count(*) FROM sessions`); n != 0 {
		t.Errorf("sessions = %d, want 0", n)
	}
	if e.get("/api/auth/me", session).StatusCode != http.StatusUnauthorized {
		t.Error("cookie still works after logout")
	}

	// Signing out again, or with no cookie, is harmless.
	again := httptest.NewRequest(http.MethodPost, "/api/auth/logout", nil)
	again.Header.Set("Origin", frontend)
	if got := e.do(again).StatusCode; got != http.StatusNoContent {
		t.Errorf("logout without a session = %d, want 204", got)
	}
}

func TestLogoutFromAnotherSiteIsRefused(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	session := cookieNamed(e.signIn("", nil), auth.SessionCookieName)
	req := httptest.NewRequest(http.MethodPost, "/api/auth/logout", nil)
	req.Header.Set("Origin", "https://evil.example")
	if got := e.do(req, session).StatusCode; got != http.StatusForbidden {
		t.Fatalf("status %d, want 403", got)
	}
	if n := e.count(`SELECT count(*) FROM sessions`); n != 1 {
		t.Error("session deleted by a cross-site request")
	}
}

func TestRequireUserGuardsOtherRoutes(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	svc, err := auth.New(e.pool, auth.Config{
		ClientID: clientID, ClientSecret: "s", CallbackURL: callbackURL, StateSecret: bytes.Repeat([]byte{3}, 32),
	})
	if err != nil {
		t.Fatal(err)
	}
	h := svc.Authenticate(auth.RequireUser(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		u, ok := auth.UserFrom(r.Context())
		if !ok {
			t.Error("no user in context")
		}
		_, _ = io.WriteString(w, u.Email)
	})))
	session := cookieNamed(e.signIn("", nil), auth.SessionCookieName)

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/wishlist", nil)
	req.AddCookie(&http.Cookie{Name: session.Name, Value: session.Value})
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || rec.Body.String() != "ada@example.com" {
		t.Fatalf("signed in: %d %q", rec.Code, rec.Body)
	}

	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/wishlist", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("signed out: %d, want 401", rec.Code)
	}
}

func TestSignIn_SanitizesUnsafePictureAndNameClaims(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	session := cookieNamed(e.signIn("", func(c map[string]any) {
		c["picture"] = "javascript:alert(1)"
		c["name"] = "Ada<script>alert(1)</script>\nLovelace"
	}), auth.SessionCookieName)
	if session == nil {
		t.Fatal("missing session cookie")
	}
	resp := e.get("/api/auth/me", session)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("/api/auth/me = %d", resp.StatusCode)
	}
	var payload struct {
		User struct {
			FullName  *string `json:"fullName"`
			AvatarURL *string `json:"avatarUrl"`
		} `json:"user"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		t.Fatal(err)
	}
	if payload.User.AvatarURL != nil {
		t.Errorf("AvatarURL = %q, want nil for non-https picture claim", *payload.User.AvatarURL)
	}
	if payload.User.FullName == nil || strings.ContainsAny(*payload.User.FullName, "<>\n") {
		t.Errorf("FullName = %v, want HTML/control chars stripped", payload.User.FullName)
	}
}
