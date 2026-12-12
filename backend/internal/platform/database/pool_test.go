package database_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database/dbtest"
)

func openPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	pool, err := database.Open(context.Background(), dbtest.NewDatabase(t))
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(pool.Close)
	return pool
}

func TestOpen_Limits(t *testing.T) {
	t.Parallel()
	pool := openPool(t)
	if got := pool.Config().MaxConns; got != 10 {
		t.Errorf("MaxConns = %d, want 10", got)
	}
	for setting, want := range map[string]string{
		"statement_timeout": "10s", "lock_timeout": "3s",
		// search.md: plan each catalog query with its real values.
		"plan_cache_mode": "force_custom_plan",
	} {
		var got string
		if err := pool.QueryRow(context.Background(), "SHOW "+setting).Scan(&got); err != nil {
			t.Fatalf("SHOW %s: %v", setting, err)
		}
		if got != want {
			t.Errorf("%s = %q, want %q", setting, got, want)
		}
	}
}

// Edge case 8.2: one slow query must not hold a connection for minutes.
func TestOpen_SlowQueryIsCutOff(t *testing.T) {
	t.Parallel()
	pool := openPool(t)
	start := time.Now()
	_, err := pool.Exec(context.Background(), "SELECT pg_sleep(30)")
	if err == nil {
		t.Fatal("a 30 s query finished; statement_timeout did not cut it off")
	}
	if elapsed := time.Since(start); elapsed > 15*time.Second {
		t.Errorf("query ran for %s, want about 10 s", elapsed)
	}
}

func TestOpen_BadURL(t *testing.T) {
	t.Parallel()
	if _, err := database.Open(context.Background(), "not a url ::"); err == nil {
		t.Fatal("Open() accepted a bad URL")
	}
}

func TestAcquire_ReturnsErrBusyWhenPoolIsFull(t *testing.T) {
	t.Parallel()
	pool := openPool(t)
	ctx := context.Background()

	held := make([]*pgxpool.Conn, 0, 10)
	for range 10 {
		c, err := database.Acquire(ctx, pool)
		if err != nil {
			t.Fatalf("Acquire while the pool has room: %v", err)
		}
		held = append(held, c)
	}
	t.Cleanup(func() {
		for _, c := range held {
			c.Release()
		}
	})

	start := time.Now()
	_, err := database.Acquire(ctx, pool)
	if !errors.Is(err, database.ErrBusy) {
		t.Fatalf("Acquire on a full pool: error = %v, want ErrBusy", err)
	}
	if elapsed := time.Since(start); elapsed < 1500*time.Millisecond || elapsed > 4*time.Second {
		t.Errorf("Acquire waited %s, want about 2 s", elapsed)
	}
}

func TestAcquire_RespectsCallerCancel(t *testing.T) {
	t.Parallel()
	pool := openPool(t)
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := database.Acquire(ctx, pool); !errors.Is(err, context.Canceled) {
		t.Fatalf("error = %v, want context.Canceled", err)
	}
}
