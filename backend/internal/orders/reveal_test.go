package orders_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
)

// reveal sends POST /api/orders/:id/keys/reveal for one line.
func (e *env) reveal(b buyer, orderID, itemID string) response {
	e.t.Helper()
	return e.revealBody(b, orderID, `{"orderItemId":"`+itemID+`"}`)
}

func (e *env) revealBody(b buyer, orderID, body string) response {
	e.t.Helper()
	req := httptest.NewRequest(http.MethodPost, "/api/orders/"+orderID+"/keys/reveal", strings.NewReader(body))
	req.Header.Set("Origin", origin)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Forwarded-For", "203.0.113.7")
	req.AddCookie(b.cookie)
	return e.serve(req)
}

type revealed struct {
	OrderItemID     string   `json:"orderItemId"`
	Codes           []string `json:"codes"`
	ActivationSteps []string `json:"activationSteps"`
}

func (e *env) mustReveal(b buyer, orderID, itemID string) revealed {
	e.t.Helper()
	res := e.reveal(b, orderID, itemID)
	if res.code != http.StatusOK {
		e.t.Fatalf("reveal = %d %s", res.code, res.body)
	}
	if cc := res.header.Get("Cache-Control"); cc != "no-store" {
		e.t.Errorf("Cache-Control = %q, want no-store", cc)
	}
	var r revealed
	if err := json.Unmarshal(res.body, &r); err != nil {
		e.t.Fatal(err)
	}
	slices.Sort(r.Codes)
	return r
}

// revealedAt returns the revealed_at of each key of the line, by key id.
func (e *env) revealedAt(itemID string) map[string]*time.Time {
	e.t.Helper()
	rows, err := e.pool.Query(context.Background(),
		`SELECT id::text, revealed_at FROM digital_keys WHERE order_item_id = $1`, itemID)
	if err != nil {
		e.t.Fatal(err)
	}
	defer rows.Close()
	out := map[string]*time.Time{}
	for rows.Next() {
		var (
			id string
			at *time.Time
		)
		if err := rows.Scan(&id, &at); err != nil {
			e.t.Fatal(err)
		}
		out[id] = at
	}
	if err := rows.Err(); err != nil {
		e.t.Fatal(err)
	}
	return out
}

// ---------------------------------------------------------------------------
// POST /api/orders/:id/keys/reveal (orders.md §7, US-5.2).
// ---------------------------------------------------------------------------

func TestReveal_ReturnsTheLineCodesAndSteps(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 2)
	e.product(2, 500, 1)
	e.exec(`UPDATE products SET activation_steps = '["Open Steam", "Games → Activate a Product", "Enter the key"]' WHERE id = $1`, productID(1))
	alice := e.buyer("alice")
	o := e.buy(alice, line{productID(1), 2, 1999}, line{productID(2), 1, 500})
	item := e.itemID(o.id, 1)

	got := e.mustReveal(alice, o.id, item)
	want := revealed{
		OrderItemID:     item,
		Codes:           []string{keyCode(1, 1), keyCode(1, 2)},
		ActivationSteps: []string{"Open Steam", "Games → Activate a Product", "Enter the key"},
	}
	if got.OrderItemID != want.OrderItemID || !slices.Equal(got.Codes, want.Codes) ||
		!slices.Equal(got.ActivationSteps, want.ActivationSteps) {
		t.Errorf("reveal = %+v, want %+v", got, want)
	}
	for id, at := range e.revealedAt(item) {
		if at == nil {
			t.Errorf("key %s: revealed_at not stamped", id)
		}
	}
	for id, at := range e.revealedAt(e.itemID(o.id, 2)) {
		if at != nil {
			t.Errorf("key %s of the other line: revealed_at stamped", id)
		}
	}
	if steps := e.mustReveal(alice, o.id, e.itemID(o.id, 2)).ActivationSteps; steps == nil || len(steps) != 0 {
		t.Errorf("product without steps: activationSteps = %#v, want []", steps)
	}
}

