package main

import (
	"crypto/sha256"
	"encoding/base32"
	"strconv"
	"time"

	"github.com/google/uuid"

	catalogapi "github.com/rocketonthemoon/eneba-marketplace/backend/internal/catalog"
)

// namespace makes every seeded id a fixed UUID derived from a name, so a
// second run produces the same ids and inserts nothing new. Never change it:
// a new value would seed a second copy of everything.
var namespace = uuid.MustParse("6f1c0c62-5d0e-4f5b-9a77-3a0d3c8e2b14")

func seedID(name string) uuid.UUID { return uuid.NewSHA1(namespace, []byte(name)) }

// platforms is the one fixed list products.platform is seeded from
// (specification/search.md, the platform parameter), shared with the catalog filter.
// Gift cards for shops that aren't a gaming platform use "Other".
var platforms = catalogapi.Platforms

var activationSteps = map[string][]string{
	"Steam":       {"Open Steam", "Games → Activate a Product", "Enter the key"},
	"PlayStation": {"Open PlayStation Store", "Select your avatar → Redeem codes", "Enter the code"},
	"Xbox":        {"Open the Microsoft Store", "Select Redeem a code", "Enter the code"},
	"Nintendo":    {"Open the Nintendo eShop", "Select Redeem Code", "Enter the code"},
	"Other":       {"Open the shop's website", "Go to the gift card page", "Enter the code"},
}

type product struct {
	slug, title, productType, platform, region string
	publisher, developer, description          string
	genres                                     []string // from catalogapi.Genres; none for gift cards
	released                                   time.Time
	priceCents, originalPriceCents             int64 // originalPriceCents 0: no discount
	sold                                       int   // keys sold through the seed order
}

func day(y int, m time.Month, d int) time.Time { return time.Date(y, m, d, 0, 0, 0, 0, time.UTC) }

// catalog is the sample data (US-7.3). Every title is made up.
var catalog = []product{
	{slug: "starfall-odyssey", title: "Starfall Odyssey", productType: "game", platform: "Steam", region: "GLOBAL",
		publisher: "Northwind Games", developer: "Bright Comet Studio", released: day(2025, 3, 14),
		description: "Chart a course across a broken galaxy in this open-world space adventure.", genres: []string{"adventure", "rpg", "shooter"},
		priceCents: 3999, originalPriceCents: 5999, sold: 1},
	{slug: "starfall-odyssey-void-frontier", title: "Starfall Odyssey: Void Frontier", productType: "dlc", platform: "Steam", region: "GLOBAL",
		publisher: "Northwind Games", developer: "Bright Comet Studio", released: day(2025, 11, 2),
		description: "A new sector, three ships and a story set beyond the edge of the map.", genres: []string{"adventure", "rpg"},
		priceCents: 1499},
	{slug: "iron-harbor-tactics", title: "Iron Harbor Tactics", productType: "game", platform: "PlayStation", region: "GLOBAL",
		publisher: "Grey Gull Interactive", developer: "Grey Gull Interactive", released: day(2024, 9, 20),
		description: "Turn-based naval strategy with weather, supply lines and stubborn admirals.", genres: []string{"strategy"},
		priceCents: 2999},
	{slug: "iron-harbor-tactics-northern-fleet", title: "Iron Harbor Tactics: Northern Fleet", productType: "dlc", platform: "PlayStation", region: "LITHUANIA",
		publisher: "Grey Gull Interactive", developer: "Grey Gull Interactive", released: day(2025, 2, 6),
		description: "Ice, fog and a new campaign along the northern coast.", genres: []string{"strategy"},
		priceCents: 999},
	{slug: "neon-drift-racing", title: "Neon Drift Racing", productType: "game", platform: "Xbox", region: "GLOBAL",
		publisher: "Overclock Arcade", developer: "Overclock Arcade", released: day(2023, 6, 1),
		description: "Arcade racing through rain-soaked city streets at night.", genres: []string{"action"},
		priceCents: 1999, originalPriceCents: 2499, sold: 1},
	{slug: "lantern-grove", title: "Lantern Grove", productType: "game", platform: "Nintendo", region: "GLOBAL",
		publisher: "Little Owl Games", developer: "Little Owl Games", released: day(2024, 4, 18),
		description: "A cosy farming game about restoring an old orchard and its village.", genres: []string{"simulation", "indie"},
		priceCents: 3499},
	{slug: "moonlit-kitchen", title: "Moonlit Kitchen", productType: "game", platform: "Steam", region: "LITHUANIA",
		publisher: "Saltwater Collective", developer: "Saltwater Collective", released: day(2022, 10, 28),
		description: "Run a midnight restaurant for ghosts with very particular tastes.", genres: []string{"simulation", "indie"},
		priceCents: 999, originalPriceCents: 1499},
	{slug: "steam-gift-card-20-eur", title: "Steam Gift Card 20 EUR", productType: "giftcard", platform: "Steam", region: "GLOBAL",
		description: "Adds 20 EUR to a Steam Wallet.", priceCents: 2000},
	{slug: "playstation-store-gift-card-25-eur", title: "PlayStation Store Gift Card 25 EUR", productType: "giftcard", platform: "PlayStation", region: "LITHUANIA",
		description: "Adds 25 EUR to a PlayStation Store wallet. Works on Lithuanian accounts only.", priceCents: 2500},
	{slug: "xbox-gift-card-15-eur", title: "Xbox Gift Card 15 EUR", productType: "giftcard", platform: "Xbox", region: "GLOBAL",
		description: "Adds 15 EUR to a Microsoft account.", priceCents: 1500},
	{slug: "nintendo-eshop-card-30-eur", title: "Nintendo eShop Card 30 EUR", productType: "giftcard", platform: "Nintendo", region: "GLOBAL",
		description: "Adds 30 EUR to a Nintendo Account.", priceCents: 3000, originalPriceCents: 3200},
	{slug: "bookshop-egift-card-25-eur", title: "Bookshop eGift Card 25 EUR", productType: "egift", platform: "Other", region: "LITHUANIA",
		description: "A 25 EUR eGift card for an online bookshop.", priceCents: 2500},
}

