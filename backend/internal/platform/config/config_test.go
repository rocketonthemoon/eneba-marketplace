package config_test

import (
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
	}
}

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
		AppEnv:             "dev",
		DatabaseURL:        "postgres://eneba:eneba@localhost:5432/eneba?sslmode=disable",
		FrontendOrigin:     "http://localhost:5173",
		PaymentProvider:    "mock",
		TrustedProxyHops:   0,
		Port:               "8080",
		RateLimitPerMinute: 60,
	}
	if cfg != want {
		t.Errorf("Load() = %+v, want %+v", cfg, want)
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

func TestLoad_Rejects(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name    string
		change  map[string]string
		wantErr []string // every variable the error must name
	}{
		{name: "missing APP_ENV", change: map[string]string{"APP_ENV": ""}, wantErr: []string{"APP_ENV"}},
		{name: "missing DATABASE_URL", change: map[string]string{"DATABASE_URL": ""}, wantErr: []string{"DATABASE_URL"}},
		{name: "missing FRONTEND_ORIGIN", change: map[string]string{"FRONTEND_ORIGIN": ""}, wantErr: []string{"FRONTEND_ORIGIN"}},
		{name: "missing PAYMENT_PROVIDER", change: map[string]string{"PAYMENT_PROVIDER": ""}, wantErr: []string{"PAYMENT_PROVIDER"}},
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
		{name: "FRONTEND_ORIGIN with a path", change: map[string]string{"FRONTEND_ORIGIN": "http://localhost:5173/app"}, wantErr: []string{"FRONTEND_ORIGIN"}},
		{name: "bad PORT", change: map[string]string{"PORT": "eighty"}, wantErr: []string{"PORT"}},
		{name: "zero RATE_LIMIT_PER_MINUTE", change: map[string]string{"RATE_LIMIT_PER_MINUTE": "0"}, wantErr: []string{"RATE_LIMIT_PER_MINUTE"}},
		{name: "non-numeric RATE_LIMIT_PER_MINUTE", change: map[string]string{"RATE_LIMIT_PER_MINUTE": "lots"}, wantErr: []string{"RATE_LIMIT_PER_MINUTE"}},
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
			name:    "sslmode=prefer in production",
			change:  map[string]string{"APP_ENV": "production", "PAYMENT_PROVIDER": "stripe", "DATABASE_URL": "postgres://u:p@db/x?sslmode=prefer"},
			wantErr: []string{"DATABASE_URL"},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			env := validEnv()
			for k, v := range tt.change {
				env[k] = v
			}
			_, err := config.Load(getenv(env))
			if err == nil {
				t.Fatal("Load() succeeded, want an error")
			}
			for _, w := range tt.wantErr {
				if !strings.Contains(err.Error(), w) {
					t.Errorf("error %q does not mention %q", err, w)
				}
			}
		})
	}
}

func TestLoad_ProductionAccepted(t *testing.T) {
	t.Parallel()
	for _, mode := range []string{"require", "verify-ca", "verify-full"} {
		env := validEnv()
		env["APP_ENV"] = "production"
		env["PAYMENT_PROVIDER"] = "stripe"
		env["FRONTEND_ORIGIN"] = "https://eneba.example"
		env["DATABASE_URL"] = "postgres://u:p@db/x?sslmode=" + mode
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
	_, err := config.Load(getenv(env))
	if err == nil || strings.Contains(err.Error(), "supersecret") {
		t.Fatalf("error = %v; want an error without the password", err)
	}
}
