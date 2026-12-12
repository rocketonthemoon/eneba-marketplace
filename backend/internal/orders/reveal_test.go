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

type revealRequest struct {
	who     buyer
	orderID string
	body    string
}

// reveal sends POST /api/orders/:id/keys/reveal for one line.
func (e *env) reveal(b buyer, orderID, itemID string) response {
	e.t.Helper()
	return e.sendReveal(revealRequest{who: b, orderID: orderID, body: `{"orderItemId":"` + itemID + `"}`})
}

func (e *env) sendReveal(r revealRequest) response {
	e.t.Helper()
	req := httptest.NewRequest(http.MethodPost, "/api/orders/"+r.orderID+"/keys/reveal", strings.NewReader(r.body))
	req.Header.Set("Origin", origin)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Forwarded-For", "203.0.113.7")
	req.AddCookie(r.who.cookie)
	return e.serve(req)
}

type revealed struct {
	OrderItemID     string   `json:"orderItemId"`
	Codes           []string `json:"codes"`
	ActivationSteps []string `json:"activationSteps"`
}

func (e *env) mustReveal(b buyer, o order, itemID string) revealed {
	e.t.Helper()
	res := e.reveal(b, o.id, itemID)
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

func assertStampPresence(t *testing.T, stamps map[string]*time.Time, wantStamped bool) {
	t.Helper()
	for id, at := range stamps {
		if wantStamped && at == nil {
			t.Errorf("key %s: revealed_at not stamped", id)
		}
		if !wantStamped && at != nil {
			t.Errorf("key %s: revealed_at unexpectedly stamped", id)
		}
	}
}

func assertRevealedMatch(t *testing.T, got, want revealed) {
	t.Helper()
	if got.OrderItemID != want.OrderItemID {
		t.Errorf("orderItemId = %q, want %q", got.OrderItemID, want.OrderItemID)
	}
	if !slices.Equal(got.Codes, want.Codes) {
		t.Errorf("codes = %v, want %v", got.Codes, want.Codes)
	}
	if !slices.Equal(got.ActivationSteps, want.ActivationSteps) {
		t.Errorf("activationSteps = %v, want %v", got.ActivationSteps, want.ActivationSteps)
	}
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
	item1 := e.itemID(o.id, 1)
	item2 := e.itemID(o.id, 2)

	got := e.mustReveal(alice, o, item1)
	assertRevealedMatch(t, got, revealed{
		OrderItemID:     item1,
		Codes:           []string{keyCode(1, 1), keyCode(1, 2)},
		ActivationSteps: []string{"Open Steam", "Games → Activate a Product", "Enter the key"},
	})
	assertStampPresence(t, e.revealedAt(item1), true)
	assertStampPresence(t, e.revealedAt(item2), false)

	steps := e.mustReveal(alice, o, item2).ActivationSteps
	if steps == nil || len(steps) != 0 {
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

	first := e.mustReveal(alice, o, item)
	stamps := e.revealedAt(item)
	again := e.mustReveal(alice, o, item)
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
	if got := e.mustReveal(alice, o, item); !slices.Contains(got.Codes, "REPLACED-CODE") {
		t.Errorf("codes after the ciphertext changed = %v, want REPLACED-CODE among them (decrypt every time)", got.Codes)
	}
}

type revealRefusalCase struct {
	name   string
	req    revealRequest
	status int
	code   string
}

func (e *env) seedNonCompletedOrders(b buyer) map[string]string {
	e.t.Helper()
	statuses := map[string]string{}
	for _, status := range []string{"EXPIRED", "NEEDS_FULFILLMENT", "PENDING"} { // PENDING last: 2 unpaid at most
		o := e.pending(b, line{productID(1), 1, 1999})
		if status != "PENDING" {
			e.exec(`
				UPDATE digital_keys SET status = 'AVAILABLE', order_item_id = NULL, reserved_until = NULL
				WHERE order_item_id = $1`, e.itemID(o.id, 1))
			e.exec(`UPDATE orders SET status = $2, status_reason = CASE WHEN $2 = 'NEEDS_FULFILLMENT' THEN 'NO_KEYS' END
				WHERE id = $1`, o.id, status)
		}
		statuses[status] = o.id
	}
	return statuses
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

	cases := []revealRefusalCase{
		{"someone else's order (IDOR)", revealRequest{mallory, done.id, `{"orderItemId":"` + doneItem + `"}`}, 404, "ORDER_NOT_FOUND"},
		{"unknown order", revealRequest{alice, uuid.NewString(), `{"orderItemId":"` + doneItem + `"}`}, 404, "ORDER_NOT_FOUND"},
		{"malformed order id", revealRequest{alice, "not-a-uuid", `{"orderItemId":"` + doneItem + `"}`}, 404, "ORDER_NOT_FOUND"},
		{"line of another order", revealRequest{alice, done.id, `{"orderItemId":"` + otherItem + `"}`}, 404, "ORDER_NOT_FOUND"},
		{"unknown line", revealRequest{alice, done.id, `{"orderItemId":"` + uuid.NewString() + `"}`}, 404, "ORDER_NOT_FOUND"},
		{"missing line", revealRequest{alice, done.id, `{}`}, 400, "VALIDATION_FAILED"},
		{"malformed line", revealRequest{alice, done.id, `{"orderItemId":"x"}`}, 400, "VALIDATION_FAILED"},
		{"not JSON", revealRequest{alice, done.id, `orderItemId`}, 400, "VALIDATION_FAILED"},
	}
	for status, id := range e.seedNonCompletedOrders(alice) {
		cases = append(cases, revealRefusalCase{
			name:   status + " order",
			req:    revealRequest{alice, id, `{"orderItemId":"` + e.itemID(id, 1) + `"}`},
			status: 400,
			code:   "ORDER_NOT_COMPLETED",
		})
	}
	for _, tc := range cases {
		res := e.sendReveal(tc.req)
		res.assertError(t, tc.status, tc.code)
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
	res.assertError(t, http.StatusTooManyRequests, "RATE_LIMITED")
	if res.header.Get("Retry-After") == "" {
		t.Errorf("11th reveal missing Retry-After header")
	}
	bob := e.buyer("bob")
	if res := e.reveal(bob, o.id, item); res.code != http.StatusNotFound {
		t.Errorf("another user = %d, want 404 (not limited by alice's reveals)", res.code)
	}

	e.verifyRevealAuditLogs(alice, item, 10)
}

func (e *env) verifyRevealAuditLogs(b buyer, itemID string, wantCount int) {
	e.t.Helper()
	logs := e.logs.String()
	if strings.Contains(logs, keyCode(1, 1)) {
		e.t.Errorf("a code reached the logs:\n%s", logs)
	}
	audits := 0
	for _, l := range strings.Split(logs, "\n") {
		if !strings.Contains(l, `"msg":"keys revealed"`) {
			continue
		}
		audits++
		assertAuditLogEntry(e.t, l, b, itemID)
	}
	if audits != wantCount {
		e.t.Errorf("%d audit lines, want %d", audits, wantCount)
	}
}

func assertAuditLogEntry(t *testing.T, rawLine string, b buyer, itemID string) {
	t.Helper()
	var entry map[string]any
	if err := json.Unmarshal([]byte(rawLine), &entry); err != nil {
		t.Fatal(err)
	}
	if entry["userId"] != b.id || entry["orderItemId"] != itemID {
		t.Errorf("audit actor/item = %s", rawLine)
	}
	if entry["clientIp"] != "203.0.113.7" {
		t.Errorf("audit clientIp = %s", rawLine)
	}
	reqID, _ := entry["requestId"].(string)
	if reqID == "" {
		t.Errorf("audit requestId missing = %s", rawLine)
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
	res.assertError(t, http.StatusInternalServerError, "INTERNAL")
	if strings.Contains(string(res.body), "KEY-") || strings.Contains(e.logs.String(), "KEY-") {
		t.Errorf("a code leaked: body %s", res.body)
	}
	assertStampPresence(t, e.revealedAt(item), false)
	if !e.alerted("cannot decrypt") {
		t.Errorf("no alert log for the undecryptable key:\n%s", e.logs.String())
	}
}
