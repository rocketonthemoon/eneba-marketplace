package database_test

// These tests check db/migrations against specification/ER/database-schema.md
// and the stock trigger in specification/search.md. They run on a real
// Postgres built by dbtest, the same way `api migrate` builds production.

import (
	"context"
	"errors"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database/dbtest"
)

func TestMain(m *testing.M) { dbtest.Main(m) }

// Fixed ids keep the SQL in the test tables readable.
const (
	user1    = "'01900000-0000-7000-8000-000000000001'"
	user2    = "'01900000-0000-7000-8000-000000000002'"
	product1 = "'01900000-0000-7000-8000-000000000011'"
	product2 = "'01900000-0000-7000-8000-000000000012'"
	order1   = "'01900000-0000-7000-8000-000000000021'"
	order2   = "'01900000-0000-7000-8000-000000000022'"
	item1    = "'01900000-0000-7000-8000-000000000031'"
)

// fixture: one buyer with one pending order for product1 (one line),
// a second buyer with no orders, and a second product.
const fixture = `
INSERT INTO users (id, email) VALUES
  (` + user1 + `, 'buyer@example.com'),
  (` + user2 + `, 'other@example.com');
INSERT INTO products (id, slug, title, product_type, platform, region, price_cents, cover_key) VALUES
  (` + product1 + `, 'p1', 'Product 1', 'game', 'Steam', 'GLOBAL', 1000, 'covers/p1.webp'),
  (` + product2 + `, 'p2', 'Product 2', 'dlc', 'Steam', 'LITHUANIA', 500, 'covers/p2.webp');
INSERT INTO orders (id, order_number, user_id, idempotency_key, request_hash, total_cents, provider,
                    expires_at, waiver_accepted_at, waiver_version) VALUES
  (` + order1 + `, 'EM-261211-AAAAAA', ` + user1 + `, 'key-1', 'hash', 1000, 'mock',
   now() + interval '15 minutes', now(), 'v1');
INSERT INTO order_items (id, order_id, product_id, quantity, unit_price_cents) VALUES
  (` + item1 + `, ` + order1 + `, ` + product1 + `, 1, 1000);
`

// insertKey builds an INSERT for one digital key; extra columns come as SQL.
func insertKey(product, status, orderItem, reservedUntil, soldAt, revealedAt string) string {
	return `INSERT INTO digital_keys
	  (id, product_id, encrypted_code, key_hash, status, order_item_id, reserved_until, sold_at, revealed_at)
	VALUES (gen_random_uuid(), ` + product + `, '\x01', gen_random_bytes_hash(), '` + status + `', ` +
		orderItem + `, ` + reservedUntil + `, ` + soldAt + `, ` + revealedAt + `)`
}

// helpers installs test-only SQL helpers on the test database.
const helpers = `
CREATE FUNCTION gen_random_bytes_hash() RETURNS bytea LANGUAGE sql AS
  $$ SELECT decode(md5(random()::text || clock_timestamp()::text), 'hex') $$;
`

func newDB(t *testing.T) *pgx.Conn {
	t.Helper()
	ctx := context.Background()
	conn, err := pgx.Connect(ctx, dbtest.NewDatabase(t))
	if err != nil {
		t.Fatalf("connect: %v", err)
	}
	t.Cleanup(func() { _ = conn.Close(ctx) })
	if _, err := conn.Exec(ctx, helpers+fixture); err != nil {
		t.Fatalf("load fixture: %v", err)
	}
	return conn
}

