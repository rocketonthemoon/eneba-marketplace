package orders_test

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/google/uuid"
)

// The dev mock payment page (Payment-provider.md §4): served only with the
// mock provider, for the buyer whose order the session belongs to.

func (e *env) mockPage(b *buyer, method, path string) response {
	e.t.Helper()
	req := httptest.NewRequest(method, "/api/dev/mock-checkout/"+path, nil)
	if method != http.MethodGet {
		req.Header.Set("Origin", origin)
	}
	if b != nil {
		req.AddCookie(b.cookie)
	}
	return e.serve(req)
}

func TestMockCheckout_PageShowsTheOrderAndBothButtons(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 2)
	alice := e.buyer("alice")
	o := e.pending(alice, line{productID(1), 2, 1999})

	res := e.mockPage(&alice, http.MethodGet, o.sessionID)
	if res.code != http.StatusOK || !strings.HasPrefix(res.header.Get("Content-Type"), "text/html") {
		t.Fatalf("page = %d %q", res.code, res.header.Get("Content-Type"))
	}
	page := string(res.body)
	for _, want := range []string{
		`action="/api/dev/mock-checkout/` + o.sessionID + `/pay"`,
		`action="/api/dev/mock-checkout/` + o.sessionID + `/cancel"`,
		"€39.98", "Test payment",
	} {
		if !strings.Contains(page, want) {
			t.Errorf("page lacks %q:\n%s", want, page)
		}
	}
	if res.header.Get("Cache-Control") != "no-store" {
		t.Errorf("Cache-Control = %q, want no-store", res.header.Get("Cache-Control"))
	}
}

func TestMockCheckout_PayCompletesTheOrder(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 2)
	alice := e.buyer("alice")
	o := e.pending(alice, line{productID(1), 2, 1999})

	res := e.mockPage(&alice, http.MethodPost, o.sessionID+"/pay")
	if want := origin + "/orders/" + o.id + "/confirmation"; res.code != http.StatusSeeOther || res.header.Get("Location") != want {
		t.Fatalf("pay = %d → %q, want 303 → %q (%s)", res.code, res.header.Get("Location"), want, res.body)
	}
	if s := e.orderState(o.id); s.status != "COMPLETED" || s.paidCents != 3998 {
		t.Errorf("order = %+v, want COMPLETED and paid 3998 (through the signed webhook)", s)
	}
	if n := e.count(`SELECT count(*) FROM webhook_events WHERE order_id = $1`, o.id); n != 1 {
		t.Errorf("%d webhook events stored, want 1", n)
	}

	// Paying again (a reload or double click) just goes to the order.
	again := e.mockPage(&alice, http.MethodPost, o.sessionID+"/pay")
	if again.code != http.StatusSeeOther || again.header.Get("Location") != res.header.Get("Location") {
		t.Errorf("second pay = %d → %q, want the same redirect", again.code, again.header.Get("Location"))
	}
}

func TestMockCheckout_CancelKeepsTheOrderPending(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 1)
	alice := e.buyer("alice")
	o := e.pending(alice, line{productID(1), 1, 1999})

	res := e.mockPage(&alice, http.MethodPost, o.sessionID+"/cancel")
	if want := origin + "/orders/" + o.id + "/confirmation?cancelled=1"; res.code != http.StatusSeeOther || res.header.Get("Location") != want {
		t.Fatalf("cancel = %d → %q, want 303 → %q", res.code, res.header.Get("Location"), want)
	}
	if s := e.orderState(o.id); s.status != "PENDING" {
		t.Errorf("status = %s, want PENDING (the sweeper expires it later)", s.status)
	}
}

func TestMockCheckout_OnlyTheBuyer(t *testing.T) {
	t.Parallel()
	e := newEnv(t)
	e.product(1, 1999, 1)
	alice, mallory := e.buyer("alice"), e.buyer("mallory")
	o := e.pending(alice, line{productID(1), 1, 1999})

	for _, method := range []string{http.MethodGet, http.MethodPost} {
		for name, path := range map[string]string{
			"page": o.sessionID, "pay": o.sessionID + "/pay", "cancel": o.sessionID + "/cancel",
		} {
			if method == http.MethodGet && name != "page" || method == http.MethodPost && name == "page" {
				continue
			}
			if res := e.mockPage(&mallory, method, path); res.code != http.StatusNotFound {
				t.Errorf("%s by another buyer = %d, want 404", name, res.code)
			}
			if res := e.mockPage(nil, method, path); res.code != http.StatusUnauthorized {
				t.Errorf("%s signed out = %d, want 401", name, res.code)
			}
		}
	}
	if res := e.mockPage(&alice, http.MethodGet, "cs_mock_"+uuid.NewString()); res.code != http.StatusNotFound {
		t.Errorf("unknown session = %d, want 404", res.code)
	}
	if s := e.orderState(o.id); s.status != "PENDING" {
		t.Errorf("status = %s after refused requests, want PENDING", s.status)
	}
}
