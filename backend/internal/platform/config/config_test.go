package config_test

import (
	"bytes"
	"net/netip"
	"reflect"
	"strings"
	"testing"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/config"
)

func validEnv() map[string]string {
	return map[string]string{
		"APP_ENV":            "dev",
		"DATABASE_URL":       "postgres://eneba:eneba@localhost:5432/eneba?sslmode=disable",
		"FRONTEND_ORIGIN":    "http://localhost:5173",
		"PAYMENT_PROVIDER":   "mock",
		"TRUSTED_PROXY_HOPS": "0",
		// Any random string with the mock, which signs with it too.
		"PAYMENT_WEBHOOK_SECRET": "whsec_dev_example",
		// Test-only secrets: 32 bytes of 0x01 and 0x02.
		"KEY_ENCRYPTION_SECRET":  "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE=",
		"KEY_ENCRYPTION_VERSION": "1",
		"KEY_HASH_SECRET":        "AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI=",
		// Google sign-in; the state secret is 32 bytes of 0x03.
		"GOOGLE_CLIENT_ID":     "dev-client-id",
		"GOOGLE_CLIENT_SECRET": "dev-client-secret",
		"OAUTH_STATE_SECRET":   "AwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwM=",
		"OAUTH_CALLBACK_URL":   "http://localhost:5173/api/auth/google/callback",
		"R2_PUBLIC_BASE_URL":   "http://localhost:9000/covers",
	}
}

func repeat(b byte) []byte { return bytes.Repeat([]byte{b}, 32) }

func getenv(m map[string]string) func(string) string {
	return func(k string) string { return m[k] }
}

func TestLoad_Valid(t *testing.T) {
	t.Parallel()
	cfg, err := config.Load(getenv(validEnv()))
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	want := config.Config{
		AppEnv:               "dev",
		DatabaseURL:          "postgres://eneba:eneba@localhost:5432/eneba?sslmode=disable",
		FrontendOrigin:       "http://localhost:5173",
		PaymentProvider:      "mock",
		PaymentWebhookSecret: "whsec_dev_example",
		TrustedProxyHops:     0,
		Port:                 "8080",
		RateLimitPerMinute:   60,
		KeyEncryptionSecret:  repeat(1),
		KeyEncryptionVersion: 1,
		KeyHashSecret:        repeat(2),
		GoogleClientID:       "dev-client-id",
		GoogleClientSecret:   "dev-client-secret",
		OAuthStateSecret:     repeat(3),
		OAuthCallbackURL:     "http://localhost:5173/api/auth/google/callback",
		R2PublicBaseURL:      "http://localhost:9000/covers",
	}
	if !reflect.DeepEqual(cfg, want) {
		t.Errorf("Load() = %+v, want %+v", cfg, want)
	}
}

func TestLoad_TrustedRelay(t *testing.T) {
	t.Parallel()
	env := validEnv()
	env["TRUSTED_PROXY_HOPS"] = "3"
	env["TRUSTED_RELAY_CIDRS"] = "74.220.48.0/24, 74.220.56.0/24"
	env["TRUSTED_RELAY_HOPS"] = "3"
	cfg, err := config.Load(getenv(env))
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	want := []netip.Prefix{netip.MustParsePrefix("74.220.48.0/24"), netip.MustParsePrefix("74.220.56.0/24")}
	if !reflect.DeepEqual(cfg.TrustedRelays, want) || cfg.TrustedRelayHops != 3 || cfg.TrustedProxyHops != 3 {
		t.Errorf("relay = %v, %d hops (proxy hops %d); want %v, 3 (3)", cfg.TrustedRelays, cfg.TrustedRelayHops, cfg.TrustedProxyHops, want)
	}
}

func TestLoad_PortOverride(t *testing.T) {
	t.Parallel()
	env := validEnv()
	env["PORT"] = "9000"
	cfg, err := config.Load(getenv(env))
	if err != nil || cfg.Port != "9000" {
		t.Fatalf("Load() = %+v, %v; want port 9000", cfg, err)
	}
}

