package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database/dbtest"
)

func TestMain(m *testing.M) { dbtest.Main(m) }

func env(m map[string]string) func(string) string {
	return func(k string) string { return m[k] }
}

func TestRun_Errors(t *testing.T) {
	t.Parallel()
	dbURL := map[string]string{"DATABASE_URL": "postgres://unused"}
	tests := []struct {
		name    string
		args    []string
		env     map[string]string
		wantErr string
	}{
		{name: "unknown subcommand", args: []string{"serve"}, wantErr: "unknown command"},
		{name: "migrate without DATABASE_URL", args: []string{"migrate"}, wantErr: "DATABASE_URL"},
		{name: "migrate with a stray argument", args: []string{"migrate", "extra"}, env: dbURL, wantErr: "unexpected argument"},
		{name: "migrate with a missing folder", args: []string{"migrate", "-dir", "/no/such/dir"}, env: dbURL, wantErr: "no/such/dir"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			err := run(context.Background(), tt.args, env(tt.env), &bytes.Buffer{})
			if err == nil || !strings.Contains(err.Error(), tt.wantErr) {
				t.Fatalf("run() error = %v, want it to mention %q", err, tt.wantErr)
			}
		})
	}
}

func TestRun_MigrateAppliesRepoMigrations(t *testing.T) {
	t.Parallel()
	dsn := dbtest.NewEmptyDatabase(t)
	args := []string{"migrate", "-dir", filepath.Join("..", "..", "..", "db", "migrations")}
	getenv := env(map[string]string{"DATABASE_URL": dsn})
	var out bytes.Buffer

	if err := run(context.Background(), args, getenv, &out); err != nil {
		t.Fatalf("first run: %v", err)
	}
	if !strings.Contains(out.String(), "001") {
		t.Errorf("first run output %q does not list 001", out.String())
	}

	out.Reset()
	if err := run(context.Background(), args, getenv, &out); err != nil {
		t.Fatalf("second run: %v", err)
	}
	if !strings.Contains(out.String(), "none") {
		t.Errorf("second run output %q, want it to say nothing was applied", out.String())
	}
}

func serveEnv(dsn, port string) map[string]string {
	return map[string]string{
		"APP_ENV":            "test",
		"DATABASE_URL":       dsn,
		"FRONTEND_ORIGIN":    "http://localhost:5173",
		"PAYMENT_PROVIDER":   "mock",
		"TRUSTED_PROXY_HOPS": "0",
		"PORT":               port,
		// Any string works with the mock.
		"PAYMENT_WEBHOOK_SECRET": "test-webhook-secret",
		// Test-only secrets: 32 bytes of 0x01 and 0x02.
		"KEY_ENCRYPTION_SECRET":  "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE=",
		"KEY_ENCRYPTION_VERSION": "1",
		"KEY_HASH_SECRET":        "AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI=",
		"GOOGLE_CLIENT_ID":       "test-client-id",
		"GOOGLE_CLIENT_SECRET":   "test-client-secret",
		"OAUTH_STATE_SECRET":     "AwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwM=",
		"OAUTH_CALLBACK_URL":     "http://localhost:5173/api/auth/google/callback",
		"R2_PUBLIC_BASE_URL":     "http://localhost:9000/covers",
	}
}

func TestRun_ServeRefusesToStartWithMissingConfig(t *testing.T) {
	t.Parallel()
	env := serveEnv("postgres://u:p@localhost/x", "8080")
	delete(env, "FRONTEND_ORIGIN")
	delete(env, "APP_ENV")
	err := run(context.Background(), nil, getenvOf(env), &bytes.Buffer{})
	if err == nil || !strings.Contains(err.Error(), "FRONTEND_ORIGIN") || !strings.Contains(err.Error(), "APP_ENV") {
		t.Fatalf("run() error = %v, want it to name FRONTEND_ORIGIN and APP_ENV", err)
	}
}

// repoMigrations is db/migrations seen from this package's folder.
var repoMigrations = filepath.Join("..", "..", "..", "db", "migrations")

func TestRun_ServeMigratesBeforeServing(t *testing.T) {
	t.Parallel()
	dsn := dbtest.NewEmptyDatabase(t)
	port := freePort(t)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	var out syncBuffer
	done := make(chan error, 1)
	go func() { done <- run(ctx, []string{"-dir", repoMigrations}, getenvOf(serveEnv(dsn, port)), &out) }()
	waitFor(t, "http://127.0.0.1:"+port+"/healthz")

	conn, err := pgx.Connect(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = conn.Close(context.Background()) }()
	var n int
	if err := conn.QueryRow(ctx, "SELECT count(*) FROM schema_migrations WHERE version = '001'").Scan(&n); err != nil || n != 1 {
		t.Fatalf("001 recorded %d times (err %v), want 1 before the server answers", n, err)
	}

	cancel()
	if err := <-done; err != nil {
		t.Fatalf("run() after shutdown = %v", err)
	}
	if !strings.Contains(out.String(), "migrations applied") {
		t.Errorf("no migrations log line in %q", out.String())
	}
}

