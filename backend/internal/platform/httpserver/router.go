package httpserver

import (
	"net/http"
)

// Router is an http.ServeMux whose 404 and 405 answers use the JSON error
// shape instead of plain text.
type Router struct {
	mux *http.ServeMux
}

// NewRouter returns an empty router.
func NewRouter() *Router { return &Router{mux: http.NewServeMux()} }

// Handle registers h for a ServeMux pattern such as "GET /healthz".
func (rt *Router) Handle(pattern string, h http.Handler) { rt.mux.Handle(pattern, h) }

// HandleFunc registers f for a ServeMux pattern.
func (rt *Router) HandleFunc(pattern string, f http.HandlerFunc) { rt.mux.HandleFunc(pattern, f) }

func (rt *Router) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h, pattern := rt.mux.Handler(r)
	if info := logInfoFrom(r.Context()); info != nil {
		info.route = pattern
	}
	if pattern != "" {
		rt.mux.ServeHTTP(w, r)
		return
	}
	// No route matched: let the mux decide between 404 and 405 (it also sets
	// Allow), then replace its plain-text body with the JSON shape.
	probe := &statusProbe{header: http.Header{}}
	h.ServeHTTP(probe, r)
	switch probe.status {
	case http.StatusMethodNotAllowed:
		if allow := probe.header.Get("Allow"); allow != "" {
			w.Header().Set("Allow", allow)
		}
		WriteError(w, r, http.StatusMethodNotAllowed, CodeMethodNotAllowed, nil)
	case http.StatusNotFound:
		WriteError(w, r, http.StatusNotFound, CodeNotFound, nil)
	default: // e.g. a redirect to the canonical path
		for k, v := range probe.header {
			w.Header()[k] = v
		}
		w.WriteHeader(probe.status)
	}
}

// statusProbe records what the mux's fallback handler would answer.
type statusProbe struct {
	header http.Header
	status int
}

func (p *statusProbe) Header() http.Header { return p.header }
func (p *statusProbe) Write(b []byte) (int, error) {
	if p.status == 0 {
		p.status = http.StatusOK
	}
	return len(b), nil
}
func (p *statusProbe) WriteHeader(status int) {
	if p.status == 0 {
		p.status = status
	}
}
