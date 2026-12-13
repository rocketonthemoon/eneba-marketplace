package orders

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/auth"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
)

// Order history paging (api-conventions.md §1, US-5.1).
const (
	DefaultPerPage = 20
	MaxPerPage     = 50
	maxCursorBytes = 256 // a time and a UUID, base64 encoded, fit easily
)

// CodeOrderNotFound covers an unknown order and someone else's alike, so the
// answer never confirms that an order exists (edge case 6.1).
const CodeOrderNotFound = "ORDER_NOT_FOUND"

// orderSummary is one row of GET /api/orders (api-contracts.md).
type orderSummary struct {
	ID          uuid.UUID `json:"id"`
	OrderNumber string    `json:"orderNumber"`
	Status      string    `json:"status"`
	TotalCents  int64     `json:"totalCents"`
	ItemCount   int       `json:"itemCount"`
	CreatedAt   time.Time `json:"createdAt"`
}

type orderPage struct {
	Orders     []orderSummary `json:"orders"`
	NextCursor *string        `json:"nextCursor"`
	HasMore    bool           `json:"hasMore"`
}

// position is the keyset cursor: the last row shown. The next page starts
// strictly after it in (created_at DESC, id DESC) order.
type position struct {
	CreatedAt time.Time `json:"t"`
	ID        uuid.UUID `json:"id"`
}

func (p position) encode() (string, error) {
	b, err := json.Marshal(p)
	if err != nil {
		return "", fmt.Errorf("encode order cursor: %w", err)
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}

var errBadCursor = errors.New("bad cursor")

func decodePosition(s string) (position, error) {
	if len(s) > maxCursorBytes {
		return position{}, errBadCursor
	}
	b, err := base64.RawURLEncoding.DecodeString(s)
	if err != nil {
		return position{}, errBadCursor
	}
	var p position
	if err := json.Unmarshal(b, &p); err != nil || p.CreatedAt.IsZero() || p.ID == uuid.Nil {
		return position{}, errBadCursor
	}
	return p, nil
}

// listQuery is a validated GET /api/orders query.
type listQuery struct {
	perPage int
	after   *position
}

func parseListQuery(r *http.Request) (listQuery, []fieldError) {
	q := listQuery{perPage: DefaultPerPage}
	v := r.URL.Query()
	var problems []fieldError
	if s := v.Get("per_page"); s != "" {
		n, err := strconv.Atoi(s)
		if err != nil || n < 1 {
			problems = append(problems, fieldError{Field: "per_page", Reason: "range"})
		} else {
			q.perPage = min(n, MaxPerPage)
		}
	}
	if s := v.Get("cursor"); s != "" {
		p, err := decodePosition(s)
		if err != nil {
			problems = append(problems, fieldError{Field: "cursor", Reason: "format"})
		} else {
			q.after = &p
		}
	}
	return q, problems
}

// list handles GET /api/orders: the caller's orders, newest first.
func (s *Service) list(w http.ResponseWriter, r *http.Request) {
	user, _ := auth.UserFrom(r.Context())
	q, problems := parseListQuery(r)
	if problems != nil {
		httpserver.WriteError(w, r, http.StatusBadRequest, httpserver.CodeValidationFailed, map[string]any{"fields": problems})
		return
	}
	var afterTime *time.Time
	var afterID *uuid.UUID
	if q.after != nil {
		afterTime, afterID = &q.after.CreatedAt, &q.after.ID
	}
	conn, err := database.Acquire(r.Context(), s.pool)
	if err != nil {
		s.failed(w, r, "list orders", err)
		return
	}
	defer conn.Release()

	rows, err := conn.Query(r.Context(), `
		SELECT o.id, o.order_number, o.status, o.total_cents,
		       (SELECT coalesce(sum(i.quantity), 0) FROM order_items i WHERE i.order_id = o.id),
		       o.created_at
		FROM orders o
		WHERE o.user_id = $1
		  AND ($2::timestamptz IS NULL OR (o.created_at, o.id) < ($2::timestamptz, $3::uuid))
		ORDER BY o.created_at DESC, o.id DESC
		LIMIT $4`, user.ID, afterTime, afterID, q.perPage+1)
	if err != nil {
		s.failed(w, r, "list orders", err)
		return
	}
	orders, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (orderSummary, error) {
		var o orderSummary
		err := row.Scan(&o.ID, &o.OrderNumber, &o.Status, &o.TotalCents, &o.ItemCount, &o.CreatedAt)
		o.CreatedAt = o.CreatedAt.UTC()
		return o, err
	})
	if err != nil {
		s.failed(w, r, "list orders", err)
		return
	}

	page := orderPage{Orders: orders}
	if len(orders) > q.perPage {
		page.Orders = orders[:q.perPage]
		last := page.Orders[q.perPage-1]
		c, err := position{CreatedAt: last.CreatedAt, ID: last.ID}.encode()
		if err != nil {
			s.failed(w, r, "list orders", err)
			return
		}
		page.NextCursor, page.HasMore = &c, true
	}
	httpserver.WriteJSON(w, http.StatusOK, page)
}