func TestLoad_RateLimitOverride(t *testing.T) {
	t.Parallel()
	env := validEnv()
	env["RATE_LIMIT_PER_MINUTE"] = "120"
	cfg, err := config.Load(getenv(env))
	if err != nil || cfg.RateLimitPerMinute != 120 {
		t.Fatalf("Load() = %+v, %v; want 120 per minute", cfg, err)
	}
}

func TestLoad_PreviousKeySecret(t *testing.T) {
	t.Parallel()
	env := validEnv()
	env["KEY_ENCRYPTION_VERSION"] = "2"
	env["KEY_ENCRYPTION_SECRET_PREVIOUS"] = "AwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwM="
	cfg, err := config.Load(getenv(env))
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if cfg.KeyEncryptionVersion != 2 || !bytes.Equal(cfg.KeyEncryptionSecretPrevious, repeat(3)) {
		t.Fatalf("Load() = %+v; want version 2 and the previous secret", cfg)
	}
}

type rejectCase struct {
	name    string
	change  map[string]string
	wantErr []string // every variable the error must name
}

func runRejectCases(t *testing.T, cases []rejectCase) {
	t.Helper()
	for _, tt := range cases {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			assertRejectedConfig(t, tt)
		})
	}
}

func assertRejectedConfig(t *testing.T, tc rejectCase) {
	t.Helper()
	env := validEnv()
	for k, v := range tc.change {
		env[k] = v
	}
	_, err := config.Load(getenv(env))
	if err == nil {
		t.Fatal("Load() succeeded, want an error")
	}
	for _, w := range tc.wantErr {
		if !strings.Contains(err.Error(), w) {
			t.Errorf("error %q does not mention %q", err, w)
		}
	}
}

