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
	"strings"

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
	AppEnv          string
	DatabaseURL     string
	FrontendOrigin  string // exact origin for the CSRF Origin check
	PaymentProvider string // "stripe" or "mock"
	// PaymentWebhookSecret verifies webhook signatures for both adapters;
	// StripeSecretKey is set with "stripe" only, and must be a test-mode key.
	PaymentWebhookSecret string
	StripeSecretKey      string
	TrustedProxyHops     int // proxies that append to X-Forwarded-For before the API
	Port                 string
	// RateLimitPerMinute is the per-IP limit on /api routes (api-conventions.md §5).
	RateLimitPerMinute int
	// Key secrets (operations.md §1). KeyEncryptionSecretPrevious is set only
	// during a rotation and decrypts version KeyEncryptionVersion-1.
	KeyEncryptionSecret         []byte
	KeyEncryptionVersion        byte
	KeyEncryptionSecretPrevious []byte
	KeyHashSecret               []byte
	// Google sign-in (api-conventions.md §4).
	GoogleClientID     string
	GoogleClientSecret string
	OAuthStateSecret   []byte // signs the short-lived OAuth state cookie
	OAuthCallbackURL   string // https://<frontend>/api/auth/google/callback
	// R2PublicBaseURL is where cover images are served; coverUrl is this
	// joined with a product's cover_key.
	R2PublicBaseURL string
}

const keySecretSize = 32

