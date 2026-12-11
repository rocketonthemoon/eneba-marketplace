// Package payment defines the payment provider interface, its sandbox adapters, and the
// HMAC-verified, deduplicated webhook endpoint (US-4.4, US-4.5).
// It never imports orders: it calls an interface that cmd/api wires in.
package payment
