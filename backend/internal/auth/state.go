package auth

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"strings"
	"time"
)

// StateCookieName holds one sign-in's state, PKCE verifier, nonce and return
// path between /api/auth/google and the callback. __Host- makes the browser
// refuse a copy set by a subdomain or over plain HTTP.
const StateCookieName = "__Host-oauth"

// stateTTL: a sign-in must finish within 5 minutes (api-conventions.md §4).
const stateTTL = 5 * time.Minute

// signIn is what the state cookie carries. It is signed, not encrypted: the
// browser that started the sign-in may read it, nobody else gets it.
type signIn struct {
	State    string `json:"s"`
	Verifier string `json:"v"` // PKCE code verifier
	Nonce    string `json:"n"`
	ReturnTo string `json:"r"`
	Expires  int64  `json:"e"` // unix seconds
}

// randomToken returns 32 random bytes, base64url-encoded.
func randomToken() string {
	b := make([]byte, 32)
	_, _ = rand.Read(b) // crypto/rand.Read never fails (Go 1.24+)
	return base64.RawURLEncoding.EncodeToString(b)
}

func (s *Service) stateMAC(payload string) []byte {
	m := hmac.New(sha256.New, s.cfg.StateSecret)
	m.Write([]byte("oauth-state:" + payload))
	return m.Sum(nil)
}

func (s *Service) setStateCookie(w http.ResponseWriter, in signIn) {
	raw, _ := json.Marshal(in) // a struct of strings and an int always marshals
	payload := base64.RawURLEncoding.EncodeToString(raw)
	value := payload + "." + base64.RawURLEncoding.EncodeToString(s.stateMAC(payload))
	http.SetCookie(w, &http.Cookie{
		Name:     StateCookieName,
		Value:    value,
		Path:     "/",
		MaxAge:   int(stateTTL / time.Second),
		HttpOnly: true,
		Secure:   true,
		SameSite: http.SameSiteLaxMode,
	})
}

// readStateCookie returns the sign-in in the request's state cookie if the
// signature is right and it hasn't expired.
func (s *Service) readStateCookie(r *http.Request) (signIn, bool) {
	c, err := r.Cookie(StateCookieName)
	if err != nil {
		return signIn{}, false
	}
	payload, sig, ok := strings.Cut(c.Value, ".")
	if !ok {
		return signIn{}, false
	}
	gotMAC, err := base64.RawURLEncoding.DecodeString(sig)
	if err != nil || !hmac.Equal(gotMAC, s.stateMAC(payload)) {
		return signIn{}, false
	}
	raw, err := base64.RawURLEncoding.DecodeString(payload)
	if err != nil {
		return signIn{}, false
	}
	var in signIn
	if err := json.Unmarshal(raw, &in); err != nil || in.State == "" || in.Verifier == "" || in.Nonce == "" {
		return signIn{}, false
	}
	if !s.now().Before(time.Unix(in.Expires, 0)) {
		return signIn{}, false
	}
	return in, true
}

func clearCookie(w http.ResponseWriter, name string) {
	http.SetCookie(w, &http.Cookie{
		Name:     name,
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   true,
		SameSite: http.SameSiteLaxMode,
	})
}

// safeReturnPath keeps only a same-origin relative path: one leading slash,
// never "//" or "/\" (which browsers treat as another host), and no control
// characters. Anything else becomes "/" (api-conventions.md §4).
func safeReturnPath(p string) string {
	if !strings.HasPrefix(p, "/") || strings.HasPrefix(p, "//") || strings.HasPrefix(p, "/\\") {
		return "/"
	}
	for _, r := range p {
		if r < 0x20 || r == 0x7f || r == '\\' {
			return "/"
		}
	}
	return p
}