func TestLoad_RejectsCoreAndNetwork(t *testing.T) {
	t.Parallel()
	runRejectCases(t, []rejectCase{
		{name: "missing APP_ENV", change: map[string]string{"APP_ENV": ""}, wantErr: []string{"APP_ENV"}},
		{name: "missing DATABASE_URL", change: map[string]string{"DATABASE_URL": ""}, wantErr: []string{"DATABASE_URL"}},
		{name: "missing FRONTEND_ORIGIN", change: map[string]string{"FRONTEND_ORIGIN": ""}, wantErr: []string{"FRONTEND_ORIGIN"}},
		{name: "missing PAYMENT_PROVIDER", change: map[string]string{"PAYMENT_PROVIDER": ""}, wantErr: []string{"PAYMENT_PROVIDER"}},
		{name: "missing PAYMENT_WEBHOOK_SECRET", change: map[string]string{"PAYMENT_WEBHOOK_SECRET": ""}, wantErr: []string{"PAYMENT_WEBHOOK_SECRET"}},
		{name: "stripe without STRIPE_SECRET_KEY", change: map[string]string{"PAYMENT_PROVIDER": "stripe"}, wantErr: []string{"STRIPE_SECRET_KEY"}},
		{
			name:    "a live Stripe key (test mode only in the MVP)",
			change:  map[string]string{"PAYMENT_PROVIDER": "stripe", "STRIPE_SECRET_KEY": "sk_live_abc"},
			wantErr: []string{"STRIPE_SECRET_KEY", "test-mode"},
		},
		{name: "missing TRUSTED_PROXY_HOPS", change: map[string]string{"TRUSTED_PROXY_HOPS": ""}, wantErr: []string{"TRUSTED_PROXY_HOPS"}},
		{
			name:    "every missing variable is listed at once",
			change:  map[string]string{"APP_ENV": "", "DATABASE_URL": "", "FRONTEND_ORIGIN": ""},
			wantErr: []string{"APP_ENV", "DATABASE_URL", "FRONTEND_ORIGIN"},
		},
		{name: "unknown APP_ENV", change: map[string]string{"APP_ENV": "staging"}, wantErr: []string{"APP_ENV"}},
		{name: "unknown PAYMENT_PROVIDER", change: map[string]string{"PAYMENT_PROVIDER": "paypal"}, wantErr: []string{"PAYMENT_PROVIDER"}},
		{name: "negative TRUSTED_PROXY_HOPS", change: map[string]string{"TRUSTED_PROXY_HOPS": "-1"}, wantErr: []string{"TRUSTED_PROXY_HOPS"}},
		{name: "non-numeric TRUSTED_PROXY_HOPS", change: map[string]string{"TRUSTED_PROXY_HOPS": "two"}, wantErr: []string{"TRUSTED_PROXY_HOPS"}},
		{name: "relay range that is not a CIDR", change: map[string]string{"TRUSTED_PROXY_HOPS": "3", "TRUSTED_RELAY_CIDRS": "74.220.48.2", "TRUSTED_RELAY_HOPS": "3"}, wantErr: []string{"TRUSTED_RELAY_CIDRS"}},
		{name: "relay range with host bits", change: map[string]string{"TRUSTED_PROXY_HOPS": "3", "TRUSTED_RELAY_CIDRS": "74.220.48.2/24", "TRUSTED_RELAY_HOPS": "3"}, wantErr: []string{"TRUSTED_RELAY_CIDRS"}},
		{name: "relay range without TRUSTED_RELAY_HOPS", change: map[string]string{"TRUSTED_PROXY_HOPS": "3", "TRUSTED_RELAY_CIDRS": "74.220.48.0/24"}, wantErr: []string{"TRUSTED_RELAY_HOPS"}},
		{name: "TRUSTED_RELAY_HOPS without a range", change: map[string]string{"TRUSTED_PROXY_HOPS": "3", "TRUSTED_RELAY_HOPS": "3"}, wantErr: []string{"TRUSTED_RELAY_CIDRS"}},
		{name: "zero TRUSTED_RELAY_HOPS", change: map[string]string{"TRUSTED_PROXY_HOPS": "3", "TRUSTED_RELAY_CIDRS": "74.220.48.0/24", "TRUSTED_RELAY_HOPS": "0"}, wantErr: []string{"TRUSTED_RELAY_HOPS"}},
		{name: "relay with no proxy hops", change: map[string]string{"TRUSTED_RELAY_CIDRS": "74.220.48.0/24", "TRUSTED_RELAY_HOPS": "3"}, wantErr: []string{"TRUSTED_RELAY_CIDRS", "TRUSTED_PROXY_HOPS"}},
		{name: "FRONTEND_ORIGIN with a path", change: map[string]string{"FRONTEND_ORIGIN": "http://localhost:5173/app"}, wantErr: []string{"FRONTEND_ORIGIN"}},
		{name: "bad PORT", change: map[string]string{"PORT": "eighty"}, wantErr: []string{"PORT"}},
		{name: "zero RATE_LIMIT_PER_MINUTE", change: map[string]string{"RATE_LIMIT_PER_MINUTE": "0"}, wantErr: []string{"RATE_LIMIT_PER_MINUTE"}},
		{name: "excessive RATE_LIMIT_PER_MINUTE", change: map[string]string{"RATE_LIMIT_PER_MINUTE": "70000000000"}, wantErr: []string{"RATE_LIMIT_PER_MINUTE"}},
		{name: "bare stripe key prefix", change: map[string]string{"PAYMENT_PROVIDER": "stripe", "STRIPE_SECRET_KEY": "sk_test_"}, wantErr: []string{"STRIPE_SECRET_KEY"}},
		{name: "non-numeric RATE_LIMIT_PER_MINUTE", change: map[string]string{"RATE_LIMIT_PER_MINUTE": "lots"}, wantErr: []string{"RATE_LIMIT_PER_MINUTE"}},
	})
}

