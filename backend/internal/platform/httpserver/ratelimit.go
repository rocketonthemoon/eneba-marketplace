package httpserver

import (
	"maps"
	"net/http"
	"net/netip"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Limits from specification/api-conventions.md §5.
const (
	defaultPerMinute      = 60
	orderDetailPerMinute  = 240
	autocompletePerMinute = 300
	autocompletePath      = "/api/products/autocomplete"
	ordersPrefix          = "/api/orders/"
	sweepEvery            = time.Minute
	// MaxLimiterKeys bounds the in-memory table against a burst of distinct keys.
	MaxLimiterKeys = 65536
)

// Limiter is an in-process token bucket per key: perMinute requests in a
// burst, refilled evenly over a minute. It stores one time per key (the
// generic cell rate algorithm), so the arithmetic is exact. Counters live in
// memory: they reset on restart and aren't shared between instances. With
// more than one instance, move them to Redis (api-conventions.md §5).
type Limiter struct {
	interval  time.Duration // time to earn one token
	burst     time.Duration // (perMinute-1) * interval: how far ahead a key may run
	now       func() time.Time
	mu        sync.Mutex
	tat       map[string]time.Time // per key: when its bucket is full again
	peakKeys  int
	lastSweep time.Time
}

// NewLimiter returns a limiter allowing perMinute requests per key per
// minute. now is the clock (time.Now outside tests).
func NewLimiter(perMinute int, now func() time.Time) *Limiter {
	if perMinute < 1 {
		perMinute = 1
	}
	if now == nil {
		now = time.Now
	}
	interval := max(time.Minute/time.Duration(perMinute), time.Nanosecond)
	return &Limiter{
		interval:  interval,
		burst:     time.Duration(perMinute-1) * interval,
		now:       now,
		tat:       make(map[string]time.Time),
		lastSweep: now(),
	}
}

// Allow takes a token for key. When none is left it returns false and how
// long until one is.
func (l *Limiter) Allow(key string) (bool, time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()
	l.sweep(now, false)

	tat, known := l.tat[key]
	if !known && len(l.tat) >= MaxLimiterKeys {
		l.sweep(now, true)
		if len(l.tat) >= MaxLimiterKeys {
			return false, time.Second
		}
	}
	if tat.Before(now) {
		tat = now
	}
	if ahead := tat.Sub(now); ahead > l.burst {
		return false, ahead - l.burst
	}
	l.tat[key] = tat.Add(l.interval)
	if len(l.tat) > l.peakKeys {
		l.peakKeys = len(l.tat)
	}
	return true, 0
}

// sweep forgets keys whose bucket is full again and compacts the map after
// large traffic bursts so freed hash buckets are returned to the allocator.
func (l *Limiter) sweep(now time.Time, force bool) {
	if !force && now.Sub(l.lastSweep) < sweepEvery {
		return
	}
	l.lastSweep = now
	for k, tat := range l.tat {
		if !tat.After(now) {
			delete(l.tat, k)
		}
	}
	if l.peakKeys > 1024 && len(l.tat) <= l.peakKeys/4 {
		compacted := make(map[string]time.Time, len(l.tat))
		maps.Copy(compacted, l.tat)
		l.tat = compacted
		l.peakKeys = len(l.tat)
	}
}

// Len reports how many keys the limiter remembers.
func (l *Limiter) Len() int {
	l.mu.Lock()
	defer l.mu.Unlock()
	return len(l.tat)
}

// writeRateLimited answers 429 RATE_LIMITED with Retry-After in whole
// seconds, rounded up and at least 1, so a client never retries too early.
func writeRateLimited(w http.ResponseWriter, r *http.Request, retry time.Duration) {
	secs := int((retry + time.Second - 1) / time.Second)
	w.Header().Set("Retry-After", strconv.Itoa(max(secs, 1)))
	WriteError(w, r, http.StatusTooManyRequests, CodeRateLimited, nil)
}

// withIPRateLimit limits every /api route per client IP. The payment webhook
// is exempt (few provider IPs; it has a signature check instead); health
// checks are outside /api and never limited.
func withIPRateLimit(next http.Handler, perMinute int, trust ProxyTrust, now func() time.Time) http.Handler {
	general := NewLimiter(perMinute, now)
	orderDetail := NewLimiter(max(perMinute, orderDetailPerMinute), now)
	autocomplete := NewLimiter(autocompletePerMinute, now)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path := r.URL.Path
		if !strings.HasPrefix(path, "/api/") || path == webhookPath {
			next.ServeHTTP(w, r)
			return
		}
		l := general
		switch {
		case path == autocompletePath:
			l = autocomplete // fires as the buyer types
		case isOrderDetailRequest(r.Method, path):
			l = orderDetail // confirmation polls at 30/min; PerUser governs at 120/min
		}
		if ok, retry := l.Allow(rateLimitKey(ClientIP(r, trust))); !ok {
			writeRateLimited(w, r, retry)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func isOrderDetailRequest(method, path string) bool {
	if method != http.MethodGet && method != http.MethodHead {
		return false
	}
	rest, ok := strings.CutPrefix(path, ordersPrefix)
	return ok && rest != "" && !strings.Contains(rest, "/")
}

// rateLimitKey collapses IPv6 addresses to their /64 prefix so a single IPv6
// subscriber allocation shares one rate-limit bucket instead of exhausting memory.
func rateLimitKey(ip string) string {
	addr, err := netip.ParseAddr(ip)
	if err != nil {
		return ip
	}
	if addr.Is6() && !addr.Is4In6() {
		return netip.PrefixFrom(addr, 64).Masked().String()
	}
	return addr.String()
}

// PerUser limits a route per signed-in user, for the routes that are
// expensive or sensitive per account (checkout, key reveal, order polling).
// userKey returns the user id, or "" when nobody is signed in: that request
// passes, and the auth middleware answers 401 itself.
func PerUser(l *Limiter, userKey func(*http.Request) string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if key := userKey(r); key != "" {
				if ok, retry := l.Allow(key); !ok {
					writeRateLimited(w, r, retry)
					return
				}
			}
			next.ServeHTTP(w, r)
		})
	}
}
