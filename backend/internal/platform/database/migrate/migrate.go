// Package migrate applies the SQL files in db/migrations to Postgres, in
// order, and records each one in schema_migrations.
//
// The rules come from specification/operations.md §2:
//
//   - Files are named NNN_short_name.sql: three digits, starting at 001, no gaps.
//   - Each file runs in one transaction, with lock_timeout = 5s, and is recorded
//     in the same transaction, so a failing file changes nothing.
//   - A file whose first line is "-- migrate:no-transaction" runs outside a
//     transaction (for CREATE INDEX CONCURRENTLY) and must hold one statement.
//   - The SHA-256 of every applied file is stored. If a file on disk no longer
//     matches, the runner stops: files on main are never edited.
//   - A Postgres advisory lock makes concurrent runners (two instances starting
//     at once) take turns, so each file is applied exactly once.
//
// Versions recorded in the database but missing on disk are ignored, so an
// older release (a rollback) still starts on a schema migrated by a newer one.
package migrate

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io/fs"
	"path"
	"regexp"
	"sort"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

var (
	// ErrBadName means a .sql file is not named NNN_short_name.sql.
	ErrBadName = errors.New("bad migration file name")
	// ErrGap means the numbers do not run 001, 002, 003… without gaps or repeats.
	ErrGap = errors.New("migration numbers must run from 001 without gaps")
	// ErrChecksumMismatch means a file that was already applied has been edited.
	ErrChecksumMismatch = errors.New("applied migration file was changed")
	// ErrMultiStatement means a no-transaction file holds more than one statement.
	ErrMultiStatement = errors.New("no-transaction migration must hold exactly one statement")
)

const (
	noTxMarker  = "-- migrate:no-transaction"
	lockTimeout = "5s"

	// lockKey is the pg_advisory_lock key every runner shares. Any fixed number
	// works as long as nothing else in the app uses it.
	lockKey int64 = 0x656e6562615f6d67 // "eneba_mg"

	// syntaxError is the SQLSTATE Postgres returns for several statements
	// in one extended-protocol query.
	syntaxError = "42601"
)

var fileName = regexp.MustCompile(`^([0-9]{3})_[a-z0-9_]+\.sql$`)

// Migration is one SQL file.
type Migration struct {
	Version  string // "001"
	Name     string // "001_init.sql"
	SQL      string
	Checksum string // hex SHA-256 of the file
	NoTx     bool   // first line is "-- migrate:no-transaction"
}

// Load reads every .sql file at the root of fsys, checks the names and
// returns them in apply order. Files that do not end in .sql are ignored.
func Load(fsys fs.FS) ([]Migration, error) {
	entries, err := fs.ReadDir(fsys, ".")
	if err != nil {
		return nil, fmt.Errorf("read migrations folder: %w", err)
	}

	migrations := []Migration{}
	for _, e := range entries {
		if e.IsDir() || path.Ext(e.Name()) != ".sql" {
			continue
		}
		m := fileName.FindStringSubmatch(e.Name())
		if m == nil {
			return nil, fmt.Errorf("%w: %s (want NNN_short_name.sql)", ErrBadName, e.Name())
		}
		body, err := fs.ReadFile(fsys, e.Name())
		if err != nil {
			return nil, fmt.Errorf("read %s: %w", e.Name(), err)
		}
		sum := sha256.Sum256(body)
		sql := string(body)
		firstLine, _, _ := strings.Cut(sql, "\n")
		migrations = append(migrations, Migration{
			Version:  m[1],
			Name:     e.Name(),
			SQL:      sql,
			Checksum: hex.EncodeToString(sum[:]),
			NoTx:     strings.TrimSpace(firstLine) == noTxMarker,
		})
	}

	sort.Slice(migrations, func(i, j int) bool { return migrations[i].Name < migrations[j].Name })
	for i, m := range migrations {
		if want := fmt.Sprintf("%03d", i+1); m.Version != want {
			return nil, fmt.Errorf("%w: found %s where %s was expected", ErrGap, m.Name, want)
		}
	}
	return migrations, nil
}

