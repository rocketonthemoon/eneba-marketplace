package catalog

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
)

// CodeProductNotFound answers an unknown or inactive slug (edge cases 2.3, 2.5).
const CodeProductNotFound = "PRODUCT_NOT_FOUND"

// Config holds what the catalog needs besides the database.
type Config struct {
	// CoverBaseURL is R2_PUBLIC_BASE_URL; coverUrl is it joined with cover_key.
	CoverBaseURL string
	Logger       *slog.Logger
}

// Service serves the catalog endpoints.
type Service struct {
	pool   *pgxpool.Pool
	covers *url.URL
	logger *slog.Logger
}

// New checks the configuration and returns the service.
func New(pool *pgxpool.Pool, c Config) (*Service, error) {
	u, err := url.Parse(c.CoverBaseURL)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return nil, errors.New("catalog: cover base URL must be an absolute http(s) URL")
	}
	logger := c.Logger
	if logger == nil {
		logger = slog.Default()
	}
	return &Service{pool: pool, covers: u, logger: logger}, nil
}

// Register mounts the catalog routes (specification/api-contracts.md, Catalog).
func (s *Service) Register(rt *httpserver.Router) {
	rt.HandleFunc("GET /api/products", s.list)
	rt.HandleFunc("GET /api/products/autocomplete", s.autocomplete)
	rt.HandleFunc("GET /api/products/{slug}", s.detail)
}

// Summary is the ProductSummary wire object.
type Summary struct {
	ID                 string `json:"id"`
	Slug               string `json:"slug"`
	Title              string `json:"title"`
	ProductType        string `json:"productType"`
	Platform           string `json:"platform"`
	Region             string `json:"region"`
	CoverURL           string `json:"coverUrl"`
	PriceCents         int64  `json:"priceCents"`
	OriginalPriceCents *int64 `json:"originalPriceCents"`
	AvailableCount     int    `json:"availableCount"`
}

// Detail is a Summary plus the fields only the product page shows.
type Detail struct {
	Summary
	Publisher       *string  `json:"publisher"`
	Developer       *string  `json:"developer"`
	ReleaseDate     *string  `json:"releaseDate"` // YYYY-MM-DD
	Description     *string  `json:"description"`
	ActivationSteps []string `json:"activationSteps"`
	Genres          []string `json:"genres"` // sorted; empty for gift cards
}

type listResponse struct {
	Products   []Summary `json:"products"`
	NextCursor *string   `json:"nextCursor"`
	HasMore    bool      `json:"hasMore"`
}

type suggestion struct {
	Slug       string `json:"slug"`
	Title      string `json:"title"`
	CoverURL   string `json:"coverUrl"`
	PriceCents int64  `json:"priceCents"`
}

func (s *Service) list(w http.ResponseWriter, r *http.Request) {
	p, err := parseList(r.URL.Query())
	if err != nil {
		httpserver.WriteError(w, r, http.StatusBadRequest, httpserver.CodeValidationFailed, nil)
		return
	}
	s.withConn(w, r, func(conn *pgxpool.Conn) error {
		resp, err := s.runList(r.Context(), conn, p)
		if err != nil {
			return err
		}
		httpserver.WriteJSON(w, http.StatusOK, resp)
		return nil
	})
}

