package main

import (
	"bytes"
	"context"
	"image/png"
	"io"
	"log/slog"
	"strconv"
	"strings"
	"sync"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	catalogapi "github.com/rocketonthemoon/eneba-marketplace/backend/internal/catalog"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/keyvault"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database/dbtest"
)

func TestMain(m *testing.M) { dbtest.Main(m) }

func discounted() int {
	n := 0
	for _, p := range catalog {
		if p.originalPriceCents > p.priceCents {
			n++
		}
	}
	return n
}

// Test-only secrets: 32 bytes of 0x01 and 0x02, as in .env.example.
var testEnv = map[string]string{
	"APP_ENV":                "test",
	"KEY_ENCRYPTION_SECRET":  "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE=",
	"KEY_ENCRYPTION_VERSION": "1",
	"KEY_HASH_SECRET":        "AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI=",
}

func testVault(t *testing.T) *keyvault.Vault {
	t.Helper()
	v, err := keyvault.New(keyvault.Config{
		Secret:     bytes.Repeat([]byte{1}, 32),
		Version:    1,
		HashSecret: bytes.Repeat([]byte{2}, 32),
	})
	if err != nil {
		t.Fatal(err)
	}
	return v
}

// memBucket stands in for R2.
type memBucket struct {
	mu      sync.Mutex
	objects map[string][]byte
	puts    int
}

func (b *memBucket) Exists(_ context.Context, key string) (bool, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	_, ok := b.objects[key]
	return ok, nil
}

func (b *memBucket) Put(_ context.Context, key, contentType string, body []byte) error {
	b.mu.Lock()
	defer b.mu.Unlock()
	if contentType != "image/png" && contentType != "image/jpeg" {
		panic("unexpected content type " + contentType)
	}
	b.objects[key] = body
	b.puts++
	return nil
}

func connect(t *testing.T) *pgx.Conn {
	t.Helper()
	conn, err := pgx.Connect(context.Background(), dbtest.NewDatabase(t))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = conn.Close(context.Background()) })
	return conn
}

func quietLogger() *slog.Logger { return slog.New(slog.NewTextHandler(io.Discard, nil)) }

func count(t *testing.T, conn *pgx.Conn, sql string) int {
	t.Helper()
	var n int
	if err := conn.QueryRow(context.Background(), sql).Scan(&n); err != nil {
		t.Fatalf("%s: %v", sql, err)
	}
	return n
}

// availableMismatches counts products whose available_count differs from
// their AVAILABLE keys.
const availableMismatches = `SELECT count(*) FROM products p WHERE p.available_count <>
	(SELECT count(*) FROM digital_keys k WHERE k.product_id = p.id AND k.status = 'AVAILABLE')`

func TestSeedTwiceAddsNothingTheSecondTime(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	conn := connect(t)
	bucket := &memBucket{objects: map[string][]byte{}}
	vault := testVault(t)

	first, err := seed(ctx, seedDeps{conn: conn, vault: vault, covers: bucket, logger: quietLogger()})
	if err != nil {
		t.Fatalf("first seed: %v", err)
	}
	if first.Products != len(catalog) || first.Keys != len(catalog)*keysPerProduct || first.Covers != len(catalog) {
		t.Fatalf("first run = %+v", first)
	}

	second, err := seed(ctx, seedDeps{conn: conn, vault: vault, covers: bucket, logger: quietLogger()})
	if err != nil {
		t.Fatalf("second seed: %v", err)
	}
	if second != (result{}) {
		t.Fatalf("second run added %+v, want nothing", second)
	}
	if bucket.puts != len(catalog) {
		t.Fatalf("covers uploaded %d times, want %d", bucket.puts, len(catalog))
	}

	if got := count(t, conn, `SELECT count(*) FROM products`); got != len(catalog) {
		t.Errorf("products = %d, want %d", got, len(catalog))
	}
	if got := count(t, conn, `SELECT count(*) FROM digital_keys`); got != len(catalog)*keysPerProduct {
		t.Errorf("keys = %d, want %d", got, len(catalog)*keysPerProduct)
	}
	if got := count(t, conn, `SELECT count(*) FROM orders`); got != 1 {
		t.Errorf("orders = %d, want 1", got)
	}
	if got := count(t, conn, availableMismatches); got != 0 {
		t.Errorf("%d products have a wrong available_count", got)
	}
}

