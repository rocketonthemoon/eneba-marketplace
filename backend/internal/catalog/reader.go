package catalog

import (
	"context"
	"fmt"

	"github.com/google/uuid"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
)

// Other packages read products through these methods, never with their own
// SQL (specification/ER/database-schema.md, which package owns which table).

// IsActive reports whether id names an active product.
func (s *Service) IsActive(ctx context.Context, id uuid.UUID) (bool, error) {
	conn, err := database.Acquire(ctx, s.pool)
	if err != nil {
		return false, err
	}
	defer conn.Release()

	var ok bool
	err = conn.QueryRow(ctx,
		`SELECT EXISTS (SELECT 1 FROM products WHERE id = $1 AND is_active = true)`, id.String()).Scan(&ok)
	if err != nil {
		return false, fmt.Errorf("check product: %w", err)
	}
	return ok, nil
}

// ActiveSummaries returns the active products among ids, keyed by id.
// Unknown and inactive ids are left out.
func (s *Service) ActiveSummaries(ctx context.Context, ids []uuid.UUID) (map[uuid.UUID]Summary, error) {
	out := make(map[uuid.UUID]Summary, len(ids))
	if len(ids) == 0 {
		return out, nil // no ids would mean "no id filter" to the list query
	}
	conn, err := database.Acquire(ctx, s.pool)
	if err != nil {
		return nil, err
	}
	defer conn.Release()

	sql, args := listQuery(listParams{ids: ids, sort: sortNewest})
	rows, err := queryRows(ctx, conn, sql, args)
	if err != nil {
		return nil, fmt.Errorf("product summaries: %w", err)
	}
	for _, r := range rows {
		r.summary.CoverURL = s.CoverURL(r.coverKey)
		out[r.id] = r.summary
	}
	return out, nil
}
