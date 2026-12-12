package database

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Limits from specification/api-conventions.md §8 and edge case 8.2.
const (
	maxConns         = 10
	statementTimeout = "10s"
	lockTimeout      = "3s"
	// AcquireTimeout is how long a request waits for a free connection
	// before it gets 503 SERVICE_UNAVAILABLE.
	AcquireTimeout = 2 * time.Second
)

// ErrBusy means no connection became free within AcquireTimeout.
// Handlers answer it with 503 SERVICE_UNAVAILABLE.
var ErrBusy = errors.New("no database connection free")

// Open builds the connection pool. It does not connect yet: the first query
// (or /readyz) does, so the server can start while the database is down.
func Open(ctx context.Context, url string) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		return nil, errors.New("parse DATABASE_URL: invalid connection string") // the parse error may echo it
	}
	cfg.MaxConns = maxConns
	// Runtime parameters apply to every connection, so one slow query or lock
	// wait can't hold a connection for minutes.
	cfg.ConnConfig.RuntimeParams["statement_timeout"] = statementTimeout
	cfg.ConnConfig.RuntimeParams["lock_timeout"] = lockTimeout
	// The catalog filter is one catch-all query (specification/search.md); a
	// generic cached plan cannot drop its "$x IS NULL OR ..." branches and may
	// pick the wrong index, so each query is planned with its real values.
	cfg.ConnConfig.RuntimeParams["plan_cache_mode"] = "force_custom_plan"

	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("create pool: %w", err)
	}
	return pool, nil
}

// Acquire takes a connection, waiting at most AcquireTimeout. The caller must
// Release it. A cancelled caller context is returned as is.
func Acquire(ctx context.Context, pool *pgxpool.Pool) (*pgxpool.Conn, error) {
	waitCtx, cancel := context.WithTimeout(ctx, AcquireTimeout)
	defer cancel()
	conn, err := pool.Acquire(waitCtx)
	if err == nil {
		return conn, nil
	}
	if ctx.Err() != nil {
		return nil, ctx.Err()
	}
	if errors.Is(err, context.DeadlineExceeded) {
		return nil, ErrBusy
	}
	return nil, fmt.Errorf("acquire connection: %w", err)
}
