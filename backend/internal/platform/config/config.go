package config

// Variables follow specification/operations.md §1. Each feature PR adds the
// variables it uses; this file only holds what the platform needs.

import (
	"errors"
	"fmt"
	"net/url"
	"strconv"

	"github.com/jackc/pgx/v5/pgconn"
)

// Environments accepted in APP_ENV.
const (
	EnvDev        = "dev"
	EnvTest       = "test"
	EnvProduction = "production"
)

// Config is the validated configuration.
type Config struct {
	AppEnv           string
	DatabaseURL      string
	FrontendOrigin   string // exact origin for the CSRF Origin check
	PaymentProvider  string // "stripe" or "mock"
	TrustedProxyHops int    // proxies that append to X-Forwarded-For before the API
	Port             string
	// RateLimitPerMinute is the per-IP limit on /api routes (api-conventions.md §5).
	RateLimitPerMinute int
}

// Load reads and validates the configuration. The error lists every problem
// at once, and never includes a secret value.
func Load(getenv func(string) string) (Config, error) {
	cfg := Config{
		AppEnv:          getenv("APP_ENV"),
		DatabaseURL:     getenv("DATABASE_URL"),
		FrontendOrigin:  getenv("FRONTEND_ORIGIN"),
		PaymentProvider: getenv("PAYMENT_PROVIDER"),
		Port:            getenv("PORT"),
	}
	if cfg.Port == "" {
		cfg.Port = "8080"
	}

	var errs []error
	problem := func(name, format string, args ...any) {
		errs = append(errs, fmt.Errorf("%s: %s", name, fmt.Sprintf(format, args...)))
	}
	required := func(name, value string) bool {
		if value == "" {
			problem(name, "is required")
			return false
		}
		return true
	}

	if required("APP_ENV", cfg.AppEnv) && !oneOf(cfg.AppEnv, EnvDev, EnvTest, EnvProduction) {
		problem("APP_ENV", "must be dev, test or production")
	}
	if required("DATABASE_URL", cfg.DatabaseURL) {
		if _, err := pgconn.ParseConfig(cfg.DatabaseURL); err != nil {
			problem("DATABASE_URL", "is not a valid connection string") // the parse error may echo it
		}
	}
	if required("FRONTEND_ORIGIN", cfg.FrontendOrigin) && !isOrigin(cfg.FrontendOrigin) {
		problem("FRONTEND_ORIGIN", "must be an origin like https://example.com, with no path")
	}
	if required("PAYMENT_PROVIDER", cfg.PaymentProvider) && !oneOf(cfg.PaymentProvider, "stripe", "mock") {
		problem("PAYMENT_PROVIDER", "must be stripe or mock")
	}
	if hops := getenv("TRUSTED_PROXY_HOPS"); required("TRUSTED_PROXY_HOPS", hops) {
		n, err := strconv.Atoi(hops)
		if err != nil || n < 0 {
			problem("TRUSTED_PROXY_HOPS", "must be a whole number, 0 or more")
		}
		cfg.TrustedProxyHops = n
	}
	if p, err := strconv.Atoi(cfg.Port); err != nil || p < 1 || p > 65535 {
		problem("PORT", "must be a port number")
	}
	cfg.RateLimitPerMinute = 60
	if v := getenv("RATE_LIMIT_PER_MINUTE"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n < 1 {
			problem("RATE_LIMIT_PER_MINUTE", "must be a whole number, 1 or more")
		}
		cfg.RateLimitPerMinute = n
	}

	if cfg.AppEnv == EnvProduction {
		// A mock provider would hand out keys for free.
		if cfg.PaymentProvider == "mock" {
			problem("PAYMENT_PROVIDER", "mock is not allowed in production")
		}
		if cfg.DatabaseURL != "" && !requiresTLS(cfg.DatabaseURL) {
			problem("DATABASE_URL", "must use sslmode=require, verify-ca or verify-full in production")
		}
	}

	if len(errs) > 0 {
		return Config{}, fmt.Errorf("invalid configuration: %w", errors.Join(errs...))
	}
	return cfg, nil
}

func oneOf(v string, allowed ...string) bool {
	for _, a := range allowed {
		if v == a {
			return true
		}
	}
	return false
}

func isOrigin(s string) bool {
	u, err := url.Parse(s)
	if err != nil {
		return false
	}
	return (u.Scheme == "http" || u.Scheme == "https") && u.Host != "" &&
		u.Path == "" && u.RawQuery == "" && u.Fragment == "" && u.User == nil
}

// requiresTLS reports whether every connection attempt the DSN allows uses
// TLS. sslmode=prefer and allow fall back to plain text, so they fail.
func requiresTLS(dsn string) bool {
	c, err := pgconn.ParseConfig(dsn)
	if err != nil || c.TLSConfig == nil {
		return false
	}
	for _, f := range c.Fallbacks {
		if f.TLSConfig == nil {
			return false
		}
	}
	return true
}
