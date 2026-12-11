package health

import (
	"context"
	"encoding/json"
	"net/http"
	"time"
)

// pingTimeout: /readyz says "not ready" if the database doesn't answer in time.
const pingTimeout = 2 * time.Second

// Pinger is satisfied by *pgxpool.Pool.
type Pinger interface {
	Ping(ctx context.Context) error
}

// Live answers GET /healthz: the process is up. It never touches the
// database, so a brief database blip doesn't make Render restart the instance.
func Live(w http.ResponseWriter, _ *http.Request) {
	write(w, http.StatusOK, "ok")
}

// Ready answers GET /readyz: 200 if a database ping answers within 2 s,
// otherwise 503. The body says only ready or not ready (edge case 8.2).
func Ready(db Pinger) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), pingTimeout)
		defer cancel()
		if err := db.Ping(ctx); err != nil {
			write(w, http.StatusServiceUnavailable, "not_ready")
			return
		}
		write(w, http.StatusOK, "ready")
	})
}

func write(w http.ResponseWriter, status int, s string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]string{"status": s})
}
