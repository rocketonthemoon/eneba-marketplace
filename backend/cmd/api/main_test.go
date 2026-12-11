package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"path/filepath"
	"strings"
	"testing"
	"time"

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
	go func() { done <- run(ctx, nil, getenvOf(serveEnv(dsn, port)), &out) }()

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