// Load reads and validates the configuration. The error lists every problem
// at once, and never includes a secret value.
func Load(getenv func(string) string) (Config, error) {
	cfg := Config{
		FrontendOrigin:  getenv("FRONTEND_ORIGIN"),
		PaymentProvider: getenv("PAYMENT_PROVIDER"),
		Port:            getenv("PORT"),
	}
	if cfg.Port == "" {
		cfg.Port = "8080"
	}

	var c checker
	cfg.AppEnv = c.appEnv(getenv)
	cfg.DatabaseURL = c.databaseURL(getenv)
	if c.required("FRONTEND_ORIGIN", cfg.FrontendOrigin) && !isOrigin(cfg.FrontendOrigin) {
		c.problem("FRONTEND_ORIGIN", "must be an origin like https://example.com, with no path")
	}
	if c.required("PAYMENT_PROVIDER", cfg.PaymentProvider) && !oneOf(cfg.PaymentProvider, "stripe", "mock") {
		c.problem("PAYMENT_PROVIDER", "must be stripe or mock")
	}
	cfg.PaymentWebhookSecret = getenv("PAYMENT_WEBHOOK_SECRET")
	c.required("PAYMENT_WEBHOOK_SECRET", cfg.PaymentWebhookSecret)
	if cfg.PaymentProvider == "stripe" {
		cfg.StripeSecretKey = getenv("STRIPE_SECRET_KEY")
		if c.required("STRIPE_SECRET_KEY", cfg.StripeSecretKey) && !isStripeTestKey(cfg.StripeSecretKey) {
			c.problem("STRIPE_SECRET_KEY", "must be a test-mode key (sk_test_ or rk_test_) in the MVP")
		}
	}
	if hops := getenv("TRUSTED_PROXY_HOPS"); c.required("TRUSTED_PROXY_HOPS", hops) {
		n, err := strconv.Atoi(hops)
		if err != nil || n < 0 {
			c.problem("TRUSTED_PROXY_HOPS", "must be a whole number, 0 or more")
		}
		cfg.TrustedProxyHops = n
	}
	if p, err := strconv.Atoi(cfg.Port); err != nil || p < 1 || p > 65535 {
		c.problem("PORT", "must be a port number")
	}
	cfg.RateLimitPerMinute = 60
	if v := getenv("RATE_LIMIT_PER_MINUTE"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n < 1 {
			c.problem("RATE_LIMIT_PER_MINUTE", "must be a whole number, 1 or more")
		}
		cfg.RateLimitPerMinute = n
	}

	keys := c.keySecrets(getenv)
	cfg.KeyEncryptionSecret = keys.encryption
	cfg.KeyEncryptionVersion = keys.version
	cfg.KeyEncryptionSecretPrevious = keys.previous
	cfg.KeyHashSecret = keys.hash

	cfg.GoogleClientID = getenv("GOOGLE_CLIENT_ID")
	c.required("GOOGLE_CLIENT_ID", cfg.GoogleClientID)
	cfg.GoogleClientSecret = getenv("GOOGLE_CLIENT_SECRET")
	c.required("GOOGLE_CLIENT_SECRET", cfg.GoogleClientSecret)
	if c.required("OAUTH_STATE_SECRET", getenv("OAUTH_STATE_SECRET")) {
		cfg.OAuthStateSecret = c.secret32(getenv, "OAUTH_STATE_SECRET")
	}
	cfg.OAuthCallbackURL = getenv("OAUTH_CALLBACK_URL")
	if c.required("OAUTH_CALLBACK_URL", cfg.OAuthCallbackURL) && !isAbsoluteURL(cfg.OAuthCallbackURL) {
		c.problem("OAUTH_CALLBACK_URL", "must be an absolute http(s) URL")
	}

	cfg.R2PublicBaseURL = getenv("R2_PUBLIC_BASE_URL")
	if c.required("R2_PUBLIC_BASE_URL", cfg.R2PublicBaseURL) && !isBaseURL(cfg.R2PublicBaseURL) {
		c.problem("R2_PUBLIC_BASE_URL", "must be an absolute http(s) URL with no query or fragment")
	}

	if cfg.AppEnv == EnvProduction {
		// A mock provider would hand out keys for free.
		if cfg.PaymentProvider == "mock" {
			c.problem("PAYMENT_PROVIDER", "mock is not allowed in production")
		}
		c.productionBasics(cfg.DatabaseURL, keys)
		if isRepeatedByte(cfg.OAuthStateSecret) {
			c.problem("OAUTH_STATE_SECRET", "looks like the example value; generate a real one in production")
		}
		if isAbsoluteURL(cfg.OAuthCallbackURL) && !strings.HasPrefix(cfg.OAuthCallbackURL, "https://") {
			c.problem("OAUTH_CALLBACK_URL", "must use https in production")
		}
		if isBaseURL(cfg.R2PublicBaseURL) && !strings.HasPrefix(cfg.R2PublicBaseURL, "https://") {
			c.problem("R2_PUBLIC_BASE_URL", "must use https in production")
		}
	}

	if err := c.err(); err != nil {
		return Config{}, err
	}
	return cfg, nil
}

// checker collects every problem, so one error can list them all.
type checker struct{ errs []error }

func (c *checker) problem(name, format string, args ...any) {
	c.errs = append(c.errs, fmt.Errorf("%s: %s", name, fmt.Sprintf(format, args...)))
}

func (c *checker) required(name, value string) bool {
	if value == "" {
		c.problem(name, "is required")
		return false
	}
	return true
}

func (c *checker) err() error {
	if len(c.errs) == 0 {
		return nil
	}
	return fmt.Errorf("invalid configuration: %w", errors.Join(c.errs...))
}

func (c *checker) appEnv(getenv func(string) string) string {
	v := getenv("APP_ENV")
	if c.required("APP_ENV", v) && !oneOf(v, EnvDev, EnvTest, EnvProduction) {
		c.problem("APP_ENV", "must be dev, test or production")
	}
	return v
}

func (c *checker) databaseURL(getenv func(string) string) string {
	v := getenv("DATABASE_URL")
	if c.required("DATABASE_URL", v) {
		if _, err := pgconn.ParseConfig(v); err != nil {
			c.problem("DATABASE_URL", "is not a valid connection string") // the parse error may echo it
		}
	}
	return v
}

