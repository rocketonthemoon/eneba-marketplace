// Package diag holds two temporary endpoints for the walking-skeleton deploy
// (specification/implementation.md, roadmap PR 3). They answer questions only
// the live Render stack can: does a cookie survive the static site's /api/*
// rewrite, and how many proxies append to X-Forwarded-For. Each echoes only the
// caller's own request. The package is removed once the live Render checks
// are done, with roadmap PR 19 ("Live services come last").
package diag

import (
	"net/http"
	"strings"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
)

// CookieName uses the __Host- prefix, like the real session cookie, so the
// check proves the same browser rules (api-conventions.md §3).
const CookieName = "__Host-diag"

// Register adds GET /api/diag/cookie and GET /api/diag/forwarded.
func Register(rt *httpserver.Router) {
	rt.HandleFunc("GET /api/diag/cookie", Cookie)
	rt.HandleFunc("GET /api/diag/forwarded", Forwarded)
}

// Cookie sets the test cookie and reports whether the browser sent it back.
// Through the static site, the second call must return true.
func Cookie(w http.ResponseWriter, r *http.Request) {
	_, err := r.Cookie(CookieName)
	http.SetCookie(w, &http.Cookie{
		Name:     CookieName,
		Value:    "1",
		Path:     "/",
		MaxAge:   600,
		HttpOnly: true,
		Secure:   true,
		SameSite: http.SameSiteLaxMode,
	})
	httpserver.WriteJSON(w, http.StatusOK, map[string]bool{"cookieReceived": err == nil})
}

// Forwarded returns the X-Forwarded-For entries and the TCP peer address, so
// TRUSTED_PROXY_HOPS can be counted (api-conventions.md §5).
func Forwarded(w http.ResponseWriter, r *http.Request) {
	entries := []string{}
	for _, v := range r.Header["X-Forwarded-For"] {
		for _, e := range strings.Split(v, ",") {
			if e = strings.TrimSpace(e); e != "" {
				entries = append(entries, e)
			}
		}
	}
	httpserver.WriteJSON(w, http.StatusOK, map[string]any{
		"xForwardedFor": entries,
		"remoteAddr":    r.RemoteAddr,
	})
}