// Edge case 6.2: a re-reveal decrypts again and stamps nothing new.
func TestReveal_StampsOnceAndDecryptsEveryTime(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 2)
	alice := e.buyer("alice")
	o := e.buy(alice, line{productID(1), 2, 1999})
	item := e.itemID(o.id, 1)

	first := e.mustReveal(alice, o.id, item)
	stamps := e.revealedAt(item)
	again := e.mustReveal(alice, o.id, item)
	if !slices.Equal(first.Codes, again.Codes) {
		t.Errorf("re-reveal codes = %v, want %v", again.Codes, first.Codes)
	}
	for id, at := range e.revealedAt(item) {
		if at == nil || !at.Equal(*stamps[id]) {
			t.Errorf("key %s: revealed_at %v changed from %v", id, at, stamps[id])
		}
	}

	// Swap one ciphertext for another code: a cached plaintext would hide it.
	var keyID string
	if err := e.pool.QueryRow(context.Background(),
		`SELECT id::text FROM digital_keys WHERE order_item_id = $1 ORDER BY id LIMIT 1`, item).Scan(&keyID); err != nil {
		t.Fatal(err)
	}
	e.exec(`UPDATE digital_keys SET encrypted_code = $2 WHERE id = $1`,
		keyID, e.encrypt("REPLACED-CODE", uuid.MustParse(keyID), uuid.MustParse(productID(1))))
	if got := e.mustReveal(alice, o.id, item); !slices.Contains(got.Codes, "REPLACED-CODE") {
		t.Errorf("codes after the ciphertext changed = %v, want REPLACED-CODE among them (decrypt every time)", got.Codes)
	}
}

// Edge cases 6.1 and 6.4: ownership and the line are checked before the
// status, and nothing is decrypted or stamped on a refusal.
func TestReveal_Refusals(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 10)
	alice, mallory := e.buyer("alice"), e.buyer("mallory")
	done := e.buy(alice, line{productID(1), 1, 1999})
	other := e.buy(alice, line{productID(1), 1, 1999})
	doneItem, otherItem := e.itemID(done.id, 1), e.itemID(other.id, 1)

	statuses := map[string]string{}
	for _, status := range []string{"EXPIRED", "NEEDS_FULFILLMENT", "PENDING"} { // PENDING last: 2 unpaid at most
		o := e.pending(alice, line{productID(1), 1, 1999})
		if status != "PENDING" {
			e.exec(`
				UPDATE digital_keys SET status = 'AVAILABLE', order_item_id = NULL, reserved_until = NULL
				WHERE order_item_id = $1`, e.itemID(o.id, 1))
			e.exec(`UPDATE orders SET status = $2, status_reason = CASE WHEN $2 = 'NEEDS_FULFILLMENT' THEN 'NO_KEYS' END
				WHERE id = $1`, o.id, status)
		}
		statuses[status] = o.id
	}

	cases := []struct {
		name, orderID, body string
		who                 buyer
		status              int
		code                string
	}{
		{"someone else's order (IDOR)", done.id, `{"orderItemId":"` + doneItem + `"}`, mallory, 404, "ORDER_NOT_FOUND"},
		{"unknown order", uuid.NewString(), `{"orderItemId":"` + doneItem + `"}`, alice, 404, "ORDER_NOT_FOUND"},
		{"malformed order id", "not-a-uuid", `{"orderItemId":"` + doneItem + `"}`, alice, 404, "ORDER_NOT_FOUND"},
		{"line of another order", done.id, `{"orderItemId":"` + otherItem + `"}`, alice, 404, "ORDER_NOT_FOUND"},
		{"unknown line", done.id, `{"orderItemId":"` + uuid.NewString() + `"}`, alice, 404, "ORDER_NOT_FOUND"},
		{"missing line", done.id, `{}`, alice, 400, "VALIDATION_FAILED"},
		{"malformed line", done.id, `{"orderItemId":"x"}`, alice, 400, "VALIDATION_FAILED"},
		{"not JSON", done.id, `orderItemId`, alice, 400, "VALIDATION_FAILED"},
	}
	for status, id := range statuses {
		cases = append(cases, struct {
			name, orderID, body string
			who                 buyer
			status              int
			code                string
		}{status + " order", id, `{"orderItemId":"` + e.itemID(id, 1) + `"}`, alice, 400, "ORDER_NOT_COMPLETED"})
	}
	for _, tc := range cases {
		res := e.revealBody(tc.who, tc.orderID, tc.body)
		if res.code != tc.status || res.errorCode(t) != tc.code {
			t.Errorf("%s: %d %s, want %d %s", tc.name, res.code, res.body, tc.status, tc.code)
		}
		if strings.Contains(string(res.body), "KEY-") {
			t.Errorf("%s: response holds a code: %s", tc.name, res.body)
		}
	}
	if n := e.count(`SELECT count(*) FROM digital_keys WHERE revealed_at IS NOT NULL`); n != 0 {
		t.Errorf("%d keys stamped revealed by refused requests", n)
	}
}

