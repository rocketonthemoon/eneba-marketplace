package orders

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/auth"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/payment"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
)

// Checkout rules from orders.md §1–3 and api-conventions.md §5.
const (
	// ReservationTime is how long reserved keys wait for payment.
	ReservationTime = 15 * time.Minute
	// providerSessionAfterExpiry: the provider session ends this long after
	// the order's expires_at. Fixed per order, so a retry sends an identical
	// request; and still above the provider's 30-minute minimum at any
	// retry inside the reservation (orders.md §2).
	providerSessionAfterExpiry = payment.MinSessionLifetime + time.Minute
	// MaxPendingOrders stops one account holding a product's whole stock (edge case 5.7e).
	MaxPendingOrders = 2
	// MaxLines and MaxQuantity match the cart caps (US-4.1).
	MaxLines    = 50
	MaxQuantity = 10
	// CheckoutPerMinute is the per-user rate limit on checkout.
	CheckoutPerMinute = 10
	// WaiverVersion names the EU withdrawal-waiver text the buyer accepted.
	WaiverVersion = "eu-digital-waiver-v1"
)

// Error codes this package writes (api-conventions.md §2).
const (
	CodeWaiverRequired        = "WAIVER_REQUIRED"
	CodeProductNotFound       = "PRODUCT_NOT_FOUND"
	CodeOutOfStock            = "OUT_OF_STOCK"
	CodePriceChanged          = "PRICE_CHANGED"
	CodePendingOrderLimit     = "PENDING_ORDER_LIMIT"
	CodeOrderAlreadyFinalized = "ORDER_ALREADY_FINALIZED"
	CodeIdempotencyKeyReused  = "IDEMPOTENCY_KEY_REUSED"
)

// Config is what cmd/api hands the service.
type Config struct {
	// Provider creates and expires checkout sessions; orders only ever
	// talks to it through this interface.
	Provider payment.PaymentProvider
	// FrontendOrigin builds the return URLs, /orders/:id/confirmation (US-4.3).
	FrontendOrigin string
	// Logger defaults to slog.Default().
	Logger *slog.Logger
}

// Service serves the order endpoints.
type Service struct {
	pool     *pgxpool.Pool
	provider payment.PaymentProvider
	origin   string
	logger   *slog.Logger
	limiter  *httpserver.Limiter
}

// New returns the service.
func New(pool *pgxpool.Pool, cfg Config) *Service {
	logger := cfg.Logger
	if logger == nil {
		logger = slog.Default()
	}
	return &Service{
		pool:     pool,
		provider: cfg.Provider,
		origin:   cfg.FrontendOrigin,
		logger:   logger,
		limiter:  httpserver.NewLimiter(CheckoutPerMinute, nil),
	}
}

// Register mounts the order routes. guard must answer 401 unless a user is
// signed in (auth.Authenticate around auth.RequireUser); the per-user limit
// runs inside it, where the user is known.
func (s *Service) Register(rt *httpserver.Router, guard func(http.Handler) http.Handler) {
	perUser := httpserver.PerUser(s.limiter, func(r *http.Request) string {
		u, ok := auth.UserFrom(r.Context())
		if !ok {
			return ""
		}
		return u.ID.String()
	})
	rt.Handle("POST /api/orders/checkout", guard(perUser(http.HandlerFunc(s.checkout))))
}