func TestRun_ServeExitsWhenMigrationFails(t *testing.T) {
	t.Parallel()
	dsn := dbtest.NewEmptyDatabase(t)
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "001_broken.sql"), []byte("CREATE TABLE ("), 0o600); err != nil {
		t.Fatal(err)
	}
	port := freePort(t)
	var out syncBuffer

	err := run(context.Background(), []string{"-dir", dir}, getenvOf(serveEnv(dsn, port)), &out)
	if err == nil || !strings.Contains(err.Error(), "migrate") {
		t.Fatalf("run() = %v, want a migrate error", err)
	}
	if !strings.Contains(out.String(), `"alert":true`) {
		t.Errorf("log %q has no \"alert\":true line", out.String())
	}
	if _, err := http.Get("http://127.0.0.1:" + port + "/healthz"); err == nil {
		t.Error("server answered although migrations failed")
	}
}

func TestRun_ServeRejectsBadFlags(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name    string
		args    []string
		wantErr string
	}{
		{name: "missing folder", args: []string{"-dir", "/no/such/dir"}, wantErr: "no/such/dir"},
		{name: "unknown flag", args: []string{"-nope"}, wantErr: "usage"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			err := run(context.Background(), tt.args, getenvOf(serveEnv("postgres://u:p@localhost/x", "8080")), &bytes.Buffer{})
			if err == nil || !strings.Contains(err.Error(), tt.wantErr) {
				t.Fatalf("run() error = %v, want it to mention %q", err, tt.wantErr)
			}
		})
	}
}

// syncBuffer is a bytes.Buffer safe to read while the server writes logs.
type syncBuffer struct {
	mu sync.Mutex
	b  bytes.Buffer
}

func (s *syncBuffer) Write(p []byte) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.b.Write(p)
}

func (s *syncBuffer) String() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.b.String()
}

func getenvOf(m map[string]string) func(string) string { return env(m) }

func freePort(t *testing.T) string {
	t.Helper()
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	port := l.Addr().(*net.TCPAddr).Port
	_ = l.Close()
	return fmt.Sprint(port)
}