// keysPerProduct seeded for every product. The last ones of each product
// become SOLD (product.sold of them) and one REVOKED; the rest are AVAILABLE.
const keysPerProduct = 6

type keyStatus string

const (
	statusAvailable keyStatus = "AVAILABLE"
	statusSold      keyStatus = "SOLD"
	statusRevoked   keyStatus = "REVOKED"
)

// keyStatusFor gives key n (0-based) of p its status: the last p.sold keys
// are SOLD, the one before them REVOKED.
func keyStatusFor(p product, n int) keyStatus {
	switch {
	case n >= keysPerProduct-p.sold:
		return statusSold
	case n == keysPerProduct-p.sold-1:
		return statusRevoked
	default:
		return statusAvailable
	}
}

// keyCode is the fake code of key n of a product, shaped like a real key
// (XXXXX-XXXXX-XXXXX). It is made from the slug and n, so it is the same
// every run, and the key_hash unique constraint also catches a duplicate.
// These codes are public in this file: they are test data, never sold.
func keyCode(slug string, n int) string {
	sum := sha256.Sum256([]byte("eneba-seed:" + slug + ":" + strconv.Itoa(n)))
	s := base32.StdEncoding.EncodeToString(sum[:])
	return s[0:5] + "-" + s[5:10] + "-" + s[10:15]
}

func keyID(slug string, n int) uuid.UUID { return seedID("key:" + slug + ":" + strconv.Itoa(n)) }

func productID(slug string) uuid.UUID { return seedID("product:" + slug) }

func coverKey(slug string) string { return "covers/" + slug + ".png" }

// The seed order: one completed mock order of a buyer that can't sign in
// (no Google account is linked), holding every SOLD key.
var (
	buyerID     = seedID("user:seed-buyer")
	orderID     = seedID("order:seed-1")
	buyerEmail  = "seed-buyer@example.invalid"
	orderNumber = "EM-261201-SEEDAA"
	orderTime   = time.Date(2026, 12, 1, 10, 0, 0, 0, time.UTC)
)

func orderItemID(slug string) uuid.UUID { return seedID("order-item:seed-1:" + slug) }