// inRollback runs sql in a transaction that is always rolled back, so cases
// sharing one database never see each other's rows.
func inRollback(t *testing.T, conn *pgx.Conn, sql string) error {
	t.Helper()
	ctx := context.Background()
	tx, err := conn.Begin(ctx)
	if err != nil {
		t.Fatalf("begin: %v", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	_, err = tx.Exec(ctx, sql)
	return err
}

func sqlState(err error) string {
	if pgErr, ok := errors.AsType[*pgconn.PgError](err); ok {
		return pgErr.Code
	}
	return ""
}

const (
	checkViolation      = "23514"
	foreignKeyViolation = "23503"
	uniqueViolation     = "23505"
	notNullViolation    = "23502"
	restrictViolation   = "23001" // an explicit ON DELETE RESTRICT
)

func TestSchema_ObjectsExist(t *testing.T) {
	t.Parallel()
	conn := newDB(t)
	objects := []string{
		// tables
		"users", "oauth_accounts", "sessions", "products", "digital_keys",
		"orders", "order_items", "wishlists", "webhook_events", "schema_migrations",
		// indexes from the ER index table and constraint table
		"users_email_lower_key", "users_username_lower_key",
		"digital_keys_available_idx", "digital_keys_order_item_idx",
		"orders_pending_expires_idx", "orders_user_created_idx", "orders_provider_checkout_key",
		"oauth_accounts_user_id_idx", "webhook_events_order_id_idx", "webhook_events_received_at_idx",
		"sessions_user_id_idx", "sessions_expires_at_idx", "wishlists_user_created_idx",
	}
	for _, name := range objects {
		var ok bool
		if err := conn.QueryRow(context.Background(), "SELECT to_regclass($1) IS NOT NULL", name).Scan(&ok); err != nil {
			t.Fatalf("to_regclass(%s): %v", name, err)
		}
		if !ok {
			t.Errorf("%s is missing", name)
		}
	}

	var trigger bool
	err := conn.QueryRow(context.Background(),
		"SELECT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_digital_keys_stock')").Scan(&trigger)
	if err != nil || !trigger {
		t.Errorf("stock trigger missing (err %v)", err)
	}

	// UUIDv7 ids are made by the API, so no id column may have a default.
	var withDefault int
	err = conn.QueryRow(context.Background(), `SELECT count(*) FROM information_schema.columns
		WHERE table_schema = 'public' AND column_name = 'id' AND data_type = 'uuid' AND column_default IS NOT NULL`,
	).Scan(&withDefault)
	if err != nil || withDefault != 0 {
		t.Errorf("%d uuid id columns have a default (err %v), want 0", withDefault, err)
	}
}

func TestSchema_RejectsIllegalStates(t *testing.T) {
	t.Parallel()
	conn := newDB(t)
	tests := []struct {
		name string
		sql  string
		want string // SQLSTATE
	}{
		// orders
		{"unknown order status", `UPDATE orders SET status = 'COMPLETE'`, checkViolation},
		{"currency other than EUR", `UPDATE orders SET currency = 'USD'`, checkViolation},
		{"unknown provider", `UPDATE orders SET provider = 'paypal'`, checkViolation},
		{"unknown status reason", `UPDATE orders SET status_reason = 'OOPS'`, checkViolation},
		{"negative total", `UPDATE orders SET total_cents = -1`, checkViolation},
		{"order without waiver", `UPDATE orders SET waiver_accepted_at = NULL`, notNullViolation},
		{"same idempotency key twice for one user", `INSERT INTO orders (id, order_number, user_id,
			idempotency_key, request_hash, total_cents, provider, expires_at, waiver_accepted_at, waiver_version)
			VALUES (` + order2 + `, 'EM-261211-BBBBBB', ` + user1 + `, 'key-1', 'h', 0, 'mock', now(), now(), 'v1')`,
			uniqueViolation},
		{"same provider session on two orders", `UPDATE orders SET provider_checkout_id = 'cs_1';
			INSERT INTO orders (id, order_number, user_id, idempotency_key, request_hash, total_cents, provider,
			provider_checkout_id, expires_at, waiver_accepted_at, waiver_version)
			VALUES (` + order2 + `, 'EM-261211-BBBBBB', ` + user1 + `, 'key-2', 'h', 0, 'mock', 'cs_1', now(), now(), 'v1')`,
			uniqueViolation},

		// order_items
		{"quantity 11", `INSERT INTO order_items (id, order_id, product_id, quantity, unit_price_cents)
			VALUES (gen_random_uuid(), ` + order1 + `, ` + product2 + `, 11, 500)`, checkViolation},
		{"quantity 0", `INSERT INTO order_items (id, order_id, product_id, quantity, unit_price_cents)
			VALUES (gen_random_uuid(), ` + order1 + `, ` + product2 + `, 0, 500)`, checkViolation},
		{"negative unit price", `UPDATE order_items SET unit_price_cents = -1`, checkViolation},
		{"two lines for one product", `INSERT INTO order_items (id, order_id, product_id, quantity, unit_price_cents)
			VALUES (gen_random_uuid(), ` + order1 + `, ` + product1 + `, 1, 1000)`, uniqueViolation},

		// digital_keys: the key state rule and the composite foreign key
		{"unknown key status", insertKey(product1, "LOST", "NULL", "NULL", "NULL", "NULL"), checkViolation},
		{"RESERVED without an order line", insertKey(product1, "RESERVED", "NULL", "now()", "NULL", "NULL"), checkViolation},
		{"RESERVED without reserved_until", insertKey(product1, "RESERVED", item1, "NULL", "NULL", "NULL"), checkViolation},
		{"RESERVED with sold_at", insertKey(product1, "RESERVED", item1, "now()", "now()", "NULL"), checkViolation},
		{"revealed_at on an unsold key", insertKey(product1, "RESERVED", item1, "now()", "NULL", "now()"), checkViolation},
		{"AVAILABLE attached to a line", insertKey(product1, "AVAILABLE", item1, "NULL", "NULL", "NULL"), checkViolation},
		{"AVAILABLE with reserved_until", insertKey(product1, "AVAILABLE", "NULL", "now()", "NULL", "NULL"), checkViolation},
		{"SOLD without sold_at", insertKey(product1, "SOLD", item1, "NULL", "NULL", "NULL"), checkViolation},
		{"SOLD without an order line", insertKey(product1, "SOLD", "NULL", "NULL", "now()", "NULL"), checkViolation},
		{"key on another product's line", insertKey(product2, "RESERVED", item1, "now()", "NULL", "NULL"), foreignKeyViolation},
		{"same key uploaded twice", `INSERT INTO digital_keys (id, product_id, encrypted_code, key_hash) VALUES
			(gen_random_uuid(), ` + product1 + `, '\x01', '\xaa'), (gen_random_uuid(), ` + product2 + `, '\x01', '\xaa')`,
			uniqueViolation},

		// products
		{"negative stock", `UPDATE products SET available_count = -1`, checkViolation},
		{"negative sold count", `UPDATE products SET sold_count = -1`, checkViolation},
		{"negative price", `UPDATE products SET price_cents = -1`, checkViolation},
		{"discount that is a price rise", `UPDATE products SET original_price_cents = 999 WHERE id = ` + product1, checkViolation},
		{"unknown product type", `UPDATE products SET product_type = 'bundle'`, checkViolation},
		{"unknown region", `UPDATE products SET region = 'EU'`, checkViolation},
		{"duplicate slug", `UPDATE products SET slug = 'p1'`, uniqueViolation},
		{"genre outside the list", `UPDATE products SET genres = '{horror}'`, checkViolation},
		{"a listed genre next to an unlisted one", `UPDATE products SET genres = '{rpg,horror}'`, checkViolation},
		{"genre in another case", `UPDATE products SET genres = '{RPG}'`, checkViolation},
		{"genres NULL", `UPDATE products SET genres = NULL`, notNullViolation},

		// users
		{"upper-case username", `UPDATE users SET username = 'Buyer' WHERE id = ` + user1, checkViolation},
		{"username too short", `UPDATE users SET username = 'ab' WHERE id = ` + user1, checkViolation},
		{"username with a space", `UPDATE users SET username = 'a b c' WHERE id = ` + user1, checkViolation},
		{"duplicate username", `UPDATE users SET username = 'same'`, uniqueViolation},
		{"duplicate email in another case", `INSERT INTO users (id, email) VALUES (gen_random_uuid(), 'BUYER@Example.com')`,
			uniqueViolation},
		{"unknown role", `UPDATE users SET role = 'ADMIN'`, checkViolation},
		{"unknown language", `UPDATE users SET language = 'de'`, checkViolation},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := inRollback(t, conn, tt.sql)
			if got := sqlState(err); got != tt.want {
				t.Errorf("SQLSTATE = %q (err %v), want %q", got, err, tt.want)
			}
		})
	}
}

