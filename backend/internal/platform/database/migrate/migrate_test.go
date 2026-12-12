package migrate_test

import (
	"context"
	"errors"
	"sync"
	"testing"
	"testing/fstest"

	"github.com/jackc/pgx/v5"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database/dbtest"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database/migrate"
)

func TestMain(m *testing.M) { dbtest.Main(m) }

func files(m map[string]string) fstest.MapFS {
	fsys := fstest.MapFS{}
	for name, body := range m {
		fsys[name] = &fstest.MapFile{Data: []byte(body)}
	}
	return fsys
}

func assertLoadedMigrations(t *testing.T, got []migrate.Migration, wantVersions []string, wantNoTx []bool) {
	t.Helper()
	if len(got) != len(wantVersions) {
		t.Fatalf("Load() returned %d migrations, want %d", len(got), len(wantVersions))
	}
	for i, m := range got {
		if m.Version != wantVersions[i] || m.NoTx != wantNoTx[i] {
			t.Errorf("migration %d = {%s noTx=%v}, want {%s noTx=%v}", i, m.Version, m.NoTx, wantVersions[i], wantNoTx[i])
		}
		if len(m.Checksum) != 64 {
			t.Errorf("migration %d checksum %q is not a hex SHA-256", i, m.Checksum)
		}
	}
}

func TestLoad(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name     string
		files    map[string]string
		versions []string
		noTx     []bool
		wantErr  error
	}{
		{name: "empty folder", files: map[string]string{}, versions: nil},
		{name: "ignores files that are not sql", files: map[string]string{".gitkeep": "", "README.md": "x"}, versions: nil},
		{
			name:     "sorted by number",
			files:    map[string]string{"002_b.sql": "SELECT 2", "001_a.sql": "SELECT 1"},
			versions: []string{"001", "002"},
			noTx:     []bool{false, false},
		},
		{
			name:     "no-transaction marker on the first line",
			files:    map[string]string{"001_a.sql": "-- migrate:no-transaction\nCREATE INDEX CONCURRENTLY i ON t (c)"},
			versions: []string{"001"},
			noTx:     []bool{true},
		},
		{
			name:     "marker on a later line is only a comment",
			files:    map[string]string{"001_a.sql": "SELECT 1;\n-- migrate:no-transaction\n"},
			versions: []string{"001"},
			noTx:     []bool{false},
		},
		{name: "two digits", files: map[string]string{"01_a.sql": ""}, wantErr: migrate.ErrBadName},
		{name: "no name part", files: map[string]string{"001.sql": ""}, wantErr: migrate.ErrBadName},
		{name: "upper case name", files: map[string]string{"001_Init.sql": ""}, wantErr: migrate.ErrBadName},
		{name: "does not start at 001", files: map[string]string{"002_a.sql": ""}, wantErr: migrate.ErrGap},
		{name: "gap", files: map[string]string{"001_a.sql": "", "003_c.sql": ""}, wantErr: migrate.ErrGap},
		{name: "same number twice", files: map[string]string{"001_a.sql": "", "001_b.sql": ""}, wantErr: migrate.ErrGap},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			got, err := migrate.Load(files(tt.files))
			if !errors.Is(err, tt.wantErr) {
				t.Fatalf("Load() error = %v, want %v", err, tt.wantErr)
			}
			if tt.wantErr == nil {
				assertLoadedMigrations(t, got, tt.versions, tt.noTx)
			}
		})
	}
}

func TestLoad_ChecksumFollowsContent(t *testing.T) {
	t.Parallel()
	a, err := migrate.Load(files(map[string]string{"001_a.sql": "SELECT 1"}))
	if err != nil {
		t.Fatal(err)
	}
	b, err := migrate.Load(files(map[string]string{"001_a.sql": "SELECT 2"}))
	if err != nil {
		t.Fatal(err)
	}
	if a[0].Checksum == b[0].Checksum {
		t.Fatal("different content gave the same checksum")
	}
}

// apply loads fsys and applies it on a new connection to dsn.
func apply(t *testing.T, dsn string, fsys fstest.MapFS) ([]string, error) {
	t.Helper()
	ms, err := migrate.Load(fsys)
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	conn := connect(t, dsn)
	return migrate.Apply(context.Background(), conn, ms)
}

