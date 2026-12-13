package config_test

import (
	"reflect"
	"strings"
	"testing"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/config"
)

const testAccountID = "0123456789abcdef0123456789abcdef"

// seedEnv is what the seed needs: no FRONTEND_ORIGIN, PAYMENT_PROVIDER or
// TRUSTED_PROXY_HOPS, which only the API uses.
func seedEnv() map[string]string {
	return map[string]string{
		"APP_ENV":                "dev",
		"DATABASE_URL":           "postgres://eneba:eneba@localhost:5432/eneba?sslmode=disable",
		"KEY_ENCRYPTION_SECRET":  "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE=",
		"KEY_ENCRYPTION_VERSION": "1",
		"KEY_HASH_SECRET":        "AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI=",
	}
}

func withR2(env map[string]string) map[string]string {
	env["R2_ACCOUNT_ID"] = testAccountID
	env["R2_ACCESS_KEY_ID"] = "access-id"
	env["R2_SECRET_ACCESS_KEY"] = "r2-secret-value"
	env["R2_BUCKET"] = "eneba-covers"
	return env
}

func TestLoadSeed_WithoutR2InDev(t *testing.T) {
	t.Parallel()
	cfg, err := config.LoadSeed(getenv(seedEnv()))
	if err != nil {
		t.Fatalf("LoadSeed() error = %v", err)
	}
	want := config.Seed{
		AppEnv:               "dev",
		DatabaseURL:          "postgres://eneba:eneba@localhost:5432/eneba?sslmode=disable",
		KeyEncryptionSecret:  repeat(1),
		KeyEncryptionVersion: 1,
		KeyHashSecret:        repeat(2),
	}
	if !reflect.DeepEqual(cfg, want) {
		t.Errorf("LoadSeed() = %+v, want %+v", cfg, want)
	}
	if cfg.R2.Enabled() {
		t.Error("R2 is enabled without R2 variables")
	}
}

func TestLoadSeed_WithR2(t *testing.T) {
	t.Parallel()
	cfg, err := config.LoadSeed(getenv(withR2(seedEnv())))
	if err != nil {
		t.Fatalf("LoadSeed() error = %v", err)
	}
	want := config.R2{AccountID: testAccountID, AccessKeyID: "access-id", SecretAccessKey: "r2-secret-value", Bucket: "eneba-covers"}
	if cfg.R2 != want || !cfg.R2.Enabled() {
		t.Errorf("R2 = %+v, want %+v", cfg.R2, want)
	}
}

func TestLoadSeed_Rejects(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name    string
		change  func(map[string]string)
		wantVar string
	}{
		{"missing APP_ENV", func(e map[string]string) { delete(e, "APP_ENV") }, "APP_ENV"},
		{"missing DATABASE_URL", func(e map[string]string) { delete(e, "DATABASE_URL") }, "DATABASE_URL"},
		{"missing key secret", func(e map[string]string) { delete(e, "KEY_ENCRYPTION_SECRET") }, "KEY_ENCRYPTION_SECRET"},
		{"only some R2 variables", func(e map[string]string) {
			withR2(e)
			delete(e, "R2_BUCKET")
		}, "R2_BUCKET"},
		{"R2 account id not 32 hex characters", func(e map[string]string) {
			withR2(e)
			e["R2_ACCOUNT_ID"] = "evil.example/x"
		}, "R2_ACCOUNT_ID"},
		{"R2 bucket name invalid", func(e map[string]string) {
			withR2(e)
			e["R2_BUCKET"] = "Bad_Bucket"
		}, "R2_BUCKET"},
		{"production without R2", func(e map[string]string) {
			e["APP_ENV"] = "production"
			e["DATABASE_URL"] = "postgres://u:p@db.example/eneba?sslmode=require"
			e["KEY_ENCRYPTION_SECRET"] = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="
			e["KEY_HASH_SECRET"] = "ZmVkY2JhOTg3NjU0MzIxMGZlZGNiYTk4NzY1NDMyMTA="
		}, "R2_ACCOUNT_ID"},
		{"production with example key secrets", func(e map[string]string) {
			withR2(e)
			e["APP_ENV"] = "production"
			e["DATABASE_URL"] = "postgres://u:p@db.example/eneba?sslmode=require"
		}, "KEY_ENCRYPTION_SECRET"},
		{"production with example previous key secret", func(e map[string]string) {
			withR2(e)
			e["APP_ENV"] = "production"
			e["DATABASE_URL"] = "postgres://u:p@db.example/eneba?sslmode=require"
			e["KEY_ENCRYPTION_SECRET"] = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="
			e["KEY_HASH_SECRET"] = "ZmVkY2JhOTg3NjU0MzIxMGZlZGNiYTk4NzY1NDMyMTA="
			e["KEY_ENCRYPTION_VERSION"] = "2"
			e["KEY_ENCRYPTION_SECRET_PREVIOUS"] = "AwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwM="
		}, "KEY_ENCRYPTION_SECRET_PREVIOUS"},
		{"production without TLS", func(e map[string]string) {
			withR2(e)
			e["APP_ENV"] = "production"
		}, "DATABASE_URL"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			env := seedEnv()
			tt.change(env)
			_, err := config.LoadSeed(getenv(env))
			if err == nil {
				t.Fatal("LoadSeed() accepted a bad environment")
			}
			if !strings.Contains(err.Error(), tt.wantVar) {
				t.Errorf("error %q does not name %s", err, tt.wantVar)
			}
		})
	}
}

func TestLoadSeed_ProductionAccepted(t *testing.T) {
	t.Parallel()
	env := withR2(seedEnv())
	env["APP_ENV"] = "production"
	env["DATABASE_URL"] = "postgres://u:p@db.example/eneba?sslmode=require"
	env["KEY_ENCRYPTION_SECRET"] = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="
	env["KEY_HASH_SECRET"] = "ZmVkY2JhOTg3NjU0MzIxMGZlZGNiYTk4NzY1NDMyMTA="
	if _, err := config.LoadSeed(getenv(env)); err != nil {
		t.Fatalf("LoadSeed() error = %v", err)
	}
}

func TestLoadSeed_ErrorHidesSecrets(t *testing.T) {
	t.Parallel()
	env := withR2(seedEnv())
	env["R2_ACCOUNT_ID"] = "bad"
	env["KEY_HASH_SECRET"] = "not base64 !!"
	_, err := config.LoadSeed(getenv(env))
	if err == nil {
		t.Fatal("LoadSeed() accepted a bad environment")
	}
	for _, secret := range []string{"r2-secret-value", "not base64", "AQEBAQ"} {
		if strings.Contains(err.Error(), secret) {
			t.Errorf("error leaks %q: %v", secret, err)
		}
	}
}
