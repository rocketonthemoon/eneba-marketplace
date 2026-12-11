// Package dbtest gives integration tests a real, migrated Postgres database.
//
// It uses Testcontainers: the first call to NewDatabase starts one postgres:19
// container for the whole test binary (one Go package) and applies every
// db/migrations/*.sql file with the migrate package, as `api migrate` does.
// Each test then gets its own fresh database, copied from that migrated
// template, so tests never see each other's rows and can run in parallel.
//
// The only requirement is a running Docker daemon. Use it like this:
//
//	func TestMain(m *testing.M) { dbtest.Main(m) }
//
//	func TestCheckout(t *testing.T) {
//		dsn := dbtest.NewDatabase(t)
//		// open a pool with dsn and run the test
//	}
package dbtest

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/testcontainers/testcontainers-go"
	"github.com/testcontainers/testcontainers-go/modules/postgres"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database/migrate"
)

const (
	// Image matches the production Postgres major version (specification/ci.md).
	Image = "postgres:19"

	templateDB = "eneba" // migrated once; every test database is copied from it
	user       = "eneba"
	password   = "eneba" // throwaway test container, not a real secret
)

var (
	startOnce sync.Once
	container *postgres.PostgresContainer
	adminDSN  string // connects to the "postgres" maintenance database
	startErr  error
	counter   atomic.Int64
)

// Main runs the package's tests and then removes the container, if one was
// started. Call it from TestMain.
func Main(m *testing.M) {
	code := m.Run()
	if container != nil {
		if err := testcontainers.TerminateContainer(container); err != nil {
			fmt.Fprintf(os.Stderr, "dbtest: terminate container: %v\n", err)
		}
	}
	os.Exit(code)
}

// NewDatabase returns the connection string of a new, empty database that
// already has every migration applied. The database is dropped when the test ends.
func NewDatabase(t testing.TB) string {
	t.Helper()
	return newDatabase(t, templateDB)
}

// NewEmptyDatabase returns the connection string of a new database with no
// migrations applied (copied from template0). Tests of the migration runner
// itself use it. The database is dropped when the test ends.
func NewEmptyDatabase(t testing.TB) string {
	t.Helper()
	return newDatabase(t, "template0")
}

func newDatabase(t testing.TB, template string) string {
	t.Helper()

	startOnce.Do(func() { startErr = start() })
	if startErr != nil {
		t.Fatalf("dbtest: start Postgres container (is Docker running?): %v", startErr)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	name := fmt.Sprintf("test_%d_%d", os.Getpid(), counter.Add(1))
	if err := adminExec(ctx, fmt.Sprintf("CREATE DATABASE %s TEMPLATE %s", name, template)); err != nil {
		t.Fatalf("dbtest: create database %s: %v", name, err)
	}
	t.Cleanup(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		if err := adminExec(ctx, fmt.Sprintf("DROP DATABASE IF EXISTS %s WITH (FORCE)", name)); err != nil {
			t.Errorf("dbtest: drop database %s: %v", name, err)
		}
	})

	dsn, err := container.ConnectionString(ctx, "sslmode=disable")
	if err != nil {
		t.Fatalf("dbtest: connection string: %v", err)
	}
	return replaceDatabase(t, dsn, name)
}

func start() error {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute)
	defer cancel()

	c, err := postgres.Run(ctx, Image,
		postgres.WithDatabase(templateDB),
		postgres.WithUsername(user),
		postgres.WithPassword(password),
		postgres.BasicWaitStrategies(),
	)
	if c != nil {
		container = c // set even on error so Main can clean it up
	}
	if err != nil {
		return err
	}

	dsn, err := c.ConnectionString(ctx, "sslmode=disable")
	if err != nil {
		return err
	}
	// Build the template with the same runner production uses (`api migrate`).
	dir, err := migrationsDir()
	if err != nil {
		return err
	}
	if _, err := migrate.Run(ctx, dsn, os.DirFS(dir)); err != nil {
		return fmt.Errorf("migrate template database: %w", err)
	}
	adminDSN, err = withDatabase(dsn, "postgres")
	return err
}

// migrationsDir returns <repo>/db/migrations. The path is found from this
// source file, so it works whatever directory `go test` runs in.
func migrationsDir() (string, error) {
	_, here, _, ok := runtime.Caller(0)
	if !ok {
		return "", fmt.Errorf("cannot locate dbtest source file")
	}
	// here = <repo>/backend/internal/platform/database/dbtest/dbtest.go
	repoRoot := filepath.Join(filepath.Dir(here), "..", "..", "..", "..", "..")
	return filepath.Join(repoRoot, "db", "migrations"), nil
}

func adminExec(ctx context.Context, sql string) error {
	conn, err := pgx.Connect(ctx, adminDSN)
	if err != nil {
		return err
	}
	defer func() { _ = conn.Close(ctx) }()
	_, err = conn.Exec(ctx, sql)
	return err
}

func replaceDatabase(t testing.TB, dsn, name string) string {
	t.Helper()
	out, err := withDatabase(dsn, name)
	if err != nil {
		t.Fatalf("dbtest: %v", err)
	}
	return out
}

// withDatabase returns dsn pointing at a different database.
func withDatabase(dsn, name string) (string, error) {
	cfg, err := pgx.ParseConfig(dsn)
	if err != nil {
		return "", fmt.Errorf("parse dsn: %w", err)
	}
	return fmt.Sprintf("postgres://%s:%s@%s:%d/%s?sslmode=disable",
		cfg.User, cfg.Password, cfg.Host, cfg.Port, name), nil
}
