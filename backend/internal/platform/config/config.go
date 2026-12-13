package config

// Variables follow specification/operations.md §1. Each feature PR adds the
// variables it uses; this file only holds what the platform needs.

import (
	"bytes"
	"encoding/base64"
	"errors"
	"fmt"
	"net/netip"
	"net/url"
	"slices"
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
	// TrustedRelays and TrustedRelayHops describe the store site's /api/*
	// rewrite: requests from these ranges carry TrustedRelayHops more trusted
	// entries (api-conventions.md §5). Both are empty without a relay.
	TrustedRelays    []netip.Prefix
	TrustedRelayHops int
	Port             string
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
	c := checker{getenv: getenv}
	var cfg Config

	c.loadCore(&cfg)
	c.loadPayments(&cfg)
	c.loadNetwork(&cfg)
	keys := c.keySecrets()
	keys.applyTo(&cfg)
	c.loadOAuth(&cfg)
	c.loadStorage(&cfg)
	if cfg.AppEnv == EnvProduction {
		c.checkProduction(&cfg, keys)
	}

	if err := c.err(); err != nil {
		return Config{}, err
	}
	return cfg, nil
}

// checker collects every problem, so one error can list them all.
type checker struct {
	getenv func(string) string
	errs   []error
}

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

func (c *checker) loadCore(cfg *Config) {
	cfg.AppEnv = c.appEnv()
	cfg.DatabaseURL = c.databaseURL()
	cfg.FrontendOrigin = c.getenv("FRONTEND_ORIGIN")
	if !c.required("FRONTEND_ORIGIN", cfg.FrontendOrigin) {
		return
	}
	u, ok := parseHTTPURL(cfg.FrontendOrigin)
	if !ok || !isOriginURL(u) {
		c.problem("FRONTEND_ORIGIN", "must be an origin like https://example.com, with no path")
	}
}

func (c *checker) loadPayments(cfg *Config) {
	cfg.PaymentProvider = c.getenv("PAYMENT_PROVIDER")
	if c.required("PAYMENT_PROVIDER", cfg.PaymentProvider) && !slices.Contains([]string{"stripe", "mock"}, cfg.PaymentProvider) {
		c.problem("PAYMENT_PROVIDER", "must be stripe or mock")
	}
	cfg.PaymentWebhookSecret = c.getenv("PAYMENT_WEBHOOK_SECRET")
	c.required("PAYMENT_WEBHOOK_SECRET", cfg.PaymentWebhookSecret)
	if cfg.PaymentProvider != "stripe" {
		return
	}
	cfg.StripeSecretKey = c.getenv("STRIPE_SECRET_KEY")
	if c.required("STRIPE_SECRET_KEY", cfg.StripeSecretKey) && !isStripeTestKey(cfg.StripeSecretKey) {
		c.problem("STRIPE_SECRET_KEY", "must be a test-mode key (sk_test_ or rk_test_) in the MVP")
	}
}

func (c *checker) loadNetwork(cfg *Config) {
	cfg.TrustedProxyHops = c.trustedProxyHops()
	cfg.TrustedRelays, cfg.TrustedRelayHops = c.trustedRelay(cfg.TrustedProxyHops)
	cfg.Port = c.port()
	cfg.RateLimitPerMinute = c.rateLimitPerMinute()
}

func (c *checker) trustedProxyHops() int {
	hops := c.getenv("TRUSTED_PROXY_HOPS")
	if !c.required("TRUSTED_PROXY_HOPS", hops) {
		return 0
	}
	n, err := strconv.Atoi(hops)
	if err != nil || n < 0 {
		c.problem("TRUSTED_PROXY_HOPS", "must be a whole number, 0 or more")
	}
	return n
}

// trustedRelay reads TRUSTED_RELAY_CIDRS and TRUSTED_RELAY_HOPS: both or
// neither, and only with TRUSTED_PROXY_HOPS above 0, since the relay is found
// at that position.
func (c *checker) trustedRelay(proxyHops int) ([]netip.Prefix, int) {
	cidrs, hops := c.getenv("TRUSTED_RELAY_CIDRS"), c.getenv("TRUSTED_RELAY_HOPS")
	if cidrs == "" && hops == "" {
		return nil, 0
	}
	if cidrs == "" {
		c.problem("TRUSTED_RELAY_CIDRS", "is required with TRUSTED_RELAY_HOPS")
		return nil, 0
	}
	relays := c.relayPrefixes(cidrs)
	if proxyHops < 1 {
		c.problem("TRUSTED_RELAY_CIDRS", "needs TRUSTED_PROXY_HOPS of 1 or more")
	}
	if !c.required("TRUSTED_RELAY_HOPS", hops) {
		return relays, 0
	}
	n, err := strconv.Atoi(hops)
	if err != nil || n < 1 {
		c.problem("TRUSTED_RELAY_HOPS", "must be a whole number, 1 or more")
	}
	return relays, n
}

