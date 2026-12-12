// Command seed fills a database with sample products, cover images and
// encrypted test keys (US-7.3).
//
// Usage:
//
//	go run ./cmd/seed
//
// It reads APP_ENV, DATABASE_URL, the KEY_* secrets and, for covers, the
// four R2_* variables (specification/operations.md §1). Without R2 it skips
// the covers in dev and test; production requires R2. Migrations must be
// applied first (api migrate). Running it again adds nothing.
package main

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"github.com/jackc/pgx/v5"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/keyvault"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/config"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/storage"
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	err := run(ctx, os.Getenv, os.Stdout)
	stop()
	if err != nil {
		slog.New(slog.NewJSONHandler(os.Stderr, nil)).Error("seed failed", "error", err)
		os.Exit(1)
	}
}

// run is main without the process globals, so tests can call it.
func run(ctx context.Context, getenv func(string) string, stdout io.Writer) error {
	cfg, err := config.LoadSeed(getenv)
	if err != nil {
		return err
	}
	logger := slog.New(slog.NewJSONHandler(stdout, nil))

	vault, err := keyvault.New(keyvault.Config{
		Secret:         cfg.KeyEncryptionSecret,
		Version:        cfg.KeyEncryptionVersion,
		PreviousSecret: cfg.KeyEncryptionSecretPrevious,
		HashSecret:     cfg.KeyHashSecret,
	})
	if err != nil {
		return err
	}

	var covers bucket // stays a nil interface without R2
	if cfg.R2.Enabled() {
		client, err := storage.New(storage.Config{
			Endpoint:        storage.Endpoint(cfg.R2.AccountID),
			Bucket:          cfg.R2.Bucket,
			AccessKeyID:     cfg.R2.AccessKeyID,
			SecretAccessKey: cfg.R2.SecretAccessKey,
		})
		if err != nil {
			return err
		}
		covers = client
	}

	conn, err := pgx.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		return fmt.Errorf("connect to the database: %w", err)
	}
	defer func() { _ = conn.Close(context.WithoutCancel(ctx)) }()

	res, err := seed(ctx, seedDeps{conn: conn, vault: vault, covers: covers, logger: logger})
	if err != nil {
		return err
	}
	logger.Info("seed finished", "added", res)
	return nil
}
