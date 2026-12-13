package auth

import (
	"context"
	"crypto/subtle"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/oauth2"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
)

// SessionCookieName is the session cookie (api-conventions.md §3).
const SessionCookieName = "__Host-session"

// CodeUnauthenticated: no session, an expired one, or a banned user.
const CodeUnauthenticated = "UNAUTHENTICATED"

// Google's OAuth endpoints.
const (
	GoogleAuthURL  = "https://accounts.google.com/o/oauth2/v2/auth"
	GoogleTokenURL = "https://oauth2.googleapis.com/token"
)

// Where the callback sends the browser when sign-in fails (US-1.1).
const (
	loginTryAgain  = "/login?error=try_again"
	loginFailed    = "/login?error=oauth_failed"
	loginSuspended = "/login?error=account_suspended"
)

// Config holds what sign-in needs. The values come from the GOOGLE_* and
// OAUTH_* variables (operations.md §1); the URLs and clock are for tests.
type Config struct {
	ClientID     string
	ClientSecret string
	CallbackURL  string
	StateSecret  []byte // 32 bytes; signs the state cookie
	AuthURL      string // default GoogleAuthURL
	TokenURL     string // default GoogleTokenURL
	HTTPClient   *http.Client
	Now          func() time.Time
	Logger       *slog.Logger
}

// Service runs Google sign-in and checks sessions.
type Service struct {
	cfg    Config
	oauth  *oauth2.Config
	pool   *pgxpool.Pool
	client *http.Client
	now    func() time.Time
	logger *slog.Logger
}

// User is the signed-in buyer, as GET /api/auth/me returns it
// (api-contracts.md).
type User struct {
	ID        uuid.UUID `json:"id"`
	Email     string    `json:"email"`
	Username  *string   `json:"username"`
	FullName  *string   `json:"fullName"`
	AvatarURL *string   `json:"avatarUrl"`
	Language  string    `json:"language"`
	CreatedAt time.Time `json:"createdAt"`
}

// New checks the config and returns the service.
func New(pool *pgxpool.Pool, c Config) (*Service, error) {
	if c.ClientID == "" || c.ClientSecret == "" || c.CallbackURL == "" {
		return nil, errors.New("auth: client id, client secret and callback URL are required")
	}
	if len(c.StateSecret) != 32 {
		return nil, errors.New("auth: the state secret must be 32 bytes")
	}
	if c.AuthURL == "" {
		c.AuthURL = GoogleAuthURL
	}
	if c.TokenURL == "" {
		c.TokenURL = GoogleTokenURL
	}
	s := &Service{
		cfg:    c,
		pool:   pool,
		client: c.HTTPClient,
		now:    c.Now,
		logger: c.Logger,
		oauth: &oauth2.Config{
			ClientID:     c.ClientID,
			ClientSecret: c.ClientSecret,
			RedirectURL:  c.CallbackURL,
			Scopes:       []string{"openid", "email", "profile"},
			Endpoint: oauth2.Endpoint{
				AuthURL:   c.AuthURL,
				TokenURL:  c.TokenURL,
				AuthStyle: oauth2.AuthStyleInParams,
			},
		},
	}
	if s.client == nil {
		s.client = &http.Client{Timeout: 10 * time.Second}
	}
	if s.now == nil {
		s.now = time.Now
	}
	if s.logger == nil {
		s.logger = slog.Default()
	}
	return s, nil
}

// Register mounts the four auth routes (api-conventions.md §1).
func (s *Service) Register(rt *httpserver.Router) {
	rt.HandleFunc("GET /api/auth/google", s.start)
	rt.HandleFunc("GET /api/auth/google/callback", s.callback)
	rt.Handle("GET /api/auth/me", s.Authenticate(RequireUser(http.HandlerFunc(me))))
	rt.HandleFunc("POST /api/auth/logout", s.logout)
}

func redirect(w http.ResponseWriter, location string) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Location", location)
	w.WriteHeader(http.StatusFound)
}

// start begins a sign-in: a fresh state, PKCE verifier and nonce, kept in
// the signed state cookie, then off to Google.
func (s *Service) start(w http.ResponseWriter, r *http.Request) {
	in := signIn{
		State:    randomToken(),
		Verifier: oauth2.GenerateVerifier(),
		Nonce:    randomToken(),
		ReturnTo: safeReturnPath(r.URL.Query().Get("return_to")),
		Expires:  s.now().Add(stateTTL).Unix(),
	}
	s.setStateCookie(w, in)
	redirect(w, s.oauth.AuthCodeURL(in.State,
		oauth2.S256ChallengeOption(in.Verifier),
		oauth2.SetAuthURLParam("nonce", in.Nonce)))
}