// The checks must not be stricter than the spec: every legal state is accepted.
func TestSchema_AcceptsLegalStates(t *testing.T) {
	t.Parallel()
	conn := newDB(t)
	tests := []struct {
		name string
		sql  string
	}{
		{"AVAILABLE key", insertKey(product1, "AVAILABLE", "NULL", "NULL", "NULL", "NULL")},
		{"RESERVED key", insertKey(product1, "RESERVED", item1, "now()", "NULL", "NULL")},
		{"SOLD key, revealed", insertKey(product1, "SOLD", item1, "now()", "now()", "now()")},
		{"SOLD key from late payment", insertKey(product1, "SOLD", item1, "NULL", "now()", "NULL")},
		{"REVOKED key", insertKey(product1, "REVOKED", "NULL", "NULL", "NULL", "NULL")},
		{"REVOKED key that was sold", insertKey(product1, "REVOKED", item1, "NULL", "now()", "now()")},
		{"username set", `UPDATE users SET username = 'buyer_01' WHERE id = ` + user1},
		{"discount", `UPDATE products SET original_price_cents = 1500 WHERE id = ` + product1},
		{"Lithuanian language", `UPDATE users SET language = 'lt'`},
		{"each order status", `UPDATE orders SET status = 'COMPLETED'; UPDATE orders SET status = 'EXPIRED';
			UPDATE orders SET status = 'NEEDS_FULFILLMENT', status_reason = 'AMOUNT_MISMATCH';
			UPDATE orders SET status_reason = 'NO_KEYS'; UPDATE orders SET status_reason = 'KEY_COUNT_MISMATCH'`},
		{"stripe provider", `UPDATE orders SET provider = 'stripe'`},
		{"no genres by default", `INSERT INTO products (id, slug, title, product_type, platform, region, price_cents, cover_key)
			VALUES (gen_random_uuid(), 'p3', 'Product 3', 'giftcard', 'Other', 'GLOBAL', 100, 'c')`},
		{"every listed genre", `UPDATE products SET genres = '{action,adventure,indie,rpg,shooter,simulation,strategy}'`},
		{"each product type", `UPDATE products SET product_type = 'giftcard' WHERE id = ` + product1 + `;
			UPDATE products SET product_type = 'egift' WHERE id = ` + product1},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if err := inRollback(t, conn, tt.sql); err != nil {
				t.Errorf("legal state rejected: %v", err)
			}
		})
	}
}

