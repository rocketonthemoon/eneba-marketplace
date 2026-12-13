package httpserver

import (
	"log/slog"
	"net/http"
	"time"
)

// Limits from specification/api-conventions.md §8.
const (
	readHeaderTimeout = 5 * time.Second
	readTimeout       = 15 * time.Second
	writeTimeout      = 30 * time.Second // covers the 25 s checkout deadline
	idleTimeout       = 60 * time.Second
	requestTimeout    = 15 * time.Second
	checkoutTimeout   = 25 * time.Second // includes the 10 s provider call
	maxBodyBytes      = 64 << 10         // 64 KB
)

// Options configures the middleware chain.
type Options struct {
	FrontendOrigin     string // exact origin allowed on non-GET requests
	TrustedProxyHops   int    // see ClientIP
	RateLimitPerMinute int    // per client IP on /api routes; 0 means 60
	Logger             *slog.Logger
	Now                func() time.Time // the rate limiter's clock; nil means time.Now
}

// NewHandler wraps the router in the middleware every request goes through,
// outermost first: request id, access log, panic recovery, security headers,
// per-IP rate limit, Origin check, body cap, request deadline.
func NewHandler(opts Options, rt *Router) http.Handler {
	logger := opts.Logger
	if logger == nil {
		logger = slog.Default()
	}
	var h http.Handler = rt
	h = withDeadline(h, requestTimeout)
	h = withBodyLimit(h, maxBodyBytes)
	h = withOriginCheck(h, opts.FrontendOrigin)
	perMinute := opts.RateLimitPerMinute
	if perMinute <= 0 {
		perMinute = defaultPerMinute
	}
	h = withIPRateLimit(h, perMinute, opts.TrustedProxyHops, opts.Now)
	h = withSecurityHeaders(h)
	h = withRecovery(h, logger)
	h = withAccessLog(h, logger, opts.TrustedProxyHops)
	h = withRequestID(h)
	return h
}

// NewServer returns an http.Server with the timeouts from api-conventions §8.
func NewServer(addr string, h http.Handler) *http.Server {
	return &http.Server{
		Addr:              addr,
		Handler:           h,
		ReadHeaderTimeout: readHeaderTimeout,
		ReadTimeout:       readTimeout,
		WriteTimeout:      writeTimeout,
		IdleTimeout:       idleTimeout,
	}
}
