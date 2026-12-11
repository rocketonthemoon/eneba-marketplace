// Command api is the Eneba Marketplace backend.
//
// For now it has one subcommand:
//
//	api migrate [-dir db/migrations]
//
// It applies unapplied migration files in order and records them in
// schema_migrations (specification/operations.md §2). It reads the database
// from DATABASE_URL. The HTTP server comes in roadmap PR 2.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database/migrate"
)

const usage = "usage: api migrate [-dir db/migrations]"

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	err := run(ctx, os.Args[1:], os.Getenv, os.Stdout)
	stop()
	if err != nil {
		slog.New(slog.NewJSONHandler(os.Stderr, nil)).Error("api failed", "error", err)
		os.Exit(1)
	}
}

// run is main without the process globals, so tests can call it.
func run(ctx context.Context, args []string, getenv func(string) string, stdout io.Writer) error {
	if len(args) == 0 {
		return errors.New(usage)
	}
	switch args[0] {
	case "migrate":
		return runMigrate(ctx, args[1:], getenv, stdout)
	default:
		return fmt.Errorf("unknown command %q; %s", args[0], usage)
	}
}

func runMigrate(ctx context.Context, args []string, getenv func(string) string, stdout io.Writer) error {
	flags := flag.NewFlagSet("migrate", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	dir := flags.String("dir", "db/migrations", "folder with the NNN_name.sql files")
	if err := flags.Parse(args); err != nil {
		return fmt.Errorf("%w; %s", err, usage)
	}
	if flags.NArg() > 0 {
		return fmt.Errorf("unexpected argument %q; %s", flags.Arg(0), usage)
	}

	dsn := getenv("DATABASE_URL")
	if dsn == "" {
		return errors.New("DATABASE_URL is not set")
	}
	if info, err := os.Stat(*dir); err != nil || !info.IsDir() {
		return fmt.Errorf("migrations folder %s not found", *dir)
	}

	applied, err := migrate.Run(ctx, dsn, os.DirFS(*dir))
	if err != nil {
		return fmt.Errorf("migrate: %w", err)
	}
	logger := slog.New(slog.NewJSONHandler(stdout, nil))
	logger.Info("migrations applied", "versions", migrate.Versions(applied), "dir", *dir)
	return nil
}
