package main

import (
	"bytes"
	"context"
	"path/filepath"
	"strings"
	"testing"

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
		{name: "no subcommand", args: nil, wantErr: "usage"},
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