// Apply runs every migration not yet recorded in schema_migrations, in order,
// and returns the versions it applied. It holds a session advisory lock on
// conn for the whole run, so concurrent callers take turns.
func Apply(ctx context.Context, conn *pgx.Conn, migrations []Migration) (applied []string, err error) {
	if _, err := conn.Exec(ctx, "SELECT pg_advisory_lock($1)", lockKey); err != nil {
		return nil, fmt.Errorf("take migration lock: %w", err)
	}
	defer func() {
		// A closed or broken connection releases the lock anyway.
		if _, unlockErr := conn.Exec(context.WithoutCancel(ctx), "SELECT pg_advisory_unlock($1)", lockKey); unlockErr != nil {
			err = errors.Join(err, fmt.Errorf("release migration lock: %w", unlockErr))
		}
	}()

	if _, err := conn.Exec(ctx, `CREATE TABLE IF NOT EXISTS schema_migrations (
		version    text PRIMARY KEY,
		checksum   text NOT NULL,
		applied_at timestamptz NOT NULL DEFAULT now()
	)`); err != nil {
		return nil, fmt.Errorf("create schema_migrations: %w", err)
	}

	done, err := appliedChecksums(ctx, conn)
	if err != nil {
		return nil, err
	}
	for _, m := range migrations {
		if sum, ok := done[m.Version]; ok && sum != m.Checksum {
			return nil, fmt.Errorf("%w: %s (fix it with a new file instead)", ErrChecksumMismatch, m.Name)
		}
	}

	applied = []string{}
	for _, m := range migrations {
		if _, ok := done[m.Version]; ok {
			continue
		}
		run := applyInTx
		if m.NoTx {
			run = applyNoTx
		}
		if err := run(ctx, conn, m); err != nil {
			return applied, fmt.Errorf("apply %s: %w", m.Name, err)
		}
		applied = append(applied, m.Version)
	}
	return applied, nil
}

func appliedChecksums(ctx context.Context, conn *pgx.Conn) (map[string]string, error) {
	rows, err := conn.Query(ctx, "SELECT version, checksum FROM schema_migrations")
	if err != nil {
		return nil, fmt.Errorf("read schema_migrations: %w", err)
	}
	done := map[string]string{}
	var version, checksum string
	_, err = pgx.ForEachRow(rows, []any{&version, &checksum}, func() error {
		done[version] = checksum
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("read schema_migrations: %w", err)
	}
	return done, nil
}

// applyInTx runs the file and records it in one transaction.
func applyInTx(ctx context.Context, conn *pgx.Conn, m Migration) error {
	return pgx.BeginFunc(ctx, conn, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, "SET LOCAL lock_timeout = '"+lockTimeout+"'"); err != nil {
			return fmt.Errorf("set lock_timeout: %w", err)
		}
		// No arguments, so pgx uses the simple protocol, which allows a file
		// with many statements.
		if _, err := tx.Exec(ctx, m.SQL); err != nil {
			return err
		}
		return record(ctx, tx, m)
	})
}

// applyNoTx runs a single statement outside a transaction, then records it.
// If the process dies in between, the next run repeats the statement, so such
// files should use IF NOT EXISTS.
func applyNoTx(ctx context.Context, conn *pgx.Conn, m Migration) error {
	if _, err := conn.Exec(ctx, "SET lock_timeout = '"+lockTimeout+"'"); err != nil {
		return fmt.Errorf("set lock_timeout: %w", err)
	}
	defer func() { _, _ = conn.Exec(context.WithoutCancel(ctx), "RESET lock_timeout") }()

	// The extended protocol makes Postgres refuse a query with more than one
	// statement before running any of it.
	_, err := conn.PgConn().ExecParams(ctx, m.SQL, nil, nil, nil, nil).Close()
	if pgErr, ok := errors.AsType[*pgconn.PgError](err); ok && pgErr.Code == syntaxError &&
		strings.Contains(pgErr.Message, "multiple commands") {
		return fmt.Errorf("%w: %w", ErrMultiStatement, err)
	}
	if err != nil {
		return err
	}
	return record(ctx, conn, m)
}

type execer interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}

func record(ctx context.Context, db execer, m Migration) error {
	_, err := db.Exec(ctx,
		"INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)",
		m.Version, m.Checksum,
	)
	if err != nil {
		return fmt.Errorf("record in schema_migrations: %w", err)
	}
	return nil
}

// Run connects to dsn, loads the migrations in fsys and applies them.
func Run(ctx context.Context, dsn string, fsys fs.FS) ([]string, error) {
	migrations, err := Load(fsys)
	if err != nil {
		return nil, err
	}
	conn, err := pgx.Connect(ctx, dsn)
	if err != nil {
		return nil, fmt.Errorf("connect to database: %w", err)
	}
	defer func() { _ = conn.Close(context.WithoutCancel(ctx)) }()
	return Apply(ctx, conn, migrations)
}

// Versions formats applied versions for a log line, e.g. "001, 002".
func Versions(v []string) string {
	if len(v) == 0 {
		return "none"
	}
	return strings.Join(v, ", ")
}