func TestStockTrigger_KeepsAvailableCountExact(t *testing.T) {
	t.Parallel()
	conn := newDB(t)
	ctx := context.Background()

	steps := []struct {
		name string
		sql  string
	}{
		{"insert three keys", insertKey(product1, "AVAILABLE", "NULL", "NULL", "NULL", "NULL") + ";" +
			insertKey(product1, "AVAILABLE", "NULL", "NULL", "NULL", "NULL") + ";" +
			insertKey(product1, "AVAILABLE", "NULL", "NULL", "NULL", "NULL")},
		{"insert a key for another product", insertKey(product2, "AVAILABLE", "NULL", "NULL", "NULL", "NULL")},
		{"reserve one", `UPDATE digital_keys SET status = 'RESERVED', order_item_id = ` + item1 + `,
			reserved_until = now() + interval '15 minutes'
			WHERE id = (SELECT id FROM digital_keys WHERE product_id = ` + product1 + ` AND status = 'AVAILABLE' LIMIT 1)`},
		{"sell it", `UPDATE digital_keys SET status = 'SOLD', sold_at = now() WHERE status = 'RESERVED'`},
		{"reserve another", `UPDATE digital_keys SET status = 'RESERVED', order_item_id = ` + item1 + `,
			reserved_until = now() + interval '15 minutes'
			WHERE id = (SELECT id FROM digital_keys WHERE product_id = ` + product1 + ` AND status = 'AVAILABLE' LIMIT 1)`},
		{"release it", `UPDATE digital_keys SET status = 'AVAILABLE', order_item_id = NULL, reserved_until = NULL
			WHERE status = 'RESERVED'`},
		{"update without a status change", `UPDATE digital_keys SET encrypted_code = '\x02'`},
		{"set the same status again", `UPDATE digital_keys SET status = 'AVAILABLE' WHERE status = 'AVAILABLE'`},
		{"delete an available key", `DELETE FROM digital_keys
			WHERE id = (SELECT id FROM digital_keys WHERE product_id = ` + product1 + ` AND status = 'AVAILABLE' LIMIT 1)`},
		{"revoke an available key", `UPDATE digital_keys SET status = 'REVOKED' WHERE product_id = ` + product2},
	}
	for _, s := range steps {
		if _, err := conn.Exec(ctx, s.sql); err != nil {
			t.Fatalf("%s: %v", s.name, err)
		}
		rows, err := conn.Query(ctx, `SELECT p.slug, p.available_count,
			(SELECT count(*) FROM digital_keys k WHERE k.product_id = p.id AND k.status = 'AVAILABLE')
			FROM products p ORDER BY p.slug`)
		if err != nil {
			t.Fatal(err)
		}
		type stock struct {
			Slug    string
			Counter int
			Real    int64
		}
		got, err := pgx.CollectRows(rows, pgx.RowToStructByPos[stock])
		if err != nil {
			t.Fatal(err)
		}
		for _, p := range got {
			if int64(p.Counter) != p.Real {
				t.Errorf("after %q: %s available_count = %d, real count = %d", s.name, p.Slug, p.Counter, p.Real)
			}
		}
	}
}