func assertRecordedMigrations(t *testing.T, conn *pgx.Conn, want []migrate.Migration) {
	t.Helper()
	rows, err := conn.Query(context.Background(), "SELECT version, checksum FROM schema_migrations ORDER BY version")
	if err != nil {
		t.Fatal(err)
	}
	got, err := pgx.CollectRows(rows, pgx.RowToStructByPos[struct{ V, C string }])
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != len(want) {
		t.Fatalf("schema_migrations = %+v, want %d rows", got, len(want))
	}
	for i, w := range want {
		if got[i].V != w.Version || got[i].C != w.Checksum {
			t.Errorf("schema_migrations[%d] = %+v, want {%s %s}", i, got[i], w.Version, w.Checksum)
		}
	}
}

func TestApply_AppliesInOrderAndRecords(t *testing.T) {
	t.Parallel()
	dsn := dbtest.NewEmptyDatabase(t)
	fsys := files(map[string]string{
		"001_create.sql": "CREATE TABLE t (id int);",
		"002_insert.sql": "INSERT INTO t VALUES (1); INSERT INTO t VALUES (2);",
	})

	applied, err := apply(t, dsn, fsys)
	if err != nil {
		t.Fatalf("first run: %v", err)
	}
	if len(applied) != 2 {
		t.Fatalf("first run applied %v, want [001 002]", applied)
	}
	if applied[0] != "001" || applied[1] != "002" {
		t.Fatalf("first run order = %v, want [001 002]", applied)
	}

	again, err := apply(t, dsn, fsys)
	if err != nil {
		t.Fatalf("second run: %v", err)
	}
	if len(again) != 0 {
		t.Fatalf("second run applied %v, want nothing", again)
	}

	conn := connect(t, dsn)
	if n := count(t, conn, "SELECT count(*) FROM t"); n != 2 {
		t.Errorf("t has %d rows, want 2 (002 ran more than once?)", n)
	}
	ms, _ := migrate.Load(fsys)
	assertRecordedMigrations(t, conn, ms)
}

func TestApply_FailingFileRollsBack(t *testing.T) {
	t.Parallel()
	dsn := dbtest.NewEmptyDatabase(t)
	_, err := apply(t, dsn, files(map[string]string{
		"001_ok.sql":     "CREATE TABLE ok (id int);",
		"002_broken.sql": "CREATE TABLE half (id int); SELECT no_such_column FROM ok;",
	}))
	if err == nil {
		t.Fatal("Apply() succeeded with a broken file")
	}

	conn := connect(t, dsn)
	if exists(t, conn, "half") {
		t.Error("table from the broken file exists, so the file was not rolled back")
	}
	if !exists(t, conn, "ok") {
		t.Error("table from the good file is missing")
	}
	if n := count(t, conn, "SELECT count(*) FROM schema_migrations"); n != 1 {
		t.Errorf("schema_migrations has %d rows, want 1", n)
	}
}

func TestApply_ChangedFileIsRefused(t *testing.T) {
	t.Parallel()
	dsn := dbtest.NewEmptyDatabase(t)
	if _, err := apply(t, dsn, files(map[string]string{"001_a.sql": "CREATE TABLE a (id int);"})); err != nil {
		t.Fatal(err)
	}
	_, err := apply(t, dsn, files(map[string]string{
		"001_a.sql": "CREATE TABLE a (id bigint);",
		"002_b.sql": "CREATE TABLE b (id int);",
	}))
	if !errors.Is(err, migrate.ErrChecksumMismatch) {
		t.Fatalf("Apply() error = %v, want %v", err, migrate.ErrChecksumMismatch)
	}
	if exists(t, connect(t, dsn), "b") {
		t.Error("a later file ran even though an applied file was changed")
	}
}

// An older release (rollback) must still start on a schema migrated by a newer one.
func TestApply_UnknownAppliedVersionIsAllowed(t *testing.T) {
	t.Parallel()
	dsn := dbtest.NewEmptyDatabase(t)
	newer := files(map[string]string{"001_a.sql": "CREATE TABLE a (id int);", "002_b.sql": "CREATE TABLE b (id int);"})
	if _, err := apply(t, dsn, newer); err != nil {
		t.Fatal(err)
	}
	older := files(map[string]string{"001_a.sql": "CREATE TABLE a (id int);"})
	applied, err := apply(t, dsn, older)
	if err != nil || len(applied) != 0 {
		t.Fatalf("older release: applied %v, err %v; want nothing and no error", applied, err)
	}
}