// productionBasics holds the production rules the API and the seed share.
func (c *checker) productionBasics(dsn string, keys keySecrets) {
	if dsn != "" && !requiresTLS(dsn) {
		c.problem("DATABASE_URL", "must use sslmode=require, verify-ca or verify-full in production")
	}
	// .env.example's fake secrets are one repeated byte and public on GitHub.
	if isRepeatedByte(keys.encryption) {
		c.problem("KEY_ENCRYPTION_SECRET", "looks like the example value; generate a real one in production")
	}
	if isRepeatedByte(keys.hash) {
		c.problem("KEY_HASH_SECRET", "looks like the example value; generate a real one in production")
	}
}

// isStripeTestKey reports whether key is a Stripe test-mode secret or
// restricted key; the MVP never takes real payments.
func isStripeTestKey(key string) bool {
	return strings.HasPrefix(key, "sk_test_") || strings.HasPrefix(key, "rk_test_")
}

func oneOf(v string, allowed ...string) bool {
	for _, a := range allowed {
		if v == a {
			return true
		}
	}
	return false
}

func isAbsoluteURL(s string) bool {
	u, err := url.Parse(s)
	return err == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Host != "" && u.User == nil
}

// isBaseURL is an absolute URL that a path can be appended to.
func isBaseURL(s string) bool {
	u, err := url.Parse(s)
	return isAbsoluteURL(s) && err == nil && u.RawQuery == "" && !u.ForceQuery && u.Fragment == ""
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

// secret32 reads a base64 secret of exactly 32 bytes. An empty variable
// gives nil; the caller decides whether it is required. Problems name the
// variable, never its value.
func (c *checker) secret32(getenv func(string) string, name string) []byte {
	v := getenv(name)
	if v == "" {
		return nil
	}
	b, err := base64.StdEncoding.DecodeString(v)
	switch {
	case err != nil:
		c.problem(name, "must be base64")
		return nil
	case len(b) != keySecretSize:
		c.problem(name, "must be %d bytes (base64 of 32 random bytes)", keySecretSize)
		return nil
	}
	return b
}

type keySecrets struct {
	encryption, previous, hash []byte
	version                    byte
}

// keySecrets reads the key secrets (edge case 6.3: fail fast). Problems name
// the variable, never its value.
func (c *checker) keySecrets(getenv func(string) string) keySecrets {
	secret := func(name string) []byte { return c.secret32(getenv, name) }

	var k keySecrets
	if c.required("KEY_ENCRYPTION_SECRET", getenv("KEY_ENCRYPTION_SECRET")) {
		k.encryption = secret("KEY_ENCRYPTION_SECRET")
	}
	if c.required("KEY_HASH_SECRET", getenv("KEY_HASH_SECRET")) {
		k.hash = secret("KEY_HASH_SECRET")
	}
	if k.encryption != nil && bytes.Equal(k.encryption, k.hash) {
		c.problem("KEY_HASH_SECRET", "must differ from KEY_ENCRYPTION_SECRET")
	}
	if v := getenv("KEY_ENCRYPTION_VERSION"); c.required("KEY_ENCRYPTION_VERSION", v) {
		n, err := strconv.Atoi(v)
		if err != nil || n < 1 || n > 255 {
			c.problem("KEY_ENCRYPTION_VERSION", "must be a whole number from 1 to 255")
		} else {
			k.version = byte(n)
		}
	}
	if getenv("KEY_ENCRYPTION_SECRET_PREVIOUS") != "" {
		k.previous = secret("KEY_ENCRYPTION_SECRET_PREVIOUS")
		if k.version == 1 {
			c.problem("KEY_ENCRYPTION_SECRET_PREVIOUS", "needs KEY_ENCRYPTION_VERSION 2 or more (it decrypts the version before)")
		}
	}
	return k
}

// isRepeatedByte reports whether b is one byte repeated, like the fake dev
// secrets in .env.example. A random 32-byte secret never is.
func isRepeatedByte(b []byte) bool {
	return len(b) > 0 && bytes.Count(b, b[:1]) == len(b)
}
