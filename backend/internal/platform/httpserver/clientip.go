package httpserver

import (
	"net"
	"net/http"
	"net/netip"
	"strings"
)

// ProxyTrust says which X-Forwarded-For entries were written by proxies the
// API trusts (api-conventions.md §5).
//
// Each trusted proxy appends the address it received the request from, so
// the client is the entry Hops from the right. One trusted relay may sit in
// front of that: the store site's /api/* rewrite, which reaches the API from
// its own address after its own proxies appended theirs. When the entry Hops
// from the right is in Relays, the client is RelayHops entries further left.
// That entry is written by the API's own edge from the TCP connection, so a
// caller can't fake it.
type ProxyTrust struct {
	Hops      int            // TRUSTED_PROXY_HOPS
	Relays    []netip.Prefix // TRUSTED_RELAY_CIDRS
	RelayHops int            // TRUSTED_RELAY_HOPS
}

// ClientIP returns the client address. Entries further left than the trusted
// ones were written by the client and are ignored. With Hops 0, fewer entries
// than Hops, or an entry that is not an IP address, the TCP peer address is
// used. Behind the relay, with too few entries or one that is not an IP
// address, the relay's address is used.
func ClientIP(r *http.Request, t ProxyTrust) string {
	if t.Hops > 0 {
		entries := forwardedFor(r)
		if addr, ok := entryFromRight(entries, t.Hops); ok {
			if !t.isRelay(addr) {
				return addr.String()
			}
			if client, ok := entryFromRight(entries, t.Hops+t.RelayHops); ok {
				return client.String()
			}
			return addr.String()
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func forwardedFor(r *http.Request) []string {
	var entries []string
	for _, v := range r.Header["X-Forwarded-For"] {
		for _, e := range strings.Split(v, ",") {
			if e = strings.TrimSpace(e); e != "" {
				entries = append(entries, e)
			}
		}
	}
	return entries
}

// entryFromRight parses the entry n from the right (1 is the rightmost).
func entryFromRight(entries []string, n int) (netip.Addr, bool) {
	if n < 1 || n > len(entries) {
		return netip.Addr{}, false
	}
	addr, err := netip.ParseAddr(entries[len(entries)-n])
	return addr, err == nil
}

func (t ProxyTrust) isRelay(addr netip.Addr) bool {
	if t.RelayHops < 1 {
		return false
	}
	addr = addr.Unmap() // ::ffff:74.220.48.2 is 74.220.48.2
	for _, p := range t.Relays {
		if p.Contains(addr) {
			return true
		}
	}
	return false
}
