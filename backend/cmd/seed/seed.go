package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log/slog"

	"github.com/jackc/pgx/v5"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/keyvault"
)

// bucket is the part of the R2 client the seed uses.
type bucket interface {
	Exists(ctx context.Context, key string) (bool, error)
	Put(ctx context.Context, key, contentType string, body []byte) error
}

// result counts what one run added. A second run adds nothing.
type result struct {
	Products int `json:"products"`
	Keys     int `json:"keys"`
	Covers   int `json:"covers"`
}

// availableCountRepair is the repair statement of specification/search.md:
// it makes available_count exact even if an earlier run was cut off.
const availableCountRepair = `UPDATE products p
SET available_count = (SELECT count(*) FROM digital_keys k WHERE k.product_id = p.id AND k.status = 'AVAILABLE')
WHERE p.available_count IS DISTINCT FROM
      (SELECT count(*) FROM digital_keys k WHERE k.product_id = p.id AND k.status = 'AVAILABLE')`

// seed uploads missing covers (when covers is not nil), then inserts every
// row that isn't there yet in one transaction. Rows are matched by their
// fixed ids, so running it again changes nothing.
func seed(ctx context.Context, conn *pgx.Conn, vault *keyvault.Vault, covers bucket, logger *slog.Logger) (result, error) {
	var res result
	if covers != nil {
		n, err := uploadCovers(ctx, covers)
		if err != nil {
			return result{}, err
		}
		res.Covers = n
	} else {
		logger.Info("R2 is not configured; cover images are not uploaded (cover_key is still set)")
	}

	err := pgx.BeginFunc(ctx, conn, func(tx pgx.Tx) error {
		var err error
		if res.Products, err = insertProducts(ctx, tx); err != nil {
			return err
		}
		if err := insertOrder(ctx, tx); err != nil {
			return err
		}
		if res.Keys, err = insertKeys(ctx, tx, vault); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, availableCountRepair); err != nil {
			return fmt.Errorf("repair available_count: %w", err)
		}
		return nil
	})
	if err != nil {
		return result{}, err
	}
	return res, nil
}

func uploadCovers(ctx context.Context, covers bucket) (int, error) {
	uploaded := 0
	for _, p := range catalog {
		key := coverKey(p.slug)
		exists, err := covers.Exists(ctx, key)
		if err != nil {
			return uploaded, fmt.Errorf("check cover %s: %w", key, err)
		}
		if exists {
			continue
		}
		if err := covers.Put(ctx, key, "image/png", coverPNG(p.slug)); err != nil {
			return uploaded, fmt.Errorf("upload cover %s: %w", key, err)
		}
		uploaded++
	}
	return uploaded, nil
}

func insertProducts(ctx context.Context, tx pgx.Tx) (int, error) {
	inserted := 0
	for _, p := range catalog {
		steps, err := json.Marshal(activationSteps[p.platform])
		if err != nil {
			return 0, fmt.Errorf("activation steps for %s: %w", p.slug, err)
		}
		var original *int64
		if p.originalPriceCents != 0 {
			original = &p.originalPriceCents
		}
		var publisher, developer *string
		if p.publisher != "" {
			publisher, developer = &p.publisher, &p.developer
		}
		tag, err := tx.Exec(ctx, `
			INSERT INTO products (id, slug, title, product_type, platform, region, publisher, developer,
			                      release_date, description, cover_key, price_cents, original_price_cents,
			                      activation_steps, sold_count, genres)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
			ON CONFLICT DO NOTHING`,
			productID(p.slug), p.slug, p.title, p.productType, p.platform, p.region, publisher, developer,
			dateOrNil(p), p.description, coverKey(p.slug), p.priceCents, original, steps, p.sold, genresOf(p))
		if err != nil {
			return 0, fmt.Errorf("insert product %s: %w", p.slug, err)
		}
		inserted += int(tag.RowsAffected())
	}
	return inserted, nil
}

func dateOrNil(p product) any {
	if p.released.IsZero() {
		return nil
	}
	return p.released
}

// insertOrder adds the seed buyer and one completed mock order holding a
// line for every product with sold keys. The schema needs this order: a
// SOLD key must point at an order line for its own product.
func insertOrder(ctx context.Context, tx pgx.Tx) error {
	var total int64
	for _, p := range catalog {
		total += p.priceCents * int64(p.sold)
	}
	requestHash := sha256.Sum256([]byte("seed-order-1"))

	if _, err := tx.Exec(ctx, `
		INSERT INTO users (id, email, username, full_name, created_at)
		VALUES ($1, $2, 'seed_buyer', 'Seed Buyer', $3)
		ON CONFLICT DO NOTHING`, buyerID, buyerEmail, orderTime); err != nil {
		return fmt.Errorf("insert seed buyer: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO orders (id, order_number, user_id, idempotency_key, request_hash, total_cents, status,
		                    provider, expires_at, waiver_accepted_at, waiver_version,
		                    paid_amount_cents, paid_currency, completed_at, created_at, updated_at)
		VALUES ($1, $2, $3, 'seed-order-1', $4, $5, 'COMPLETED',
		        'mock', $6::timestamptz + interval '15 minutes', $6, 'seed',
		        $5, 'EUR', $6::timestamptz + interval '1 minute', $6, $6)
		ON CONFLICT DO NOTHING`,
		orderID, orderNumber, buyerID, hex.EncodeToString(requestHash[:]), total, orderTime); err != nil {
		return fmt.Errorf("insert seed order: %w", err)
	}
	for _, p := range catalog {
		if p.sold == 0 {
			continue
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO order_items (id, order_id, product_id, quantity, unit_price_cents)
			VALUES ($1, $2, $3, $4, $5)
			ON CONFLICT DO NOTHING`,
			orderItemID(p.slug), orderID, productID(p.slug), p.sold, p.priceCents); err != nil {
			return fmt.Errorf("insert order line for %s: %w", p.slug, err)
		}
	}
	return nil
}

func insertKeys(ctx context.Context, tx pgx.Tx, vault *keyvault.Vault) (int, error) {
	inserted := 0
	for _, p := range catalog {
		pid := productID(p.slug)
		for n := range keysPerProduct {
			id := keyID(p.slug, n)
			code := keyCode(p.slug, n)
			ciphertext, err := vault.Encrypt(code, id, pid)
			if err != nil {
				return 0, fmt.Errorf("encrypt key %d of %s: %w", n, p.slug, err)
			}

			status := keyStatusFor(p, n)
			var orderItem, soldAt any
			if status == statusSold {
				orderItem, soldAt = orderItemID(p.slug), orderTime
			}
			// ON CONFLICT covers both the fixed id and key_hash, so a re-run
			// skips keys that are already there.
			tag, err := tx.Exec(ctx, `
				INSERT INTO digital_keys (id, product_id, encrypted_code, key_hash, status, order_item_id, sold_at)
				VALUES ($1, $2, $3, $4, $5, $6, $7)
				ON CONFLICT DO NOTHING`,
				id, pid, ciphertext, vault.Hash(code), string(status), orderItem, soldAt)
			if err != nil {
				return 0, fmt.Errorf("insert key %d of %s: %w", n, p.slug, err)
			}
			inserted += int(tag.RowsAffected())
		}
	}
	return inserted, nil
}

// genresOf never returns nil: a nil slice would be sent as NULL, and the
// column is NOT NULL.
func genresOf(p product) []string {
	if p.genres == nil {
		return []string{}
	}
	return p.genres
}
