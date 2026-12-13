package orders

import (
	"errors"
	"log/slog"
	"net/http"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/auth"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/keyvault"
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
	// Vault decrypts keys on every reveal (orders.md §7).
	Vault *keyvault.Vault
	// CoverURL turns a product's cover_key into its public URL.
	CoverURL func(coverKey string) string
	// ProxyTrust finds the client IP for the reveal audit line
	// (api-conventions.md §5).
	ProxyTrust httpserver.ProxyTrust
	// Logger defaults to slog.Default().
	Logger *slog.Logger
	// Now returns the current time for rate limiters; defaults to time.Now.
	Now func() time.Time
}

type inFlightCall struct {
	done chan struct{}
	ans  answer
	err  error
}

// Service serves the order endpoints.
type Service struct {
	pool     *pgxpool.Pool
	provider payment.PaymentProvider
	vault    *keyvault.Vault
	coverURL func(string) string
	origin   string
	trust    httpserver.ProxyTrust
	logger   *slog.Logger
	// Per-user limits (api-conventions.md §5).
	checkoutLimit, orderLimit, revealLimit *httpserver.Limiter
	sessionMu                              sync.Mutex
	inFlight                               map[uuid.UUID]*inFlightCall
}

// New returns the service. Provider, Vault and CoverURL are required.
func New(pool *pgxpool.Pool, cfg Config) (*Service, error) {
	switch {
	case cfg.Provider == nil:
		return nil, errors.New("orders: a payment provider is required")
	case cfg.Vault == nil:
		return nil, errors.New("orders: a key vault is required")
	case cfg.CoverURL == nil:
		return nil, errors.New("orders: a cover URL function is required")
	}
	logger := cfg.Logger
	if logger == nil {
		logger = slog.Default()
	}
	return &Service{
		pool:          pool,
		provider:      cfg.Provider,
		vault:         cfg.Vault,
		coverURL:      cfg.CoverURL,
		origin:        cfg.FrontendOrigin,
		trust:         cfg.ProxyTrust,
		logger:        logger,
		checkoutLimit: httpserver.NewLimiter(CheckoutPerMinute, cfg.Now),
		orderLimit:    httpserver.NewLimiter(OrderPerMinute, cfg.Now),
		revealLimit:   httpserver.NewLimiter(RevealPerMinute, cfg.Now),
		inFlight:      make(map[uuid.UUID]*inFlightCall),
	}, nil
}

// Register mounts the order routes. guard must answer 401 unless a user is
// signed in (auth.Authenticate around auth.RequireUser); the per-user limits
// run inside it, where the user is known. GET /api/orders has only the
// global per-IP limit.
func (s *Service) Register(rt *httpserver.Router, guard func(http.Handler) http.Handler) {
	perUser := func(l *httpserver.Limiter, h http.HandlerFunc) http.Handler {
		return guard(httpserver.PerUser(l, userKey)(h))
	}
	rt.Handle("POST /api/orders/checkout", perUser(s.checkoutLimit, s.checkout))
	rt.Handle("GET /api/orders", guard(http.HandlerFunc(s.list)))
	rt.Handle("GET /api/orders/{id}", perUser(s.orderLimit, s.show))
	rt.Handle("POST /api/orders/{id}/keys/reveal", perUser(s.revealLimit, s.reveal))
}

func userKey(r *http.Request) string {
	u, ok := auth.UserFrom(r.Context())
	if !ok {
		return ""
	}
	return u.ID.String()
}
