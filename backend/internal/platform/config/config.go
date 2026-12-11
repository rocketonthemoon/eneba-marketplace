package config

// Variables follow specification/operations.md §1. Each feature PR adds the
// variables it uses; this file only holds what the platform needs.

import (
	"bytes"
	"encoding/base64"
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
	// Key secrets (operations.md §1). KeyEncryptionSecretPrevious is set only
	// during a rotation and decrypts version KeyEncryptionVersion-1.
	KeyEncryptionSecret         []byte
	KeyEncryptionVersion        byte
	KeyEncryptionSecretPrevious []byte
	KeyHashSecret               []byte
}

const keySecretSize = 32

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

	loadKeySecrets(getenv, &cfg, required, problem)

	if cfg.AppEnv == EnvProduction {
		// A mock provider would hand out keys for free.
		if cfg.PaymentProvider == "mock" {
			problem("PAYMENT_PROVIDER", "mock is not allowed in production")
		}
		if cfg.DatabaseURL != "" && !requiresTLS(cfg.DatabaseURL) {
			problem("DATABASE_URL", "must use sslmode=require, verify-ca or verify-full in production")
		}
		// .env.example's fake secrets are one repeated byte and public on GitHub.
		if isRepeatedByte(cfg.KeyEncryptionSecret) {
			problem("KEY_ENCRYPTION_SECRET", "looks like the example value; generate a real one in production")
		}
		if isRepeatedByte(cfg.KeyHashSecret) {
			problem("KEY_HASH_SECRET", "looks like the example value; generate a real one in production")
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

// loadKeySecrets reads the key secrets (edge case 6.3: fail fast). Problems
// name the variable, never its value.
func loadKeySecrets(getenv func(string) string, cfg *Config, required func(name, value string) bool, problem func(name, format string, args ...any)) {
	secret := func(name string) []byte {
		v := getenv(name)
		if v == "" {
			return nil
		}
		b, err := base64.StdEncoding.DecodeString(v)
		switch {
		case err != nil:
			problem(name, "must be base64")
			return nil
		case len(b) != keySecretSize:
			problem(name, "must be %d bytes (base64 of 32 random bytes)", keySecretSize)
			return nil
		}
		return b
	}

	if required("KEY_ENCRYPTION_SECRET", getenv("KEY_ENCRYPTION_SECRET")) {
		cfg.KeyEncryptionSecret = secret("KEY_ENCRYPTION_SECRET")
	}
	if required("KEY_HASH_SECRET", getenv("KEY_HASH_SECRET")) {
		cfg.KeyHashSecret = secret("KEY_HASH_SECRET")
	}
	if cfg.KeyEncryptionSecret != nil && bytes.Equal(cfg.KeyEncryptionSecret, cfg.KeyHashSecret) {
		problem("KEY_HASH_SECRET", "must differ from KEY_ENCRYPTION_SECRET")
	}
	if v := getenv("KEY_ENCRYPTION_VERSION"); required("KEY_ENCRYPTION_VERSION", v) {
		n, err := strconv.Atoi(v)
		if err != nil || n < 1 || n > 255 {
			problem("KEY_ENCRYPTION_VERSION", "must be a whole number from 1 to 255")
		} else {
			cfg.KeyEncryptionVersion = byte(n)
		}
	}
	if getenv("KEY_ENCRYPTION_SECRET_PREVIOUS") != "" {
		cfg.KeyEncryptionSecretPrevious = secret("KEY_ENCRYPTION_SECRET_PREVIOUS")
		if cfg.KeyEncryptionVersion == 1 {
			problem("KEY_ENCRYPTION_SECRET_PREVIOUS", "needs KEY_ENCRYPTION_VERSION 2 or more (it decrypts the version before)")
		}
	}
}

// isRepeatedByte reports whether b is one byte repeated, like the fake dev
// secrets in .env.example. A random 32-byte secret never is.
func isRepeatedByte(b []byte) bool {
	return len(b) > 0 && bytes.Count(b, b[:1]) == len(b)
}
