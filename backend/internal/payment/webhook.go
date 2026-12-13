package payment

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
)

// CodeInvalidSignature answers a webhook whose signature does not verify (US-4.4).
const CodeInvalidSignature = "INVALID_SIGNATURE"

// signatureHeader carries the signature for both adapters (Stripe's scheme).
const signatureHeader = "Stripe-Signature"

// Fulfiller applies a payment result to an order inside the webhook's
// transaction (orders.md §4). The orders service implements it; payment never
// imports orders (project-structure.md §2.3).
type Fulfiller interface {
	// MarkPaid handles a paid session: s carries the amount, currency and
	// payment id to check and store.
	MarkPaid(ctx context.Context, tx pgx.Tx, orderID uuid.UUID, s CheckoutSession) error
	// MarkFailed handles an expired session.
	MarkFailed(ctx context.Context, tx pgx.Tx, orderID uuid.UUID) error
}

// WebhookDeps is what the webhook endpoint needs.
type WebhookDeps struct {
	Pool      *pgxpool.Pool
	Provider  PaymentProvider
	Fulfiller Fulfiller
	Logger    *slog.Logger
}

type webhook struct{ WebhookDeps }

// RegisterWebhook mounts POST /api/webhooks/payment. The route has no session
// or Origin check and no per-IP limit; the signature is its only
// authentication (orders.md §5). httpserver already caps the body at 64 KB.
func RegisterWebhook(rt *httpserver.Router, d WebhookDeps) {
	rt.Handle("POST /api/webhooks/payment", &webhook{d})
}

func (h *webhook) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(r.Body) // the raw bytes: re-encoded JSON would not verify
	if err != nil {
		if _, ok := errors.AsType[*http.MaxBytesError](err); ok {
			httpserver.WriteError(w, r, http.StatusRequestEntityTooLarge, httpserver.CodePayloadTooLarge, nil)
			return
		}
		httpserver.WriteError(w, r, http.StatusBadRequest, httpserver.CodeValidationFailed, nil)
		return
	}
	ev, err := h.Provider.VerifyWebhook(body, r.Header.Get(signatureHeader))
	if errors.Is(err, ErrInvalidSignature) {
		h.Logger.WarnContext(r.Context(), "invalid webhook signature", "provider", h.Provider.Name())
		httpserver.WriteError(w, r, http.StatusForbidden, CodeInvalidSignature, nil)
		return
	}
	if err != nil {
		// Signed by the provider but not an event we can read: a retry sends
		// the same bytes, so it is refused, not stored.
		h.Logger.WarnContext(r.Context(), "unreadable webhook event", "provider", h.Provider.Name(), "error", err)
		httpserver.WriteError(w, r, http.StatusBadRequest, httpserver.CodeValidationFailed, nil)
		return
	}

	if err := h.process(r.Context(), ev, body); err != nil {
		status, code := http.StatusInternalServerError, httpserver.CodeInternal
		if errors.Is(err, database.ErrBusy) {
			status, code = http.StatusServiceUnavailable, httpserver.CodeServiceUnavailable
		}
		h.Logger.ErrorContext(r.Context(), "webhook failed; the provider will retry",
			"alert", true, "provider", h.Provider.Name(), "event_id", oneLine(ev.ID), "event_type", oneLine(ev.Type), "error", err)
		httpserver.WriteError(w, r, status, code, nil)
		return
	}
	httpserver.WriteJSON(w, http.StatusOK, map[string]bool{"received": true})
}

// process stores the event and applies it in one transaction, so a failed
// fulfilment rolls back the dedup row too and the provider's retry is
// processed instead of being swallowed as a duplicate (edge case 5.6).
func (h *webhook) process(ctx context.Context, ev Event, body []byte) error {
	conn, err := database.Acquire(ctx, h.Pool)
	if err != nil {
		return err
	}
	defer conn.Release()

	var ref *uuid.UUID // client_reference_id, when it is a well-formed order id
	if ev.Session != nil {
		if id, err := uuid.Parse(ev.Session.OrderID); err == nil {
			ref = &id
		}
	}
	return pgx.BeginFunc(ctx, conn, func(tx pgx.Tx) error {
		var orderID *uuid.UUID
		err := tx.QueryRow(ctx, `
			INSERT INTO webhook_events (provider, event_id, event_type, order_id, payload)
			VALUES ($1, $2, $3, (SELECT id FROM orders WHERE id = $4 AND provider = $1), $5::jsonb)
			ON CONFLICT (provider, event_id) DO NOTHING
			RETURNING order_id`,
			h.Provider.Name(), ev.ID, ev.Type, ref, string(body)).Scan(&orderID)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil // a duplicate delivery: already handled
		}
		if err != nil {
			return fmt.Errorf("store webhook event: %w", err)
		}

		success := ev.Type == EventSessionCompleted && ev.Session != nil && ev.Session.Paid
		failure := ev.Type == EventSessionExpired && ev.Session != nil
		if !success && !failure {
			return nil // stored and ignored (orders.md §5)
		}
		if orderID == nil {
			// A valid signature but no such order: retrying won't help, but a
			// person must look (orders.md §5, operations.md §6).
			h.Logger.ErrorContext(ctx, "webhook for an unknown order", "alert", true, "provider", h.Provider.Name(),
				"event_id", oneLine(ev.ID), "event_type", oneLine(ev.Type), "client_reference_id", oneLine(ev.Session.OrderID))
			return nil
		}
		if success {
			return h.Fulfiller.MarkPaid(ctx, tx, *orderID, *ev.Session)
		}
		return h.Fulfiller.MarkFailed(ctx, tx, *orderID)
	})
}

// oneLine drops line breaks from a value the provider sent before it is
// logged. The JSON log handler escapes them anyway; this keeps a value from
// even looking like the start of another line.
func oneLine(s string) string {
	return strings.ReplaceAll(strings.ReplaceAll(s, "\n", ""), "\r", "")
}
