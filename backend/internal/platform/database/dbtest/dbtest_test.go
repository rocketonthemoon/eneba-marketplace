package dbtest_test

import (
	"context"
	"testing"

	"github.com/jackc/pgx/v5"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database/dbtest"
)

func TestMain(m *testing.M) { dbtest.Main(m) }

// TestMigrationsApply proves the container starts and every migration in
// db/migrations runs cleanly (a broken migration fails NewDatabase).
func TestMigrationsApply(t *testing.T) {
	t.Parallel()
	conn := connect(t, dbtest.NewDatabase(t))

	var one int
	if err := conn.QueryRow(context.Background(), "SELECT 1").Scan(&one); err != nil || one != 1 {
		t.Fatalf("SELECT 1 = %d, %v", one, err)
	}
}

// TestDatabasesAreIsolated proves each test gets its own database.
func TestDatabasesAreIsolated(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	a := connect(t, dbtest.NewDatabase(t))
	b := connect(t, dbtest.NewDatabase(t))

	if _, err := a.Exec(ctx, "CREATE TABLE dbtest_probe (id int)"); err != nil {
		t.Fatalf("create table in database A: %v", err)
	}
	var exists bool
	err := b.QueryRow(ctx, "SELECT to_regclass('dbtest_probe') IS NOT NULL").Scan(&exists)
	if err != nil {
		t.Fatalf("query database B: %v", err)
	}
	if exists {
		t.Fatal("table created in database A is visible in database B")
	}
}

func connect(t *testing.T, dsn string) *pgx.Conn {
	t.Helper()
	ctx := context.Background()
	conn, err := pgx.Connect(ctx, dsn)
	if err != nil {
		t.Fatalf("connect: %v", err)
	}
	t.Cleanup(func() { _ = conn.Close(ctx) })
	return conn
}
