package httpserver

import (
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Limits from specification/api-conventions.md §5.
const (
	defaultPerMinute      = 60
	autocompletePerMinute = 300
	autocompletePath      = "/api/products/autocomplete"
	sweepEvery            = time.Minute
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
	interval := time.Minute / time.Duration(perMinute)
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
	l.sweep(now)

	tat := l.tat[key]
	if tat.Before(now) {
		tat = now
	}
	if ahead := tat.Sub(now); ahead > l.burst {
		return false, ahead - l.burst
	}
	l.tat[key] = tat.Add(l.interval)
	return true, 0
}

// sweep forgets keys whose bucket is full again: they hold no state worth
// keeping, so memory is bounded by the clients active in the last minute.
func (l *Limiter) sweep(now time.Time) {
	if now.Sub(l.lastSweep) < sweepEvery {
		return
	}
	l.lastSweep = now
	for k, tat := range l.tat {
		if !tat.After(now) {
			delete(l.tat, k)
		}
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
func withIPRateLimit(next http.Handler, perMinute, hops int, now func() time.Time) http.Handler {
	general := NewLimiter(perMinute, now)
	autocomplete := NewLimiter(autocompletePerMinute, now)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path := r.URL.Path
		if !strings.HasPrefix(path, "/api/") || path == webhookPath {
			next.ServeHTTP(w, r)
			return
		}
		l := general
		if path == autocompletePath {
			l = autocomplete // fires as the buyer types
		}
		if ok, retry := l.Allow(ClientIP(r, hops)); !ok {
			writeRateLimited(w, r, retry)
			return
		}
		next.ServeHTTP(w, r)
	})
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
