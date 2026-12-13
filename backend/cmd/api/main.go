// Command api is the Eneba Marketplace backend.
//
// Usage:
//
//	api [-dir db/migrations]          apply pending migrations, then serve the API
//	api migrate [-dir db/migrations]  only apply pending migrations
//
// Both apply unapplied migration files in order and record them in
// schema_migrations (specification/operations.md §2), reading the database
// from DATABASE_URL. Serving runs them first because Render's free plan has
// no pre-deploy command; if one fails, api exits before it serves.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/account"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/auth"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/catalog"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/keyvault"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/orders"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment/mock"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment/stripetest"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/config"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database/migrate"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/health"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/wishlist"
)

const usage = "usage: api [-dir db/migrations] | api migrate [-dir db/migrations]"

// shutdownTimeout: Render sends SIGTERM on every deploy (api-conventions.md §8).
const shutdownTimeout = 25 * time.Second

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
	if len(args) == 0 || strings.HasPrefix(args[0], "-") {
		return serve(ctx, args, getenv, stdout)
	}
	switch args[0] {
	case "migrate":
		return runMigrate(ctx, args[1:], getenv, stdout)
	default:
		return fmt.Errorf("unknown command %q; %s", args[0], usage)
	}
}

// parseDir reads the only flag both commands take: -dir, the migrations
// folder, which must exist.
func parseDir(name string, args []string) (string, error) {
	flags := flag.NewFlagSet(name, flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	dir := flags.String("dir", "db/migrations", "folder with the NNN_name.sql files")
	if err := flags.Parse(args); err != nil {
		return "", fmt.Errorf("%w; %s", err, usage)
	}
	if flags.NArg() > 0 {
		return "", fmt.Errorf("unexpected argument %q; %s", flags.Arg(0), usage)
	}
	if info, err := os.Stat(*dir); err != nil || !info.IsDir() {
		return "", fmt.Errorf("migrations folder %s not found", *dir)
	}
	return *dir, nil
}

func runMigrate(ctx context.Context, args []string, getenv func(string) string, stdout io.Writer) error {
	dsn := getenv("DATABASE_URL")
	if dsn == "" {
		return errors.New("DATABASE_URL is not set")
	}
	dir, err := parseDir("migrate", args)
	if err != nil {
		return err
	}
	return applyMigrations(ctx, dsn, dir, slog.New(slog.NewJSONHandler(stdout, nil)))
}

func applyMigrations(ctx context.Context, dsn, dir string, logger *slog.Logger) error {
	applied, err := migrate.Run(ctx, dsn, os.DirFS(dir))
	if err != nil {
		return fmt.Errorf("migrate: %w", err)
	}
	logger.Info("migrations applied", "versions", migrate.Versions(applied), "dir", dir)
	return nil
}

// serve applies pending migrations, then runs the HTTP server until ctx is
// cancelled (SIGTERM), then stops accepting, lets in-flight requests finish
// for up to 25 s and closes the pool.
func serve(ctx context.Context, args []string, getenv func(string) string, stdout io.Writer) error {
	cfg, err := config.Load(getenv)
	if err != nil {
		return err
	}
	dir, err := parseDir("api", args)
	if err != nil {
		return err
	}
	logger := slog.New(slog.NewJSONHandler(stdout, nil))

	// A failed migration needs a human: Render keeps the old release running.
	if err := applyMigrations(ctx, cfg.DatabaseURL, dir, logger); err != nil {
		logger.Error("migrations failed; not serving", "error", err, "alert", true)
		return err
	}

	pool, err := database.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	authService, err := auth.New(pool, auth.Config{
		ClientID:     cfg.GoogleClientID,
		ClientSecret: cfg.GoogleClientSecret,
		CallbackURL:  cfg.OAuthCallbackURL,
		StateSecret:  cfg.OAuthStateSecret,
		Logger:       logger,
	})
	if err != nil {
		return err
	}

	catalogService, err := catalog.New(pool, catalog.Config{CoverBaseURL: cfg.R2PublicBaseURL, Logger: logger})
	if err != nil {
		return err
	}

	signedIn := func(h http.Handler) http.Handler { return authService.Authenticate(auth.RequireUser(h)) }
	rt := httpserver.NewRouter()
	authService.Register(rt)
	catalogService.Register(rt)
	wishlist.New(pool, catalogService, logger).Register(rt, signedIn)
	account.New(pool, logger).Register(rt, signedIn)
	provider := newPaymentProvider(cfg)
	vault, err := keyvault.New(keyvault.Config{
		Secret:         cfg.KeyEncryptionSecret,
		Version:        cfg.KeyEncryptionVersion,
		PreviousSecret: cfg.KeyEncryptionSecretPrevious,
		HashSecret:     cfg.KeyHashSecret,
	})
	if err != nil {
		return err
	}
	ordersService, err := orders.New(pool, orders.Config{
		Provider:       provider,
		Vault:          vault,
		CoverURL:       catalogService.CoverURL,
		FrontendOrigin: cfg.FrontendOrigin,
		ProxyTrust:     proxyTrust(cfg),
		Logger:         logger,
	})
	if err != nil {
		return err
	}
	ordersService.Register(rt, signedIn)
	// payment calls orders through the Fulfiller interface; only main knows both.
	payment.RegisterWebhook(rt, payment.WebhookDeps{Pool: pool, Provider: provider, Fulfiller: ordersService, Logger: logger})
	if m, ok := provider.(*mock.Provider); ok {
		// Dev only: config refuses the mock provider in production
		// (Payment-provider.md §4). Pay goes through the webhook on rt.
		m.SetCheckoutPage(cfg.FrontendOrigin + "/api/dev/mock-checkout")
		ordersService.RegisterMockCheckout(rt, signedIn, m, rt)
	}
	rt.HandleFunc("GET /healthz", health.Live)
	rt.Handle("GET /readyz", health.Ready(pool))

	srv := httpserver.NewServer(net.JoinHostPort("", cfg.Port), httpserver.NewHandler(httpserver.Options{
		FrontendOrigin:     cfg.FrontendOrigin,
		ProxyTrust:         proxyTrust(cfg),
		RateLimitPerMinute: cfg.RateLimitPerMinute,
		Logger:             logger,
	}, rt))

	// The expiry sweeper runs once now (the instance may just have woken up)
	// and then every 60 s; it stops before the pool closes.
	sweepCtx, stopSweeper := context.WithCancel(ctx)
	sweeperDone := make(chan struct{})
	go func() { ordersService.RunSweeper(sweepCtx); close(sweeperDone) }()
	defer func() { stopSweeper(); <-sweeperDone }()

	serveErr := make(chan error, 1)
	go func() { serveErr <- srv.ListenAndServe() }()
	logger.Info("server started", "port", cfg.Port, "env", cfg.AppEnv)

	select {
	case err := <-serveErr:
		return fmt.Errorf("serve: %w", err)
	case <-ctx.Done():
	}

	logger.Info("shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), shutdownTimeout)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		return fmt.Errorf("shutdown: %w", err)
	}
	if err := <-serveErr; !errors.Is(err, http.ErrServerClosed) {
		return fmt.Errorf("serve: %w", err)
	}
	return nil
}

// newPaymentProvider builds the adapter PAYMENT_PROVIDER names; config has
// already refused mock in production and anything but stripe or mock.
func newPaymentProvider(cfg config.Config) payment.PaymentProvider {
	if cfg.PaymentProvider == "stripe" {
		return stripetest.New(stripetest.Config{SecretKey: cfg.StripeSecretKey, WebhookSecret: cfg.PaymentWebhookSecret})
	}
	return mock.New(cfg.PaymentWebhookSecret)
}

// proxyTrust says which X-Forwarded-For entries the API trusts
// (api-conventions.md §5).
func proxyTrust(cfg config.Config) httpserver.ProxyTrust {
	return httpserver.ProxyTrust{Hops: cfg.TrustedProxyHops, Relays: cfg.TrustedRelays, RelayHops: cfg.TrustedRelayHops}
}
