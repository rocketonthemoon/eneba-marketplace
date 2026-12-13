package wishlist

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/auth"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/catalog"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
)

// MaxItems is the most products one buyer can save (api-contracts.md).
const MaxItems = 100

// Products is what the wishlist needs from the catalog, which owns products.
type Products interface {
	IsActive(ctx context.Context, id uuid.UUID) (bool, error)
	ActiveSummaries(ctx context.Context, ids []uuid.UUID) (map[uuid.UUID]catalog.Summary, error)
}

// Service serves the wishlist endpoints.
type Service struct {
	pool     *pgxpool.Pool
	products Products
	logger   *slog.Logger
}

// New returns the service. A nil logger means slog.Default().
func New(pool *pgxpool.Pool, products Products, logger *slog.Logger) *Service {
	if logger == nil {
		logger = slog.Default()
	}
	return &Service{pool: pool, products: products, logger: logger}
}

// Register mounts the wishlist routes. guard must answer 401 unless a user
// is signed in (auth.Authenticate around auth.RequireUser).
func (s *Service) Register(rt *httpserver.Router, guard func(http.Handler) http.Handler) {
	rt.Handle("GET /api/wishlist", guard(http.HandlerFunc(s.list)))
	rt.Handle("POST /api/wishlist", guard(http.HandlerFunc(s.add)))
	rt.Handle("DELETE /api/wishlist/{product_id}", guard(http.HandlerFunc(s.remove)))
}

type item struct {
	Product catalog.Summary `json:"product"`
	AddedAt time.Time       `json:"addedAt"`
}

// list returns the buyer's saved products, newest first. Products
// deactivated since are left out (edge case 3.3); out-of-stock ones stay.
func (s *Service) list(w http.ResponseWriter, r *http.Request) {
	user, _ := auth.UserFrom(r.Context())
	s.withConn(w, r, func(conn *pgxpool.Conn) error {
		rows, err := conn.Query(r.Context(), `
			SELECT product_id, created_at FROM wishlists
			WHERE user_id = $1
			ORDER BY created_at DESC, product_id DESC
			LIMIT $2`, user.ID, MaxItems)
		if err != nil {
			return fmt.Errorf("list wishlist: %w", err)
		}
		type saved struct {
			id    uuid.UUID
			added time.Time
		}
		entries, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (saved, error) {
			var e saved
			err := row.Scan(&e.id, &e.added)
			return e, err
		})
		if err != nil {
			return fmt.Errorf("list wishlist: %w", err)
		}
		conn.Release() // the catalog takes its own connection

		ids := make([]uuid.UUID, len(entries))
		for i, e := range entries {
			ids[i] = e.id
		}
		products, err := s.products.ActiveSummaries(r.Context(), ids)
		if err != nil {
			return err
		}
		items := []item{}
		for _, e := range entries {
			if p, ok := products[e.id]; ok {
				items = append(items, item{Product: p, AddedAt: e.added.UTC()})
			}
		}
		httpserver.WriteJSON(w, http.StatusOK, map[string]any{"items": items})
		return nil
	})
}

type addRequest struct {
	ProductID string `json:"productId"`
}

// add saves a product. Adding one already saved is a success (edge case 3.1).
func (s *Service) add(w http.ResponseWriter, r *http.Request) {
	user, _ := auth.UserFrom(r.Context())
	var req addRequest
	if !httpserver.DecodeJSON(w, r, &req) {
		return
	}
	productID, err := uuid.Parse(req.ProductID)
	if err != nil {
		httpserver.WriteError(w, r, http.StatusBadRequest, httpserver.CodeValidationFailed, badField("productId"))
		return
	}
	active, err := s.products.IsActive(r.Context(), productID)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if !active {
		httpserver.WriteError(w, r, http.StatusNotFound, catalog.CodeProductNotFound, nil)
		return
	}

	s.withConn(w, r, func(conn *pgxpool.Conn) error {
		full, err := s.insert(r.Context(), conn, user.ID, productID)
		var pgErr *pgconn.PgError
		switch {
		case errors.As(err, &pgErr) && pgErr.Code == "23503": // product deleted meanwhile
			httpserver.WriteError(w, r, http.StatusNotFound, catalog.CodeProductNotFound, nil)
		case err != nil:
			return err
		case full:
			httpserver.WriteError(w, r, http.StatusBadRequest, httpserver.CodeValidationFailed,
				map[string]any{"limit": MaxItems})
		default:
			httpserver.WriteJSON(w, http.StatusOK, map[string]string{"productId": productID.String()})
		}
		return nil
	})
}

