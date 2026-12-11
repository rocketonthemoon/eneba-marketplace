package health_test

import (
	"context"
	"encoding/json"
	"errors"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database/dbtest"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/health"
)

func TestMain(m *testing.M) { dbtest.Main(m) }

func body(t *testing.T, w *httptest.ResponseRecorder) map[string]string {
	t.Helper()
	var b map[string]string
	if err := json.Unmarshal(w.Body.Bytes(), &b); err != nil {
		t.Fatalf("body %q: %v", w.Body.String(), err)
	}
	return b
}

func TestLive(t *testing.T) {
	t.Parallel()
	w := httptest.NewRecorder()
	health.Live(w, httptest.NewRequest("GET", "/healthz", nil))
	if w.Code != 200 || body(t, w)["status"] != "ok" {
		t.Fatalf("GET /healthz = %d %s, want 200 {status: ok}", w.Code, w.Body.String())
	}
}

func TestReady_WithDatabase(t *testing.T) {
	t.Parallel()
	pool, err := database.Open(context.Background(), dbtest.NewDatabase(t))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)

	w := httptest.NewRecorder()
	health.Ready(pool).ServeHTTP(w, httptest.NewRequest("GET", "/readyz", nil))
	if w.Code != 200 || body(t, w)["status"] != "ready" {
		t.Fatalf("GET /readyz = %d %s, want 200 {status: ready}", w.Code, w.Body.String())
	}
}

func TestReady_WithoutDatabase(t *testing.T) {
	t.Parallel()
	// Nothing listens on port 1, so every connection attempt fails.
	pool, err := database.Open(context.Background(), "postgres://u:p@127.0.0.1:1/x?sslmode=disable")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)

	w := httptest.NewRecorder()
	health.Ready(pool).ServeHTTP(w, httptest.NewRequest("GET", "/readyz", nil))
	if w.Code != 503 || body(t, w)["status"] != "not_ready" {
		t.Fatalf("GET /readyz = %d %s, want 503 {status: not_ready}", w.Code, w.Body.String())
	}
}

type slowPinger struct{}

func (slowPinger) Ping(ctx context.Context) error {
	<-ctx.Done()
	return ctx.Err()
}

func TestReady_GivesUpAfterTwoSeconds(t *testing.T) {
	t.Parallel()
	start := time.Now()
	w := httptest.NewRecorder()
	health.Ready(slowPinger{}).ServeHTTP(w, httptest.NewRequest("GET", "/readyz", nil))
	if w.Code != 503 {
		t.Fatalf("status = %d, want 503", w.Code)
	}
	if elapsed := time.Since(start); elapsed < 1500*time.Millisecond || elapsed > 4*time.Second {
		t.Errorf("waited %s, want about 2 s", elapsed)
	}
}

type failingPinger struct{}

func (failingPinger) Ping(context.Context) error { return errors.New("pool exhausted") }

// The body reports only ready / not ready, never pool statistics or errors.
func TestReady_BodyHasNoDetails(t *testing.T) {
	t.Parallel()
	w := httptest.NewRecorder()
	health.Ready(failingPinger{}).ServeHTTP(w, httptest.NewRequest("GET", "/readyz", nil))
	if b := body(t, w); len(b) != 1 || b["status"] != "not_ready" {
		t.Errorf("body = %v, want only {status: not_ready}", b)
	}
}