// orderDetail is GET /api/orders/:id (api-contracts.md). It never holds
// codes: only the reveal endpoint returns them.
type orderDetail struct {
	ID          uuid.UUID   `json:"id"`
	OrderNumber string      `json:"orderNumber"`
	Status      string      `json:"status"`
	TotalCents  int64       `json:"totalCents"`
	Currency    string      `json:"currency"`
	CreatedAt   time.Time   `json:"createdAt"`
	CompletedAt *time.Time  `json:"completedAt"`
	Items       []orderItem `json:"items"`
}

type orderItem struct {
	ID             uuid.UUID   `json:"id"`
	Product        lineProduct `json:"product"`
	Quantity       int         `json:"quantity"`
	UnitPriceCents int64       `json:"unitPriceCents"`
	Revealed       bool        `json:"revealed"`
}

type lineProduct struct {
	ID       uuid.UUID `json:"id"`
	Slug     string    `json:"slug"`
	Title    string    `json:"title"`
	Platform string    `json:"platform"`
	CoverURL string    `json:"coverUrl"`
}

// show handles GET /api/orders/:id. Lines of products deactivated since
// are still shown: the buyer owns those keys.
func (s *Service) show(w http.ResponseWriter, r *http.Request) {
	user, _ := auth.UserFrom(r.Context())
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		httpserver.WriteError(w, r, http.StatusNotFound, CodeOrderNotFound, nil)
		return
	}
	conn, err := database.Acquire(r.Context(), s.pool)
	if err != nil {
		s.failed(w, r, "show order", err)
		return
	}
	defer conn.Release()

	var o orderDetail
	err = conn.QueryRow(r.Context(), `
		SELECT id, order_number, status, total_cents, currency, created_at, completed_at
		FROM orders WHERE id = $1 AND user_id = $2`, id, user.ID).
		Scan(&o.ID, &o.OrderNumber, &o.Status, &o.TotalCents, &o.Currency, &o.CreatedAt, &o.CompletedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		httpserver.WriteError(w, r, http.StatusNotFound, CodeOrderNotFound, nil)
		return
	}
	if err != nil {
		s.failed(w, r, "show order", err)
		return
	}
	o.CreatedAt = o.CreatedAt.UTC()
	if o.CompletedAt != nil {
		t := o.CompletedAt.UTC()
		o.CompletedAt = &t
	}

	rows, err := conn.Query(r.Context(), `
		SELECT i.id, p.id, p.slug, p.title, p.platform, p.cover_key, i.quantity, i.unit_price_cents,
		       EXISTS (SELECT 1 FROM digital_keys k WHERE k.order_item_id = i.id AND k.revealed_at IS NOT NULL)
		FROM order_items i JOIN products p ON p.id = i.product_id
		WHERE i.order_id = $1
		ORDER BY p.title, i.id`, o.ID)
	if err != nil {
		s.failed(w, r, "show order", err)
		return
	}
	o.Items, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (orderItem, error) {
		var (
			l        orderItem
			coverKey string
		)
		err := row.Scan(&l.ID, &l.Product.ID, &l.Product.Slug, &l.Product.Title, &l.Product.Platform,
			&coverKey, &l.Quantity, &l.UnitPriceCents, &l.Revealed)
		l.Product.CoverURL = s.coverURL(coverKey)
		return l, err
	})
	if err != nil {
		s.failed(w, r, "show order", err)
		return
	}
	httpserver.WriteJSON(w, http.StatusOK, map[string]orderDetail{"order": o})
}