func (s *Service) runList(ctx context.Context, conn querier, p listParams) (listResponse, error) {
	sql, args := listQuery(p)
	rows, err := queryRows(ctx, conn, sql, args)
	if err != nil {
		return listResponse{}, fmt.Errorf("list products: %w", err)
	}
	resp := listResponse{Products: []Summary{}}
	hits := len(rows) // before the extra row is cut off
	if p.ids == nil && len(rows) > p.perPage {
		rows = rows[:p.perPage]
		last := rows[len(rows)-1]
		c, err := encodeCursor(p.sort, p.filterHash(), last.sortValue, last.id)
		if err != nil {
			return listResponse{}, fmt.Errorf("encode cursor: %w", err)
		}
		resp.NextCursor, resp.HasMore = &c, true
	}

	// Typo fallback: a first page of a search with fewer than 3 full-text
	// hits tries word similarity. Its page is used only when it finds more,
	// and it is never mixed with the full-text rows.
	if p.q != "" && p.after == nil && hits < minFallbackHit {
		sql, args := fallbackQuery(p)
		fallback, err := queryRows(ctx, conn, sql, args)
		if err != nil {
			return listResponse{}, fmt.Errorf("typo fallback: %w", err)
		}
		if len(fallback) > len(rows) {
			rows, resp.NextCursor, resp.HasMore = fallback, nil, false
		}
	}

	for _, row := range rows {
		row.summary.CoverURL = s.CoverURL(row.coverKey)
		resp.Products = append(resp.Products, row.summary)
	}
	return resp, nil
}

func (s *Service) autocomplete(w http.ResponseWriter, r *http.Request) {
	q := cleanQuery(r.URL.Query().Get("q"))
	if len([]rune(q)) < 2 {
		httpserver.WriteJSON(w, http.StatusOK, map[string]any{"suggestions": []suggestion{}})
		return
	}
	s.withConn(w, r, func(conn *pgxpool.Conn) error {
		rows, err := conn.Query(r.Context(), autocompleteQuery, q)
		if err != nil {
			return fmt.Errorf("autocomplete: %w", err)
		}
		out, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (suggestion, error) {
			var sg suggestion
			var key string
			err := row.Scan(&sg.Slug, &sg.Title, &key, &sg.PriceCents)
			sg.CoverURL = s.CoverURL(key)
			return sg, err
		})
		if err != nil {
			return fmt.Errorf("autocomplete: %w", err)
		}
		if out == nil {
			out = []suggestion{}
		}
		httpserver.WriteJSON(w, http.StatusOK, map[string]any{"suggestions": out})
		return nil
	})
}

func (s *Service) detail(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	s.withConn(w, r, func(conn *pgxpool.Conn) error {
		var row detailRow
		d := &row.d
		var id uuid.UUID
		err := conn.QueryRow(r.Context(), detailQuery, slug).Scan(&id, &d.Slug, &d.Title, &d.ProductType,
			&d.Platform, &d.Region, &row.coverKey, &d.PriceCents, &d.OriginalPriceCents, &d.AvailableCount,
			&d.Publisher, &d.Developer, &row.releaseDate, &d.Description, &d.ActivationSteps, &d.Genres)
		if errors.Is(err, pgx.ErrNoRows) {
			httpserver.WriteError(w, r, http.StatusNotFound, CodeProductNotFound, nil)
			return nil
		}
		if err != nil {
			return fmt.Errorf("product detail: %w", err)
		}
		d.ID = id.String()
		d.CoverURL = s.CoverURL(row.coverKey)
		if row.releaseDate != nil {
			date := row.releaseDate.Format("2006-01-02")
			d.ReleaseDate = &date
		}
		if d.ActivationSteps == nil {
			d.ActivationSteps = []string{}
		}
		if d.Genres == nil {
			d.Genres = []string{}
		}
		httpserver.WriteJSON(w, http.StatusOK, map[string]any{"product": d})
		return nil
	})
}

// withConn takes a pooled connection (503 when none frees up in time, edge
// case 8.2) and turns an error from fn into 500.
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
	if r.Context().Err() == nil {
		s.logger.Error("catalog request failed", "error", err, "requestId", httpserver.RequestID(r))
	}
	httpserver.WriteError(w, r, http.StatusInternalServerError, httpserver.CodeInternal, nil)
}

// CoverURL returns the public URL of a cover_key (R2_PUBLIC_BASE_URL joined
// with the key). Orders use it for the products of their lines.
func (s *Service) CoverURL(key string) string {
	return s.covers.JoinPath(strings.Split(key, "/")...).String()
}
