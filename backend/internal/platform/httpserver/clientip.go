package httpserver

import (
	"net"
	"net/http"
	"net/netip"
	"strings"
)

// ClientIP returns the client address (api-conventions.md §5). Each of the
// hops trusted proxies appends the address it received the request from to
// X-Forwarded-For, so the client is the entry hops from the right. Entries
// further left were written by the client and are ignored. With hops 0, fewer
// entries than hops, or an entry that is not an IP address, the TCP peer
// address is used.
func ClientIP(r *http.Request, hops int) string {
	if hops > 0 {
		var entries []string
		for _, v := range r.Header["X-Forwarded-For"] {
			for _, e := range strings.Split(v, ",") {
				if e = strings.TrimSpace(e); e != "" {
					entries = append(entries, e)
				}
			}
		}
		if len(entries) >= hops {
			if addr, err := netip.ParseAddr(entries[len(entries)-hops]); err == nil {
				return addr.String()
			}
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}
