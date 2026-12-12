package config

import "regexp"

// Seed is the configuration of cmd/seed (US-7.3). It shares the API's rules
// for APP_ENV, DATABASE_URL and the key secrets, and adds R2 for covers.
type Seed struct {
	AppEnv                      string
	DatabaseURL                 string
	KeyEncryptionSecret         []byte
	KeyEncryptionVersion        byte
	KeyEncryptionSecretPrevious []byte
	KeyHashSecret               []byte
	R2                          R2 // zero when no R2 variable is set
}

// R2 holds the Cloudflare R2 bucket the seed uploads covers to.
type R2 struct {
	AccountID       string
	AccessKeyID     string
	SecretAccessKey string
	Bucket          string
}

// Enabled reports whether R2 is configured.
func (r R2) Enabled() bool { return r != R2{} }

var (
	r2AccountID = regexp.MustCompile(`^[0-9a-f]{32}$`)
	// S3 bucket rules, as R2 uses them: 3–63 lowercase letters, digits, hyphens.
	r2Bucket = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$`)
)

// LoadSeed reads and validates the seed's configuration. The R2 variables
// are set together or not at all; production requires them, because
// operations.md §4 re-seeds production. The error never includes a secret.
func LoadSeed(getenv func(string) string) (Seed, error) {
	var c checker
	cfg := Seed{
		AppEnv:      c.appEnv(getenv),
		DatabaseURL: c.databaseURL(getenv),
		R2: R2{
			AccountID:       getenv("R2_ACCOUNT_ID"),
			AccessKeyID:     getenv("R2_ACCESS_KEY_ID"),
			SecretAccessKey: getenv("R2_SECRET_ACCESS_KEY"),
			Bucket:          getenv("R2_BUCKET"),
		},
	}
	keys := c.keySecrets(getenv)
	cfg.KeyEncryptionSecret = keys.encryption
	cfg.KeyEncryptionVersion = keys.version
	cfg.KeyEncryptionSecretPrevious = keys.previous
	cfg.KeyHashSecret = keys.hash

	if cfg.R2.Enabled() || cfg.AppEnv == EnvProduction {
		// All four, or none outside production.
		c.required("R2_ACCOUNT_ID", cfg.R2.AccountID)
		c.required("R2_ACCESS_KEY_ID", cfg.R2.AccessKeyID)
		c.required("R2_SECRET_ACCESS_KEY", cfg.R2.SecretAccessKey)
		c.required("R2_BUCKET", cfg.R2.Bucket)
		// The account id becomes part of the host name, so it is checked.
		if cfg.R2.AccountID != "" && !r2AccountID.MatchString(cfg.R2.AccountID) {
			c.problem("R2_ACCOUNT_ID", "must be the 32-character hex account id")
		}
		if cfg.R2.Bucket != "" && !r2Bucket.MatchString(cfg.R2.Bucket) {
			c.problem("R2_BUCKET", "must be 3-63 lowercase letters, digits or hyphens")
		}
	}
	if cfg.AppEnv == EnvProduction {
		c.productionBasics(cfg.DatabaseURL, keys)
	}

	if err := c.err(); err != nil {
		return Seed{}, err
	}
	return cfg, nil
}