// insert adds the row unless the wishlist is full. A per-user advisory lock
// makes the count and the insert one step, so two adds racing at 99 items
// can't both succeed.
func (s *Service) insert(ctx context.Context, conn *pgxpool.Conn, userID, productID uuid.UUID) (full bool, err error) {
	err = pgx.BeginFunc(ctx, conn, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended('wishlist:' || $1::text, 0))`, userID); err != nil {
			return err
		}
		var saved bool
		var count int
		if err := tx.QueryRow(ctx, `
			SELECT count(*), coalesce(bool_or(product_id = $2), false)
			FROM wishlists WHERE user_id = $1`, userID, productID).Scan(&count, &saved); err != nil {
			return err
		}
		if saved {
			return nil
		}
		if count >= MaxItems {
			full = true
			return nil
		}
		_, err := tx.Exec(ctx, `
			INSERT INTO wishlists (user_id, product_id) VALUES ($1, $2)
			ON CONFLICT DO NOTHING`, userID, productID)
		return err
	})
	if err != nil {
		return false, fmt.Errorf("add to wishlist: %w", err)
	}
	return full, nil
}

// remove deletes a saved product; removing one that isn't there is a success.
func (s *Service) remove(w http.ResponseWriter, r *http.Request) {
	user, _ := auth.UserFrom(r.Context())
	productID, err := uuid.Parse(r.PathValue("product_id"))
	if err != nil {
		httpserver.WriteError(w, r, http.StatusBadRequest, httpserver.CodeValidationFailed, badField("product_id"))
		return
	}
	s.withConn(w, r, func(conn *pgxpool.Conn) error {
		if _, err := conn.Exec(r.Context(),
			`DELETE FROM wishlists WHERE user_id = $1 AND product_id = $2`, user.ID, productID); err != nil {
			return fmt.Errorf("remove from wishlist: %w", err)
		}
		w.WriteHeader(http.StatusNoContent)
		return nil
	})
}

// badField is the VALIDATION_FAILED details for one malformed field
// (api-conventions.md §2).
func badField(name string) map[string]any {
	return map[string]any{"fields": []map[string]string{{"field": name, "reason": "format"}}}
}

// withConn takes a pooled connection (503 when none frees up in time, edge
// case 8.2) and turns an error from fn into 500. fn may release the
// connection early; a second Release is harmless.
func (s *Service) withConn(w http.ResponseWriter, r *http.Request, fn func(*pgxpool.Conn) error) {
	conn, err := database.Acquire(r.Context(), s.pool)
	if errors.Is(err, database.ErrBusy) {
		httpserver.WriteError(w, r, http.StatusServiceUnavailable, httpserver.CodeServiceUnavailable, nil)
		return
	}
	if err != nil {
		s.fail(w, r, err)
		return
	}
	defer conn.Release()
	if err := fn(conn); err != nil {
		s.fail(w, r, err)
	}
}

func (s *Service) fail(w http.ResponseWriter, r *http.Request, err error) {
	if errors.Is(err, database.ErrBusy) {
		httpserver.WriteError(w, r, http.StatusServiceUnavailable, httpserver.CodeServiceUnavailable, nil)
		return
	}
	if r.Context().Err() == nil {
		s.logger.Error("wishlist request failed", "error", err, "requestId", httpserver.RequestID(r))
	}
	httpserver.WriteError(w, r, http.StatusInternalServerError, httpserver.CodeInternal, nil)
}