func TestSeedCoversTheCatalogShape(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	conn := connect(t)
	if _, err := seed(ctx, seedDeps{conn: conn, vault: testVault(t), logger: quietLogger()}); err != nil {
		t.Fatal(err)
	}

	checks := []struct {
		name string
		sql  string
		want int
	}{
		{"product types", `SELECT count(DISTINCT product_type) FROM products`, 4},
		{"platforms", `SELECT count(DISTINCT platform) FROM products`, len(platforms)},
		{"regions", `SELECT count(DISTINCT region) FROM products`, 2},
		{"key statuses", `SELECT count(DISTINCT status) FROM digital_keys`, 3},
		{"discounted products", `SELECT count(*) FROM products WHERE original_price_cents > price_cents`, discounted()},
		{"products without activation steps", `SELECT count(*) FROM products WHERE jsonb_array_length(activation_steps) = 0`, 0},
		{"genres in use", `SELECT count(DISTINCT g) FROM products, unnest(genres) AS g`, len(catalogapi.Genres)},
		{"games and DLC without a genre", `SELECT count(*) FROM products
			WHERE product_type IN ('game', 'dlc') AND cardinality(genres) NOT BETWEEN 1 AND 3`, 0},
		{"gift cards with a genre", `SELECT count(*) FROM products
			WHERE product_type IN ('giftcard', 'egift') AND cardinality(genres) > 0`, 0},
		{"sold keys not on a completed order", `SELECT count(*) FROM digital_keys k JOIN order_items i ON i.id = k.order_item_id
			JOIN orders o ON o.id = i.order_id WHERE k.status = 'SOLD' AND o.status <> 'COMPLETED'`, 0},
		{"sold_count different from SOLD keys", `SELECT count(*) FROM products p WHERE p.sold_count <>
			(SELECT count(*) FROM digital_keys k WHERE k.product_id = p.id AND k.status = 'SOLD')`, 0},
		{"order lines whose quantity differs from their keys", `SELECT count(*) FROM order_items i WHERE i.quantity <>
			(SELECT count(*) FROM digital_keys k WHERE k.order_item_id = i.id)`, 0},
	}
	for _, c := range checks {
		if got := count(t, conn, c.sql); got != c.want {
			t.Errorf("%s = %d, want %d", c.name, got, c.want)
		}
	}
}

func TestSeedRefreshesCoverAndDescriptionOfOlderProducts(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	conn := connect(t)
	vault := testVault(t)
	if _, err := seed(ctx, seedDeps{conn: conn, vault: vault, logger: quietLogger()}); err != nil {
		t.Fatal(err)
	}
	// What an earlier seed left: a generated .png cover and a short text.
	if _, err := conn.Exec(ctx, `UPDATE products
		SET cover_key = 'covers/' || slug || '.png', description = 'old', price_cents = 1
		WHERE slug IN ('cyberpunk-2077', 'elden-ring')`); err != nil {
		t.Fatal(err)
	}

	res, err := seed(ctx, seedDeps{conn: conn, vault: vault, logger: quietLogger()})
	if err != nil {
		t.Fatal(err)
	}
	if res.Updated != 2 || res.Products != 0 || res.Keys != 0 {
		t.Fatalf("run = %+v, want 2 updated and nothing added", res)
	}
	if got := count(t, conn, `SELECT count(*) FROM products
		WHERE slug IN ('cyberpunk-2077', 'elden-ring') AND cover_key LIKE '%.jpg' AND description <> 'old'`); got != 2 {
		t.Errorf("%d of 2 products got the new cover and description", got)
	}
	if got := count(t, conn, `SELECT count(*) FROM products
		WHERE slug IN ('cyberpunk-2077', 'elden-ring') AND price_cents = 1`); got != 2 {
		t.Errorf("the refresh changed a price: %d of 2 kept it", got)
	}

	again, err := seed(ctx, seedDeps{conn: conn, vault: vault, logger: quietLogger()})
	if err != nil || again.Updated != 0 {
		t.Fatalf("third run = %+v, %v; want nothing updated", again, err)
	}
}