func (c *checker) relayPrefixes(list string) []netip.Prefix {
	var relays []netip.Prefix
	for _, s := range strings.Split(list, ",") {
		p, err := netip.ParsePrefix(strings.TrimSpace(s))
		if err != nil || p != p.Masked() {
			c.problem("TRUSTED_RELAY_CIDRS", "must be comma-separated ranges like 74.220.48.0/24")
			return nil
		}
		relays = append(relays, p)
	}
	return relays
}

func (c *checker) port() string {
	p := c.getenv("PORT")
	if p == "" {
		p = "8080"
	}
	if n, err := strconv.Atoi(p); !isValidPort(n, err) {
		c.problem("PORT", "must be a port number")
	}
	return p
}

func (c *checker) rateLimitPerMinute() int {
	const maxRateLimitPerMinute = 1_000_000
	v := c.getenv("RATE_LIMIT_PER_MINUTE")
	if v == "" {
		return 60
	}
	n, err := strconv.Atoi(v)
	if err != nil {
		c.problem("RATE_LIMIT_PER_MINUTE", "must be a whole number between 1 and %d", maxRateLimitPerMinute)
		return n
	}
	if n < 1 || n > maxRateLimitPerMinute {
		c.problem("RATE_LIMIT_PER_MINUTE", "must be a whole number between 1 and %d", maxRateLimitPerMinute)
	}
	return n
}

func (c *checker) loadOAuth(cfg *Config) {
	cfg.GoogleClientID = c.getenv("GOOGLE_CLIENT_ID")
	c.required("GOOGLE_CLIENT_ID", cfg.GoogleClientID)
	cfg.GoogleClientSecret = c.getenv("GOOGLE_CLIENT_SECRET")
	c.required("GOOGLE_CLIENT_SECRET", cfg.GoogleClientSecret)
	if c.required("OAUTH_STATE_SECRET", c.getenv("OAUTH_STATE_SECRET")) {
		cfg.OAuthStateSecret = c.secret32("OAUTH_STATE_SECRET")
	}
	cfg.OAuthCallbackURL = c.getenv("OAUTH_CALLBACK_URL")
	if !c.required("OAUTH_CALLBACK_URL", cfg.OAuthCallbackURL) {
		return
	}
	if _, ok := parseHTTPURL(cfg.OAuthCallbackURL); !ok {
		c.problem("OAUTH_CALLBACK_URL", "must be an absolute http(s) URL")
	}
}

func (c *checker) loadStorage(cfg *Config) {
	cfg.R2PublicBaseURL = c.getenv("R2_PUBLIC_BASE_URL")
	if !c.required("R2_PUBLIC_BASE_URL", cfg.R2PublicBaseURL) {
		return
	}
	u, ok := parseHTTPURL(cfg.R2PublicBaseURL)
	if !ok || !isBaseHTTPURL(u) {
		c.problem("R2_PUBLIC_BASE_URL", "must be an absolute http(s) URL with no query or fragment")
	}
}

func (c *checker) checkProduction(cfg *Config, keys keySecrets) {
	// A mock provider would hand out keys for free.
	if cfg.PaymentProvider == "mock" {
		c.problem("PAYMENT_PROVIDER", "mock is not allowed in production")
	}
	c.productionBasics(cfg.DatabaseURL, keys)
	c.checkProductionExamples(cfg)
	if u, ok := parseHTTPURL(cfg.FrontendOrigin); ok && u.Scheme != "https" {
		c.problem("FRONTEND_ORIGIN", "must use https in production")
	}
	if u, ok := parseHTTPURL(cfg.OAuthCallbackURL); ok && u.Scheme != "https" {
		c.problem("OAUTH_CALLBACK_URL", "must use https in production")
	}
	if isValidNonHTTPSBaseURL(cfg.R2PublicBaseURL) {
		c.problem("R2_PUBLIC_BASE_URL", "must use https in production")
	}
}

func (c *checker) checkProductionExamples(cfg *Config) {
	if isRepeatedByte(cfg.OAuthStateSecret) {
		c.problem("OAUTH_STATE_SECRET", "looks like the example value; generate a real one in production")
	}
	if cfg.PaymentWebhookSecret == "dev-only-mock-webhook-secret" {
		c.problem("PAYMENT_WEBHOOK_SECRET", "looks like the example value; generate a real one in production")
	}
	if cfg.GoogleClientID == "dev-client-id" {
		c.problem("GOOGLE_CLIENT_ID", "looks like the example value; set a real OAuth client in production")
	}
	if cfg.GoogleClientSecret == "dev-client-secret" {
		c.problem("GOOGLE_CLIENT_SECRET", "looks like the example value; set a real OAuth client in production")
	}
}