func TestRun_ServesHealthAndShutsDown(t *testing.T) {
	t.Parallel()
	dsn := dbtest.NewDatabase(t)
	port := freePort(t)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	var out bytes.Buffer
	done := make(chan error, 1)
	env := serveEnv(dsn, port)
	env["RATE_LIMIT_PER_MINUTE"] = "11" // used up by /me, /wishlist, /account, two order calls, the mock page, checkout, two catalog and two diag calls (autocomplete has its own bucket)
	go func() { done <- run(ctx, []string{"-dir", repoMigrations}, getenvOf(env), &out) }()

	base := "http://127.0.0.1:" + port
	waitFor(t, base+"/healthz")
	for path, want := range map[string]string{"/healthz": "ok", "/readyz": "ready"} {
		resp, err := http.Get(base + path)
		if err != nil {
			t.Fatalf("GET %s: %v", path, err)
		}
		var b map[string]string
		_ = json.NewDecoder(resp.Body).Decode(&b)
		_ = resp.Body.Close()
		if resp.StatusCode != 200 || b["status"] != want {
			t.Errorf("GET %s = %d %v, want 200 status=%s", path, resp.StatusCode, b, want)
		}
		if resp.Header.Get("X-Request-ID") == "" {
			t.Errorf("GET %s has no X-Request-ID", path)
		}
	}

	// The auth routes are mounted (roadmap PR 6): signed out, /me is 401.
	me, err := http.Get(base + "/api/auth/me")
	if err != nil {
		t.Fatal(err)
	}
	_ = me.Body.Close()
	if me.StatusCode != http.StatusUnauthorized {
		t.Errorf("GET /api/auth/me = %d, want 401", me.StatusCode)
	}

	// The wishlist routes are mounted behind auth (roadmap PR 8).
	wl, err := http.Get(base + "/api/wishlist")
	if err != nil {
		t.Fatal(err)
	}
	_ = wl.Body.Close()
	if wl.StatusCode != http.StatusUnauthorized {
		t.Errorf("GET /api/wishlist = %d, want 401", wl.StatusCode)
	}

	// The account routes are mounted behind auth (roadmap PR 17).
	acc, err := http.Get(base + "/api/account")
	if err != nil {
		t.Fatal(err)
	}
	_ = acc.Body.Close()
	if acc.StatusCode != http.StatusUnauthorized {
		t.Errorf("GET /api/account = %d, want 401", acc.StatusCode)
	}

	// Order history and one order are mounted behind auth (roadmap PR 16).
	for _, path := range []string{"/api/orders", "/api/orders/00000000-0000-0000-0000-000000000001"} {
		resp, err := http.Get(base + path)
		if err != nil {
			t.Fatal(err)
		}
		_ = resp.Body.Close()
		if resp.StatusCode != http.StatusUnauthorized {
			t.Errorf("GET %s = %d, want 401", path, resp.StatusCode)
		}
	}

	// The dev mock payment page is mounted with the mock provider (roadmap PR 15).
	mp, err := http.Get(base + "/api/dev/mock-checkout/cs_mock_1")
	if err != nil {
		t.Fatal(err)
	}
	_ = mp.Body.Close()
	if mp.StatusCode != http.StatusUnauthorized {
		t.Errorf("GET /api/dev/mock-checkout/cs_mock_1 = %d, want 401", mp.StatusCode)
	}

	// Checkout is mounted behind auth (roadmap PR 12).
	req, err := http.NewRequest(http.MethodPost, base+"/api/orders/checkout", strings.NewReader("{}"))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Origin", env["FRONTEND_ORIGIN"])
	co, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	_ = co.Body.Close()
	if co.StatusCode != http.StatusUnauthorized {
		t.Errorf("POST /api/orders/checkout = %d, want 401", co.StatusCode)
	}

	// The payment webhook is mounted without auth or Origin; an unsigned call is 403 (roadmap PR 13).
	wh, err := http.Post(base+"/api/webhooks/payment", "application/json", strings.NewReader(`{"id":"evt_1"}`))
	if err != nil {
		t.Fatal(err)
	}
	_ = wh.Body.Close()
	if wh.StatusCode != http.StatusForbidden {
		t.Errorf("POST /api/webhooks/payment = %d, want 403", wh.StatusCode)
	}

	// The catalog routes are mounted (roadmap PR 7).
	for path, want := range map[string]int{
		"/api/products":                   http.StatusOK,
		"/api/products/autocomplete?q=ab": http.StatusOK,
		"/api/products/no-such-product":   http.StatusNotFound,
	} {
		resp, err := http.Get(base + path)
		if err != nil {
			t.Fatalf("GET %s: %v", path, err)
		}
		_ = resp.Body.Close()
		if resp.StatusCode != want {
			t.Errorf("GET %s = %d, want %d", path, resp.StatusCode, want)
		}
	}

	// The temporary live-stack checks are mounted (roadmap PR 3).
	for _, path := range []string{"/api/diag/cookie", "/api/diag/forwarded"} {
		resp, err := http.Get(base + path)
		if err != nil {
			t.Fatalf("GET %s: %v", path, err)
		}
		_ = resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			t.Errorf("GET %s = %d, want 200", path, resp.StatusCode)
		}
	}
	// RATE_LIMIT_PER_MINUTE reaches the server: the twelfth /api call is refused.
	resp, err := http.Get(base + "/api/diag/forwarded")
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusTooManyRequests {
		t.Errorf("twelfth /api call = %d, want 429", resp.StatusCode)
	}

	cancel() // what SIGTERM does
	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("run() after shutdown = %v, want nil", err)
		}
	case <-time.After(30 * time.Second):
		t.Fatal("server did not shut down")
	}
	if !strings.Contains(out.String(), `"route":"GET /healthz"`) {
		t.Errorf("no access log line for /healthz in %q", out.String())
	}
}

func waitFor(t *testing.T, url string) {
	t.Helper()
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		resp, err := http.Get(url)
		if err == nil {
			_ = resp.Body.Close()
			return
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatalf("%s never answered", url)
}

// The expiry sweeper starts with the server and runs at once (roadmap PR 14):
// an ended sign-in session left from before the restart is cleaned up
// without waiting for the first 60 s tick.
func TestRun_StartsTheSweeper(t *testing.T) {
	t.Parallel()
	dsn := dbtest.NewDatabase(t)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	db, err := pgx.Connect(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = db.Close(context.Background()) }()
	if _, err := db.Exec(ctx, `
		WITH u AS (INSERT INTO users (id, email) VALUES (gen_random_uuid(), 'sweep@example.com') RETURNING id)
		INSERT INTO sessions (id, user_id, session_version, expires_at)
		SELECT 'ended-session', id, 1, now() - interval '1 minute' FROM u`); err != nil {
		t.Fatal(err)
	}

	port := freePort(t)
	var out syncBuffer
	done := make(chan error, 1)
	go func() { done <- run(ctx, []string{"-dir", repoMigrations}, getenvOf(serveEnv(dsn, port)), &out) }()
	waitFor(t, "http://127.0.0.1:"+port+"/healthz")

	deadline := time.Now().Add(5 * time.Second)
	for {
		var n int
		if err := db.QueryRow(ctx, `SELECT count(*) FROM sessions`).Scan(&n); err != nil {
			t.Fatal(err)
		}
		if n == 0 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("the sweeper's startup run did not clean up within 5 s")
		}
		time.Sleep(50 * time.Millisecond)
	}
	cancel()
	if err := <-done; err != nil {
		t.Fatalf("run = %v", err)
	}
}