func TestSeedRepairsAvailableCountAfterAnInterruptedRun(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	conn := connect(t)
	vault := testVault(t)
	if _, err := seed(ctx, seedDeps{conn: conn, vault: vault, logger: quietLogger()}); err != nil {
		t.Fatal(err)
	}
	// Simulate drift, as a bulk load cut off midway could leave it.
	if _, err := conn.Exec(ctx, `UPDATE products SET available_count = 0`); err != nil {
		t.Fatal(err)
	}
	if _, err := seed(ctx, seedDeps{conn: conn, vault: vault, logger: quietLogger()}); err != nil {
		t.Fatal(err)
	}
	if got := count(t, conn, availableMismatches); got != 0 {
		t.Errorf("%d products still have a wrong available_count", got)
	}
}

func TestSeededKeysDecryptAndMatchTheirHash(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	conn := connect(t)
	vault := testVault(t)
	if _, err := seed(ctx, seedDeps{conn: conn, vault: vault, logger: quietLogger()}); err != nil {
		t.Fatal(err)
	}

	rows, err := conn.Query(ctx, `SELECT id, product_id, encrypted_code, key_hash FROM digital_keys`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	n := 0
	for rows.Next() {
		var keyID, productID uuid.UUID
		var ciphertext, hash []byte
		if err := rows.Scan(&keyID, &productID, &ciphertext, &hash); err != nil {
			t.Fatal(err)
		}
		code, err := vault.Decrypt(ciphertext, keyID, productID)
		if err != nil {
			t.Fatalf("key %s does not decrypt: %v", keyID, err)
		}
		if !bytes.Equal(vault.Hash(code), hash) {
			t.Fatalf("key %s: hash does not match its code", keyID)
		}
		if ciphertext[0] != 1 {
			t.Fatalf("key %s: version byte = %d, want 1", keyID, ciphertext[0])
		}
		n++
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	if n != len(catalog)*keysPerProduct {
		t.Fatalf("decrypted %d keys, want %d", n, len(catalog)*keysPerProduct)
	}
}

func TestCoverIsADeterministicPNG(t *testing.T) {
	t.Parallel()
	a1, a2, b := coverPNG("cyberpunk-2077"), coverPNG("cyberpunk-2077"), coverPNG("stardew-valley")
	if !bytes.Equal(a1, a2) {
		t.Error("the same slug gave two different covers")
	}
	if bytes.Equal(a1, b) {
		t.Error("two slugs gave the same cover")
	}
	img, err := png.Decode(bytes.NewReader(a1))
	if err != nil {
		t.Fatalf("cover is not a PNG: %v", err)
	}
	if got := img.Bounds().Size(); got.X != coverWidth || got.Y != coverHeight {
		t.Errorf("cover size = %v", got)
	}
}

func TestRunWithoutR2InTestSkipsCovers(t *testing.T) {
	t.Parallel()
	env := map[string]string{"DATABASE_URL": dbtest.NewDatabase(t)}
	for k, v := range testEnv {
		env[k] = v
	}
	var out bytes.Buffer
	if err := run(context.Background(), func(k string) string { return env[k] }, &out); err != nil {
		t.Fatalf("run: %v", err)
	}
	log := out.String()
	for _, want := range []string{"R2 is not configured", `"products":` + strconv.Itoa(len(catalog))} {
		if !strings.Contains(log, want) {
			t.Errorf("log has no %q:\n%s", want, log)
		}
	}
}

func TestRunRefusesABadConfig(t *testing.T) {
	t.Parallel()
	var out bytes.Buffer
	err := run(context.Background(), func(string) string { return "" }, &out)
	if err == nil || !strings.Contains(err.Error(), "DATABASE_URL") {
		t.Fatalf("run with no environment = %v", err)
	}
}