// Edge case 6.2a: 10 reveals a minute per user, an audit line per reveal,
// and the codes never reach a log.
func TestReveal_RateLimitAndAuditLog(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 1)
	alice := e.buyer("alice")
	o := e.buy(alice, line{productID(1), 1, 1999})
	item := e.itemID(o.id, 1)

	for i := range 10 {
		if res := e.reveal(alice, o.id, item); res.code != http.StatusOK {
			t.Fatalf("reveal %d = %d, want 200", i+1, res.code)
		}
	}
	res := e.reveal(alice, o.id, item)
	if res.code != http.StatusTooManyRequests || res.errorCode(t) != "RATE_LIMITED" || res.header.Get("Retry-After") == "" {
		t.Errorf("11th reveal = %d %s (Retry-After %q), want 429 RATE_LIMITED", res.code, res.body, res.header.Get("Retry-After"))
	}
	bob := e.buyer("bob")
	if res := e.reveal(bob, o.id, item); res.code != http.StatusNotFound {
		t.Errorf("another user = %d, want 404 (not limited by alice's reveals)", res.code)
	}

	logs := e.logs.String()
	if strings.Contains(logs, keyCode(1, 1)) {
		t.Errorf("a code reached the logs:\n%s", logs)
	}
	audits := 0
	for _, l := range strings.Split(logs, "\n") {
		if !strings.Contains(l, `"msg":"keys revealed"`) {
			continue
		}
		audits++
		var entry map[string]any
		if err := json.Unmarshal([]byte(l), &entry); err != nil {
			t.Fatal(err)
		}
		if entry["userId"] != alice.id || entry["orderItemId"] != item || entry["clientIp"] != "203.0.113.7" ||
			entry["requestId"] == "" || entry["requestId"] == nil {
			t.Errorf("audit line = %s", l)
		}
	}
	if audits != 10 {
		t.Errorf("%d audit lines, want one per reveal (10)", audits)
	}
}

// A key that cannot be decrypted fails the whole line: no partial codes, no
// stamp, nothing secret in the answer or the logs.
func TestReveal_UndecryptableKey(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 2)
	alice := e.buyer("alice")
	o := e.buy(alice, line{productID(1), 2, 1999})
	item := e.itemID(o.id, 1)
	e.exec(`
		UPDATE digital_keys SET encrypted_code = '\x01deadbeef'::bytea
		WHERE id = (SELECT id FROM digital_keys WHERE order_item_id = $1 ORDER BY id LIMIT 1)`, item)

	res := e.reveal(alice, o.id, item)
	if res.code != http.StatusInternalServerError || res.errorCode(t) != "INTERNAL" {
		t.Errorf("reveal = %d %s, want 500 INTERNAL", res.code, res.body)
	}
	if strings.Contains(string(res.body), "KEY-") || strings.Contains(e.logs.String(), "KEY-") {
		t.Errorf("a code leaked: body %s", res.body)
	}
	for id, at := range e.revealedAt(item) {
		if at != nil {
			t.Errorf("key %s stamped revealed though the reveal failed", id)
		}
	}
	if !e.alerted("cannot decrypt") {
		t.Errorf("no alert log for the undecryptable key:\n%s", e.logs.String())
	}
}