func isValidNonHTTPSBaseURL(raw string) bool {
	u, ok := parseHTTPURL(raw)
	if !ok || !isBaseHTTPURL(u) {
		return false
	}
	return u.Scheme != "https"
}

func (c *checker) appEnv() string {
	v := c.getenv("APP_ENV")
	if c.required("APP_ENV", v) && !slices.Contains([]string{EnvDev, EnvTest, EnvProduction}, v) {
		c.problem("APP_ENV", "must be dev, test or production")
	}
	return v
}

func (c *checker) databaseURL() string {
	v := c.getenv("DATABASE_URL")
	if !c.required("DATABASE_URL", v) {
		return v
	}
	if _, err := pgconn.ParseConfig(v); err != nil {
		c.problem("DATABASE_URL", "is not a valid connection string") // the parse error may echo it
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
	if isRepeatedByte(keys.previous) {
		c.problem("KEY_ENCRYPTION_SECRET_PREVIOUS", "looks like the example value; generate a real one in production")
	}
}

// isStripeTestKey reports whether key is a Stripe test-mode secret or
// restricted key; the MVP never takes real payments.
func isStripeTestKey(key string) bool {
	return (strings.HasPrefix(key, "sk_test_") && len(key) > len("sk_test_")) ||
		(strings.HasPrefix(key, "rk_test_") && len(key) > len("rk_test_"))
}

func isValidPort(p int, err error) bool {
	if err != nil {
		return false
	}
	return p >= 1 && p <= 65535
}

func parseHTTPURL(s string) (*url.URL, bool) {
	u, err := url.Parse(s)
	if err != nil {
		return nil, false
	}
	if u.Host == "" || u.User != nil {
		return nil, false
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return nil, false
	}
	return u, true
}

// isBaseHTTPURL reports whether u is an absolute http(s) URL that a path can be appended to.
func isBaseHTTPURL(u *url.URL) bool {
	if u.RawQuery != "" || u.ForceQuery {
		return false
	}
	return u.Fragment == ""
}

func isOriginURL(u *url.URL) bool {
	if u.Path != "" || u.RawQuery != "" {
		return false
	}
	return u.Fragment == ""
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
func (c *checker) secret32(name string) []byte {
	v := c.getenv(name)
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

func (k keySecrets) applyTo(cfg *Config) {
	cfg.KeyEncryptionSecret = k.encryption
	cfg.KeyEncryptionVersion = k.version
	cfg.KeyEncryptionSecretPrevious = k.previous
	cfg.KeyHashSecret = k.hash
}

// keySecrets reads the key secrets (edge case 6.3: fail fast). Problems name
// the variable, never its value.
func (c *checker) keySecrets() keySecrets {
	var k keySecrets
	if c.required("KEY_ENCRYPTION_SECRET", c.getenv("KEY_ENCRYPTION_SECRET")) {
		k.encryption = c.secret32("KEY_ENCRYPTION_SECRET")
	}
	if c.required("KEY_HASH_SECRET", c.getenv("KEY_HASH_SECRET")) {
		k.hash = c.secret32("KEY_HASH_SECRET")
	}
	if k.encryption != nil && bytes.Equal(k.encryption, k.hash) {
		c.problem("KEY_HASH_SECRET", "must differ from KEY_ENCRYPTION_SECRET")
	}
	k.version = c.keyVersion()
	k.previous = c.previousKeySecret(k.version)
	return k
}

func (c *checker) keyVersion() byte {
	v := c.getenv("KEY_ENCRYPTION_VERSION")
	if !c.required("KEY_ENCRYPTION_VERSION", v) {
		return 0
	}
	n, err := strconv.Atoi(v)
	if err != nil || n < 1 {
		c.problem("KEY_ENCRYPTION_VERSION", "must be a whole number from 1 to 255")
		return 0
	}
	if n > 255 {
		c.problem("KEY_ENCRYPTION_VERSION", "must be a whole number from 1 to 255")
		return 0
	}
	return byte(n)
}

func (c *checker) previousKeySecret(version byte) []byte {
	if c.getenv("KEY_ENCRYPTION_SECRET_PREVIOUS") == "" {
		return nil
	}
	prev := c.secret32("KEY_ENCRYPTION_SECRET_PREVIOUS")
	if version == 1 {
		c.problem("KEY_ENCRYPTION_SECRET_PREVIOUS", "needs KEY_ENCRYPTION_VERSION 2 or more (it decrypts the version before)")
	}
	return prev
}

// isRepeatedByte reports whether b is one byte repeated, like the fake dev
// secrets in .env.example. A random 32-byte secret never is.
func isRepeatedByte(b []byte) bool {
	return len(b) > 0 && bytes.Count(b, b[:1]) == len(b)
}