func TestLoad_RejectsSecretsAndURLs(t *testing.T) {
	t.Parallel()
	runRejectCases(t, []rejectCase{
		// Key secrets (edge case 6.3: fail fast).
		{name: "missing KEY_ENCRYPTION_SECRET", change: map[string]string{"KEY_ENCRYPTION_SECRET": ""}, wantErr: []string{"KEY_ENCRYPTION_SECRET"}},
		{name: "missing KEY_ENCRYPTION_VERSION", change: map[string]string{"KEY_ENCRYPTION_VERSION": ""}, wantErr: []string{"KEY_ENCRYPTION_VERSION"}},
		{name: "missing KEY_HASH_SECRET", change: map[string]string{"KEY_HASH_SECRET": ""}, wantErr: []string{"KEY_HASH_SECRET"}},
		{name: "key secret not base64", change: map[string]string{"KEY_ENCRYPTION_SECRET": "not base64!"}, wantErr: []string{"KEY_ENCRYPTION_SECRET", "base64"}},
		{name: "key secret too short", change: map[string]string{"KEY_ENCRYPTION_SECRET": "AQEBAQEBAQEBAQEBAQEBAQ=="}, wantErr: []string{"KEY_ENCRYPTION_SECRET", "32 bytes"}},
		{name: "hash secret too short", change: map[string]string{"KEY_HASH_SECRET": "AQEBAQEBAQEBAQEBAQEBAQ=="}, wantErr: []string{"KEY_HASH_SECRET", "32 bytes"}},
		{name: "hash secret equals key secret", change: map[string]string{"KEY_HASH_SECRET": "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE="}, wantErr: []string{"KEY_HASH_SECRET", "differ"}},
		{name: "version 0", change: map[string]string{"KEY_ENCRYPTION_VERSION": "0"}, wantErr: []string{"KEY_ENCRYPTION_VERSION"}},
		{name: "version 256", change: map[string]string{"KEY_ENCRYPTION_VERSION": "256"}, wantErr: []string{"KEY_ENCRYPTION_VERSION"}},
		{name: "previous secret at version 1", change: map[string]string{"KEY_ENCRYPTION_SECRET_PREVIOUS": "AwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwM="}, wantErr: []string{"KEY_ENCRYPTION_SECRET_PREVIOUS"}},
		{name: "previous secret too short", change: map[string]string{"KEY_ENCRYPTION_VERSION": "2", "KEY_ENCRYPTION_SECRET_PREVIOUS": "AQEBAQEBAQEBAQEBAQEBAQ=="}, wantErr: []string{"KEY_ENCRYPTION_SECRET_PREVIOUS"}},
		// Google sign-in (api-conventions.md §4).
		{name: "missing GOOGLE_CLIENT_ID", change: map[string]string{"GOOGLE_CLIENT_ID": ""}, wantErr: []string{"GOOGLE_CLIENT_ID"}},
		{name: "missing GOOGLE_CLIENT_SECRET", change: map[string]string{"GOOGLE_CLIENT_SECRET": ""}, wantErr: []string{"GOOGLE_CLIENT_SECRET"}},
		{name: "missing OAUTH_STATE_SECRET", change: map[string]string{"OAUTH_STATE_SECRET": ""}, wantErr: []string{"OAUTH_STATE_SECRET"}},
		{name: "state secret too short", change: map[string]string{"OAUTH_STATE_SECRET": "AQEBAQEBAQEBAQEBAQEBAQ=="}, wantErr: []string{"OAUTH_STATE_SECRET", "32 bytes"}},
		{name: "missing OAUTH_CALLBACK_URL", change: map[string]string{"OAUTH_CALLBACK_URL": ""}, wantErr: []string{"OAUTH_CALLBACK_URL"}},
		{name: "relative OAUTH_CALLBACK_URL", change: map[string]string{"OAUTH_CALLBACK_URL": "/api/auth/google/callback"}, wantErr: []string{"OAUTH_CALLBACK_URL"}},
		// Cover images (operations.md §1).
		{name: "missing R2_PUBLIC_BASE_URL", change: map[string]string{"R2_PUBLIC_BASE_URL": ""}, wantErr: []string{"R2_PUBLIC_BASE_URL"}},
		{name: "relative R2_PUBLIC_BASE_URL", change: map[string]string{"R2_PUBLIC_BASE_URL": "covers"}, wantErr: []string{"R2_PUBLIC_BASE_URL"}},
		{name: "R2_PUBLIC_BASE_URL with a query", change: map[string]string{"R2_PUBLIC_BASE_URL": "https://cdn.example/?x=1"}, wantErr: []string{"R2_PUBLIC_BASE_URL"}},
	})
}