func TestSchema_DeleteRules(t *testing.T) {
	t.Parallel()
	conn := newDB(t)
	ctx := context.Background()

	refused := []struct {
		name string
		sql  string
	}{
		{"user with orders", `DELETE FROM users WHERE id = ` + user1},
		{"order with lines", `DELETE FROM orders WHERE id = ` + order1},
		{"product with sales", `DELETE FROM products WHERE id = ` + product1},
		{"product with keys", insertKey(product2, "AVAILABLE", "NULL", "NULL", "NULL", "NULL") +
			`; DELETE FROM products WHERE id = ` + product2},
		{"order line with a sold key", insertKey(product1, "SOLD", item1, "NULL", "now()", "NULL") +
			`; DELETE FROM order_items WHERE id = ` + item1},
	}
	for _, tt := range refused {
		t.Run("refuses "+tt.name, func(t *testing.T) {
			err := inRollback(t, conn, tt.sql)
			if got := sqlState(err); got != restrictViolation {
				t.Errorf("SQLSTATE = %q (err %v), want %q", got, err, restrictViolation)
			}
		})
	}

	t.Run("user without orders cascades", func(t *testing.T) {
		_, err := conn.Exec(ctx, `
			INSERT INTO oauth_accounts (provider, provider_user_id, user_id) VALUES ('google', 'sub-2', `+user2+`);
			INSERT INTO sessions (id, user_id, session_version, expires_at) VALUES ('s2', `+user2+`, 1, now() + interval '1 day');
			INSERT INTO wishlists (user_id, product_id) VALUES (`+user2+`, `+product2+`);
			DELETE FROM users WHERE id = `+user2)
		if err != nil {
			t.Fatalf("delete user without orders: %v", err)
		}
		var left int
		err = conn.QueryRow(ctx, `SELECT (SELECT count(*) FROM oauth_accounts WHERE user_id = `+user2+`)
			+ (SELECT count(*) FROM sessions WHERE user_id = `+user2+`)
			+ (SELECT count(*) FROM wishlists WHERE user_id = `+user2+`)`).Scan(&left)
		if err != nil || left != 0 {
			t.Errorf("%d rows left after deleting the user (err %v), want 0", left, err)
		}
	})

	t.Run("deleted order keeps its webhook events", func(t *testing.T) {
		_, err := conn.Exec(ctx, `
			INSERT INTO orders (id, order_number, user_id, idempotency_key, request_hash, total_cents, provider,
			                    expires_at, waiver_accepted_at, waiver_version)
			VALUES (`+order2+`, 'EM-261211-CCCCCC', `+user1+`, 'key-3', 'h', 0, 'mock', now(), now(), 'v1');
			INSERT INTO webhook_events (provider, event_id, event_type, order_id, payload)
			VALUES ('mock', 'evt_1', 'checkout.session.expired', `+order2+`, '{}');
			DELETE FROM orders WHERE id = `+order2)
		if err != nil {
			t.Fatalf("delete order without lines: %v", err)
		}
		var orderID *string
		if err := conn.QueryRow(ctx, `SELECT order_id::text FROM webhook_events WHERE event_id = 'evt_1'`).Scan(&orderID); err != nil {
			t.Fatalf("webhook event gone: %v", err)
		}
		if orderID != nil {
			t.Errorf("webhook_events.order_id = %s, want NULL", *orderID)
		}
	})

	t.Run("deleted product leaves no wishlist entries", func(t *testing.T) {
		_, err := conn.Exec(ctx, `
			INSERT INTO products (id, slug, title, product_type, platform, region, price_cents, cover_key)
			VALUES ('01900000-0000-7000-8000-000000000013', 'p3', 'P3', 'game', 'Steam', 'GLOBAL', 1, 'c');
			INSERT INTO wishlists (user_id, product_id) VALUES (`+user1+`, '01900000-0000-7000-8000-000000000013');
			DELETE FROM products WHERE slug = 'p3'`)
		if err != nil {
			t.Fatalf("delete product with only wishlist entries: %v", err)
		}
	})
}