func TestApply_ConcurrentRunnersApplyOnce(t *testing.T) {
	t.Parallel()
	dsn := dbtest.NewEmptyDatabase(t)
	fsys := files(map[string]string{
		"001_a.sql": "CREATE TABLE a (id int); SELECT pg_sleep(0.5);",
		"002_b.sql": "CREATE TABLE b (id int);",
	})
	ms, err := migrate.Load(fsys)
	if err != nil {
		t.Fatal(err)
	}

	const runners = 3
	conns := make([]*pgx.Conn, runners)
	for i := range conns {
		conns[i] = connect(t, dsn)
	}
	var wg sync.WaitGroup
	results := make([][]string, runners)
	errs := make([]error, runners)
	for i := range runners {
		wg.Go(func() {
			results[i], errs[i] = migrate.Apply(context.Background(), conns[i], ms)
		})
	}
	wg.Wait()

	total := 0
	for i := range runners {
		if errs[i] != nil {
			t.Errorf("runner %d: %v", i, errs[i])
		}
		total += len(results[i])
	}
	if total != 2 {
		t.Errorf("runners applied %d files in total, want 2", total)
	}
}

func TestApply_NoTransactionFile(t *testing.T) {
	t.Parallel()
	dsn := dbtest.NewEmptyDatabase(t)
	fsys := files(map[string]string{
		"001_table.sql": "CREATE TABLE t (c int);",
		"002_index.sql": "-- migrate:no-transaction\nCREATE INDEX CONCURRENTLY t_c_idx ON t (c)",
	})
	applied, err := apply(t, dsn, fsys)
	if err != nil {
		t.Fatalf("Apply() error = %v", err)
	}
	if len(applied) != 2 {
		t.Fatalf("applied %v, want [001 002]", applied)
	}
	if !exists(t, connect(t, dsn), "t_c_idx") {
		t.Error("index from the no-transaction file is missing")
	}
}

func TestApply_NoTransactionFileWithTwoStatementsIsRefused(t *testing.T) {
	t.Parallel()
	dsn := dbtest.NewEmptyDatabase(t)
	_, err := apply(t, dsn, files(map[string]string{
		"001_two.sql": "-- migrate:no-transaction\nCREATE TABLE x (id int); CREATE TABLE y (id int);",
	}))
	if !errors.Is(err, migrate.ErrMultiStatement) {
		t.Fatalf("Apply() error = %v, want %v", err, migrate.ErrMultiStatement)
	}
	conn := connect(t, dsn)
	if exists(t, conn, "x") || exists(t, conn, "y") {
		t.Error("a statement from the refused file ran")
	}
}

func TestApply_SetsLockTimeout(t *testing.T) {
	t.Parallel()
	dsn := dbtest.NewEmptyDatabase(t)
	if _, err := apply(t, dsn, files(map[string]string{
		"001_probe.sql": "CREATE TABLE probe AS SELECT current_setting('lock_timeout') AS v;",
	})); err != nil {
		t.Fatal(err)
	}
	var v string
	if err := connect(t, dsn).QueryRow(context.Background(), "SELECT v FROM probe").Scan(&v); err != nil {
		t.Fatal(err)
	}
	if v != "5s" {
		t.Errorf("lock_timeout inside a migration = %q, want 5s", v)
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

func count(t *testing.T, conn *pgx.Conn, sql string) int {
	t.Helper()
	var n int
	if err := conn.QueryRow(context.Background(), sql).Scan(&n); err != nil {
		t.Fatalf("%s: %v", sql, err)
	}
	return n
}

func exists(t *testing.T, conn *pgx.Conn, relation string) bool {
	t.Helper()
	var ok bool
	if err := conn.QueryRow(context.Background(), "SELECT to_regclass($1) IS NOT NULL", relation).Scan(&ok); err != nil {
		t.Fatalf("to_regclass(%s): %v", relation, err)
	}
	return ok
}