// callback finishes a sign-in (US-1.1, edge cases 1.1 and 1.2). Every
// failure is a redirect to /login with a code; raw OAuth errors are logged,
// never shown.
func (s *Service) callback(w http.ResponseWriter, r *http.Request) {
	clearCookie(w, StateCookieName) // single use, whatever happens next
	q := r.URL.Query()

	in, ok := s.readStateCookie(r)
	if !ok || !equalStrings(q.Get("state"), in.State) {
		s.logger.Info("sign-in refused", "reason", "state_mismatch")
		redirect(w, loginTryAgain)
		return
	}
	if q.Get("error") != "" || q.Get("code") == "" {
		s.logger.Info("sign-in refused", "reason", "google_error")
		redirect(w, loginFailed)
		return
	}

	ctx := context.WithValue(r.Context(), oauth2.HTTPClient, s.client)
	token, err := s.oauth.Exchange(ctx, q.Get("code"), oauth2.VerifierOption(in.Verifier))
	if err != nil {
		s.logger.Warn("sign-in refused", "reason", "code_exchange_failed")
		redirect(w, loginFailed)
		return
	}
	rawIDToken, _ := token.Extra("id_token").(string)
	claims, err := checkIDToken(rawIDToken, s.cfg.ClientID, in.Nonce, s.now())
	if err != nil {
		s.logger.Warn("sign-in refused", "reason", "id_token_invalid")
		redirect(w, loginFailed)
		return
	}

	var oldCookie string
	if c, err := r.Cookie(SessionCookieName); err == nil {
		oldCookie = c.Value
	}
	cookie, err := s.completeSignIn(r.Context(), claims, oldCookie)
	switch {
	case errors.Is(err, errBanned):
		clearCookie(w, SessionCookieName)
		s.logger.Info("sign-in refused", "reason", "account_suspended")
		redirect(w, loginSuspended)
		return
	case errors.Is(err, errEmailTaken):
		redirect(w, loginFailed)
		return
	case err != nil:
		s.logger.Error("sign-in failed", "error", err)
		redirect(w, loginFailed)
		return
	}

	http.SetCookie(w, &http.Cookie{
		Name:     SessionCookieName,
		Value:    cookie,
		Path:     "/",
		MaxAge:   int(sessionMaxAge / time.Second), // the server enforces the real expiry
		HttpOnly: true,
		Secure:   true,
		SameSite: http.SameSiteLaxMode,
	})
	redirect(w, safeReturnPath(in.ReturnTo))
}

type ctxKey struct{}

// Authenticate puts the session's user in the request context when the
// session cookie is valid. Without one the request goes on with no user;
// RequireUser answers 401 where a user is needed.
func (s *Service) Authenticate(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c, err := r.Cookie(SessionCookieName)
		if err != nil || c.Value == "" {
			next.ServeHTTP(w, r)
			return
		}
		conn, err := database.Acquire(r.Context(), s.pool)
		if errors.Is(err, database.ErrBusy) {
			httpserver.WriteError(w, r, http.StatusServiceUnavailable, httpserver.CodeServiceUnavailable, nil)
			return
		}
		if err != nil {
			s.logger.Error("session check failed", "error", err)
			httpserver.WriteError(w, r, http.StatusInternalServerError, httpserver.CodeInternal, nil)
			return
		}
		user, ok, err := s.lookupSession(r.Context(), conn, c.Value)
		conn.Release()
		if err != nil {
			s.logger.Error("session check failed", "error", err)
			httpserver.WriteError(w, r, http.StatusInternalServerError, httpserver.CodeInternal, nil)
			return
		}
		if ok {
			r = r.WithContext(context.WithValue(r.Context(), ctxKey{}, user))
		}
		next.ServeHTTP(w, r)
	})
}

// RequireUser answers 401 UNAUTHENTICATED unless Authenticate found a user.
func RequireUser(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, ok := UserFrom(r.Context()); !ok {
			httpserver.WriteError(w, r, http.StatusUnauthorized, CodeUnauthenticated, nil)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// UserFrom returns the signed-in user, if any.
func UserFrom(ctx context.Context) (User, bool) {
	u, ok := ctx.Value(ctxKey{}).(User)
	return u, ok
}

func me(w http.ResponseWriter, r *http.Request) {
	u, _ := UserFrom(r.Context())
	httpserver.WriteJSON(w, http.StatusOK, map[string]User{"user": u})
}

// logout deletes the session and clears the cookie (US-1.2). It answers 204
// even without a valid session, so signing out twice is harmless.
func (s *Service) logout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie(SessionCookieName); err == nil && c.Value != "" {
		conn, err := database.Acquire(r.Context(), s.pool)
		if errors.Is(err, database.ErrBusy) {
			httpserver.WriteError(w, r, http.StatusServiceUnavailable, httpserver.CodeServiceUnavailable, nil)
			return
		}
		if err != nil {
			s.logger.Error("logout failed", "error", err)
			httpserver.WriteError(w, r, http.StatusInternalServerError, httpserver.CodeInternal, nil)
			return
		}
		_, execErr := conn.Exec(r.Context(), `DELETE FROM sessions WHERE id = $1`, sessionHash(c.Value))
		conn.Release()
		if execErr != nil {
			s.logger.Error("logout failed", "error", execErr)
			httpserver.WriteError(w, r, http.StatusInternalServerError, httpserver.CodeInternal, nil)
			return
		}
	}
	clearCookie(w, SessionCookieName)
	w.WriteHeader(http.StatusNoContent)
}

// equalStrings compares two non-empty secrets in constant time.
func equalStrings(a, b string) bool {
	return a != "" && subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1
}
