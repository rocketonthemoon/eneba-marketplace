package httpserver

import (
	"context"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
)

type ctxKey int

const (
	requestIDKey ctxKey = iota
	logInfoKey
)

// webhookPath is exempt from the Origin check: it is server-to-server and
// protected by an HMAC signature instead (api-conventions.md §4).
const webhookPath = "/api/webhooks/payment"

// checkoutPath gets a longer deadline than other routes (api-conventions.md §8).
const checkoutPath = "/api/orders/checkout"

// maxClientRequestID caps the untrusted client id before it is logged.
const maxClientRequestID = 64

// RequestID returns the id the server generated for this request.
func RequestID(r *http.Request) string {
	id, _ := r.Context().Value(requestIDKey).(string)
	return id
}

// withRequestID gives every request a new UUIDv7. An incoming X-Request-ID
// is never trusted; the access log records it as client_request_id.
func withRequestID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := uuid.Must(uuid.NewV7()).String()
		w.Header().Set("X-Request-ID", id)
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), requestIDKey, id)))
	})
}

// logInfo lets inner layers (the router) report facts to the access log.
type logInfo struct {
	route string
}

func logInfoFrom(ctx context.Context) *logInfo {
	info, _ := ctx.Value(logInfoKey).(*logInfo)
	return info
}

// statusWriter remembers the status code a handler wrote.
type statusWriter struct {
	http.ResponseWriter
	status int
}

func (sw *statusWriter) WriteHeader(status int) {
	if sw.status == 0 {
		sw.status = status
	}
	sw.ResponseWriter.WriteHeader(status)
}

func (sw *statusWriter) Write(b []byte) (int, error) {
	if sw.status == 0 {
		sw.status = http.StatusOK
	}
	return sw.ResponseWriter.Write(b)
}

func (sw *statusWriter) Unwrap() http.ResponseWriter { return sw.ResponseWriter }

// withAccessLog writes one JSON line per request (operations.md §6). It never
// logs bodies, cookies or the Authorization header.
func withAccessLog(next http.Handler, logger *slog.Logger, trust ProxyTrust) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		info := &logInfo{}
		sw := &statusWriter{ResponseWriter: w}
		next.ServeHTTP(sw, r.WithContext(context.WithValue(r.Context(), logInfoKey, info)))

		status := sw.status
		if status == 0 {
			status = http.StatusOK
		}
		attrs := []slog.Attr{
			slog.String("request_id", RequestID(r)),
			slog.String("method", r.Method),
			slog.String("route", info.route),
			slog.Int("status", status),
			slog.Int64("latency_ms", time.Since(start).Milliseconds()),
			slog.String("client_ip", logSafe(ClientIP(r, trust))),
		}
		if cid := clientRequestID(r); cid != "" {
			attrs = append(attrs, slog.String("client_request_id", cid))
		}
		logger.LogAttrs(r.Context(), slog.LevelInfo, "request", attrs...)
	})
}

// logSafe removes line breaks from a value that came from the request. The
// JSON handler already escapes them; this keeps every log sink safe even if
// the handler changes, and is what CodeQL recognises.
func logSafe(s string) string {
	s = strings.ReplaceAll(s, "\r", "")
	return strings.ReplaceAll(s, "\n", "")
}

// clientRequestID returns the untrusted incoming X-Request-ID, made safe to
// log: line breaks removed, at most maxClientRequestID bytes.
func clientRequestID(r *http.Request) string {
	cid := logSafe(r.Header.Get("X-Request-ID"))
	if len(cid) > maxClientRequestID {
		cid = cid[:maxClientRequestID]
	}
	return cid
}

// withRecovery turns a panic into 500 INTERNAL; the details go to the log only.
func withRecovery(next http.Handler, logger *slog.Logger) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			rec := recover()
			if rec == nil {
				return
			}
			if rec == http.ErrAbortHandler { //nolint:errorlint // sentinel compared by identity, as net/http does
				panic(rec)
			}
			logger.LogAttrs(r.Context(), slog.LevelError, "panic",
				slog.String("request_id", RequestID(r)),
				slog.Any("panic", rec),
			)
			WriteError(w, r, http.StatusInternalServerError, CodeInternal, nil)
		}()
		next.ServeHTTP(w, r)
	})
}

// withSecurityHeaders sets the API headers from api-conventions.md §9.
// Cache-Control defaults to no-store; a handler may set its own (the catalog).
func withSecurityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Strict-Transport-Security", "max-age=31536000")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		h.Set("Cache-Control", "no-store")
		next.ServeHTTP(w, r)
	})
}

// withOriginCheck is the second CSRF layer (api-conventions.md §4, edge case
// 8.8): every request other than GET and HEAD must come from FRONTEND_ORIGIN.
func withOriginCheck(next http.Handler, allowed string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		safe := r.Method == http.MethodGet || r.Method == http.MethodHead
		if !safe && r.URL.Path != webhookPath && r.Header.Get("Origin") != allowed {
			WriteError(w, r, http.StatusForbidden, CodeOriginNotAllowed, nil)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// withBodyLimit caps every request body at limit bytes.
func withBodyLimit(next http.Handler, limit int64) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.ContentLength > limit {
			WriteError(w, r, http.StatusRequestEntityTooLarge, CodePayloadTooLarge, nil)
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, limit)
		next.ServeHTTP(w, r)
	})
}

// withDeadline gives every request a context deadline, which database calls
// and outbound requests inherit; checkout gets checkoutTimeout instead of d.
func withDeadline(next http.Handler, d time.Duration) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		timeout := d
		if r.URL.Path == checkoutPath {
			timeout = checkoutTimeout
		}
		ctx, cancel := context.WithTimeout(r.Context(), timeout)
		defer cancel()
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}
