package catalog

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
)

// Limits from specification/search.md and edge case 2.4.
const (
	maxQueryRunes  = 200
	defaultPerPage = 24
	maxPerPage     = 100
	maxIDs         = 50
	maxCursorBytes = 4096 // fits a cursor holding a very long title
	minFallbackHit = 3    // full-text pages with fewer rows try the typo fallback
)

// Allowed filter values. Anything else is ignored (US-2.3).
var (
	ProductTypes = []string{"game", "dlc", "giftcard", "egift"}
	// Platforms is the one fixed list products.platform is filled from.
	Platforms = []string{"Steam", "PlayStation", "Xbox", "Nintendo", "Other"}
	Regions   = []string{"LITHUANIA", "GLOBAL"}
	// Genres is the fixed list products.genres is checked against
	// (db/migrations/003_genres.sql).
	Genres = []string{"action", "adventure", "indie", "rpg", "shooter", "simulation", "strategy"}
)

// Sorts accepted in ?sort=. relevance needs q.
const (
	sortRelevance = "relevance"
	sortPriceAsc  = "price_asc"
	sortPriceDesc = "price_desc"
	sortNewest    = "newest"
	sortOldest    = "oldest"
	sortPopular   = "popular"
	sortAlphaAsc  = "alpha_asc"
	sortAlphaDesc = "alpha_desc"
)

var errInvalid = errors.New("invalid query parameter")

// listParams is a parsed, validated GET /api/products request.
type listParams struct {
	q         string // trimmed and cut to 200 characters; "" means no search
	types     []string
	platforms []string
	regions   []string
	genres    []string
	minPrice  *int64
	maxPrice  *int64
	inStock   bool
	ids       []uuid.UUID // set: no paging, cursor and per_page ignored
	sort      string
	perPage   int
	after     *cursor // the page starts after this row
}

// cursor is the keyset position: the last row's sort value and id. It travels
// as base64url JSON with the sort and the filter hash, so it can't be used
// with another search (search.md).
type cursor struct {
	Sort   string          `json:"s"`
	Filter string          `json:"f"`
	Value  json.RawMessage `json:"v"`
	ID     uuid.UUID       `json:"id"`

	value any // Value decoded into the sort column's Go type
}

func parseList(v url.Values) (listParams, error) {
	p := listParams{
		q:         cleanQuery(v.Get("q")),
		types:     allowed(v["type"], ProductTypes),
		platforms: allowed(v["platform"], Platforms),
		regions:   allowed(v["region"], Regions),
		genres:    allowed(v["genre"], Genres),
		perPage:   defaultPerPage,
	}
	var err error
	if p.minPrice, err = cents(v.Get("min_price")); err != nil {
		return listParams{}, err
	}
	if p.maxPrice, err = cents(v.Get("max_price")); err != nil {
		return listParams{}, err
	}
	if b, err := strconv.ParseBool(v.Get("in_stock")); err == nil {
		p.inStock = b
	}
	if s := v.Get("per_page"); s != "" {
		n, err := strconv.Atoi(s)
		if err != nil || n < 1 {
			return listParams{}, errInvalid
		}
		p.perPage = min(n, maxPerPage)
	}

	p.sort = sortNewest
	if p.q != "" {
		p.sort = sortRelevance
	}
	if s := v.Get("sort"); s != "" && validSort(s, p.q != "") {
		p.sort = s
	}

	if p.ids, err = parseIDs(v["ids"]); err != nil {
		return listParams{}, err
	}
	if p.ids != nil {
		return p, nil // every match in one response; cursor is ignored
	}
	if s := v.Get("cursor"); s != "" {
		c, err := decodeCursor(s, p.sort, p.filterHash())
		if err != nil {
			return listParams{}, err
		}
		p.after = &c
	}
	return p, nil
}

// cleanQuery trims q and cuts it to 200 characters (edge case 2.4).
func cleanQuery(q string) string {
	q = strings.TrimSpace(q)
	if utf8.RuneCountInString(q) > maxQueryRunes {
		q = string([]rune(q)[:maxQueryRunes])
	}
	return strings.TrimSpace(strings.ToValidUTF8(q, ""))
}

// allowed splits comma lists (and repeated parameters), keeps known values,
// and returns them sorted and unique so the filter hash doesn't depend on order.
func allowed(raw []string, known []string) []string {
	var out []string
	for _, r := range raw {
		for v := range strings.SplitSeq(r, ",") {
			if v = strings.TrimSpace(v); slices.Contains(known, v) && !slices.Contains(out, v) {
				out = append(out, v)
			}
		}
	}
	slices.Sort(out)
	return out
}

func cents(s string) (*int64, error) {
	if s == "" {
		return nil, nil
	}
	n, err := strconv.ParseInt(s, 10, 64)
	if err != nil || n < 0 {
		return nil, errInvalid
	}
	return &n, nil
}

func validSort(s string, hasQuery bool) bool {
	switch s {
	case sortRelevance:
		return hasQuery
	case sortPriceAsc, sortPriceDesc, sortNewest, sortOldest, sortPopular, sortAlphaAsc, sortAlphaDesc:
		return true
	}
	return false
}

func parseIDs(raw []string) ([]uuid.UUID, error) {
	if len(raw) == 0 {
		return nil, nil
	}
	var out []uuid.UUID
	for _, r := range raw {
		for s := range strings.SplitSeq(r, ",") {
			if s = strings.TrimSpace(s); s == "" {
				continue
			}
			if len(out) == maxIDs {
				return nil, errInvalid
			}
			id, err := uuid.Parse(s)
			if err != nil {
				return nil, errInvalid
			}
			out = append(out, id)
		}
	}
	if out == nil {
		return nil, errInvalid // ?ids= with nothing in it
	}
	return out, nil
}

// filterHash is a short hash of q and the filters. per_page is left out:
// the page size may change between pages.
func (p listParams) filterHash() string {
	b, _ := json.Marshal([]any{p.q, p.types, p.platforms, p.regions, p.minPrice, p.maxPrice, p.inStock, p.genres})
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:8])
}

func encodeCursor(sort, filter string, value any, id uuid.UUID) (string, error) {
	v, err := json.Marshal(value)
	if err != nil {
		return "", err
	}
	b, err := json.Marshal(cursor{Sort: sort, Filter: filter, Value: v, ID: id})
	if err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}

func decodeCursor(s, sort, filter string) (cursor, error) {
	if len(s) > maxCursorBytes {
		return cursor{}, errInvalid
	}
	b, err := base64.RawURLEncoding.DecodeString(s)
	if err != nil {
		return cursor{}, errInvalid
	}
	var c cursor
	if err := json.Unmarshal(b, &c); err != nil || c.Sort != sort || c.Filter != filter || c.ID == uuid.Nil {
		return cursor{}, errInvalid
	}
	switch sort {
	case sortRelevance, sortPriceAsc, sortPriceDesc, sortPopular:
		var n int64
		err = json.Unmarshal(c.Value, &n)
		c.value = n
	case sortNewest, sortOldest:
		var t time.Time
		err = json.Unmarshal(c.Value, &t)
		c.value = t
	case sortAlphaAsc, sortAlphaDesc:
		var t string
		err = json.Unmarshal(c.Value, &t)
		c.value = t
	}
	if err != nil {
		return cursor{}, errInvalid
	}
	return c, nil
}