func TestLoad_RejectsProductionViolations(t *testing.T) {
	t.Parallel()
	runRejectCases(t, []rejectCase{
		{
			name: "plain-http callback in production",
			change: map[string]string{"APP_ENV": "production", "PAYMENT_PROVIDER": "stripe", "DATABASE_URL": "postgres://u:p@db/x?sslmode=require",
				"OAUTH_CALLBACK_URL": "http://eneba.example/api/auth/google/callback"},
			wantErr: []string{"OAUTH_CALLBACK_URL", "https"},
		},
		{
			name:    "the example state secret in production",
			change:  map[string]string{"APP_ENV": "production", "PAYMENT_PROVIDER": "stripe", "DATABASE_URL": "postgres://u:p@db/x?sslmode=require"},
			wantErr: []string{"OAUTH_STATE_SECRET", "example"},
		},
		{
			name: "plain-http cover URL in production",
			change: map[string]string{"APP_ENV": "production", "PAYMENT_PROVIDER": "stripe", "DATABASE_URL": "postgres://u:p@db/x?sslmode=require",
				"R2_PUBLIC_BASE_URL": "http://cdn.example"},
			wantErr: []string{"R2_PUBLIC_BASE_URL", "https"},
		},
		// Production guards (edge case 6.3, operations.md §1).
		{
			name:    "mock payments in production",
			change:  map[string]string{"APP_ENV": "production", "PAYMENT_PROVIDER": "mock", "DATABASE_URL": "postgres://u:p@db/x?sslmode=require"},
			wantErr: []string{"PAYMENT_PROVIDER"},
		},
		{
			name:    "database without TLS in production",
			change:  map[string]string{"APP_ENV": "production", "PAYMENT_PROVIDER": "stripe", "DATABASE_URL": "postgres://u:p@db/x?sslmode=disable"},
			wantErr: []string{"DATABASE_URL", "sslmode"},
		},
		{
			name:    "database with no sslmode in production",
			change:  map[string]string{"APP_ENV": "production", "PAYMENT_PROVIDER": "stripe", "DATABASE_URL": "postgres://u:p@db/x"},
			wantErr: []string{"DATABASE_URL"},
		},
		{
			name:    "the example key secrets in production",
			change:  map[string]string{"APP_ENV": "production", "PAYMENT_PROVIDER": "stripe", "DATABASE_URL": "postgres://u:p@db/x?sslmode=require"},
			wantErr: []string{"KEY_ENCRYPTION_SECRET", "KEY_HASH_SECRET", "example"},
		},
		{
			name:    "sslmode=prefer in production",
			change:  map[string]string{"APP_ENV": "production", "PAYMENT_PROVIDER": "stripe", "DATABASE_URL": "postgres://u:p@db/x?sslmode=prefer"},
			wantErr: []string{"DATABASE_URL"},
		},
		{
			name: "plain-http FRONTEND_ORIGIN in production",
			change: map[string]string{"APP_ENV": "production", "PAYMENT_PROVIDER": "stripe", "DATABASE_URL": "postgres://u:p@db/x?sslmode=require",
				"FRONTEND_ORIGIN": "http://eneba.example"},
			wantErr: []string{"FRONTEND_ORIGIN", "https"},
		},
		{
			name: "example webhook secret in production",
			change: map[string]string{"APP_ENV": "production", "PAYMENT_PROVIDER": "stripe", "DATABASE_URL": "postgres://u:p@db/x?sslmode=require",
				"PAYMENT_WEBHOOK_SECRET": "dev-only-mock-webhook-secret"},
			wantErr: []string{"PAYMENT_WEBHOOK_SECRET", "example"},
		},
		{
			name: "example google credentials in production",
			change: map[string]string{"APP_ENV": "production", "PAYMENT_PROVIDER": "stripe", "DATABASE_URL": "postgres://u:p@db/x?sslmode=require",
				"GOOGLE_CLIENT_ID": "dev-client-id", "GOOGLE_CLIENT_SECRET": "dev-client-secret"},
			wantErr: []string{"GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "example"},
		},
		{
			name: "repeated-byte previous key secret in production",
			change: map[string]string{"APP_ENV": "production", "PAYMENT_PROVIDER": "stripe", "DATABASE_URL": "postgres://u:p@db/x?sslmode=require",
				"KEY_ENCRYPTION_VERSION": "2", "KEY_ENCRYPTION_SECRET_PREVIOUS": "AwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwM="},
			wantErr: []string{"KEY_ENCRYPTION_SECRET_PREVIOUS", "example"},
		},
	})
}

func TestLoad_ProductionAccepted(t *testing.T) {
	t.Parallel()
	for _, mode := range []string{"require", "verify-ca", "verify-full"} {
		env := validEnv()
		env["APP_ENV"] = "production"
		env["PAYMENT_PROVIDER"] = "stripe"
		env["STRIPE_SECRET_KEY"] = "sk_test_abc"
		env["FRONTEND_ORIGIN"] = "https://eneba.example"
		env["DATABASE_URL"] = "postgres://u:p@db/x?sslmode=" + mode
		env["KEY_ENCRYPTION_SECRET"] = "q83vASNFZ4mrze8BI0VniavN7wEjRWeJq83vASNFZ4k=" // not one repeated byte
		env["KEY_HASH_SECRET"] = "ESIzRFVmd4iZqrvM3e7/ABEiM0RVZneImaq7zN3u/wA="
		env["GOOGLE_CLIENT_ID"] = "prod-client-id"
		env["GOOGLE_CLIENT_SECRET"] = "prod-client-secret"
		env["OAUTH_STATE_SECRET"] = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="
		env["OAUTH_CALLBACK_URL"] = "https://eneba.example/api/auth/google/callback"
		env["R2_PUBLIC_BASE_URL"] = "https://pub-0123.r2.dev"
		if _, err := config.Load(getenv(env)); err != nil {
			t.Errorf("sslmode=%s: Load() error = %v", mode, err)
		}
	}
}

// The error must never echo the database password.
func TestLoad_ErrorHidesSecrets(t *testing.T) {
	t.Parallel()
	env := validEnv()
	env["APP_ENV"] = "production"
	env["PAYMENT_PROVIDER"] = "stripe"
	env["DATABASE_URL"] = "postgres://u:supersecret@db/x?sslmode=disable"
	env["KEY_ENCRYPTION_SECRET"] = "c3VwZXJzZWNyZXRrZXk="    // base64, but the wrong length
	env["KEY_HASH_SECRET"] = "supersecret!"                  // not base64
	env["OAUTH_STATE_SECRET"] = "supersecret?"               // not base64
	env["GOOGLE_CLIENT_SECRET"] = "googlesecret"             // valid, never echoed
	env["STRIPE_SECRET_KEY"] = "not-a-test-key-stripesecret" // refused, never echoed
	env["PAYMENT_WEBHOOK_SECRET"] = "whsec_hooksecret"       // valid, never echoed
	env["OAUTH_CALLBACK_URL"] = "not a url"
	_, err := config.Load(getenv(env))
	if err == nil {
		t.Fatal("Load() succeeded, want an error")
	}
	for _, secret := range []string{"supersecret", "c3VwZXJz", "googlesecret", "stripesecret", "hooksecret"} {
		if strings.Contains(err.Error(), secret) {
			t.Fatalf("error %q leaked secret %q", err, secret)
		}
	}
}

func TestLoad_StripeKeys(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name string
		key  string
	}{
		{name: "secret test key", key: "sk_test_abc"},
		{name: "restricted test key", key: "rk_test_abc"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			env := validEnv()
			env["PAYMENT_PROVIDER"] = "stripe"
			env["STRIPE_SECRET_KEY"] = tt.key
			cfg, err := config.Load(getenv(env))
			if err != nil {
				t.Fatalf("Load() error = %v", err)
			}
			if cfg.StripeSecretKey != tt.key {
				t.Errorf("StripeSecretKey = %q, want %q", cfg.StripeSecretKey, tt.key)
			}
		})
	}
}
