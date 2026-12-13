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

// catalog is the sample data (US-7.3). The games and DLC are real titles
// with their real publisher, developer and release date; the descriptions
// are written for this project, and the prices are test prices. Covers are
// generated (cover.go), so the repository ships no third-party artwork.
var catalog = []product{
	{slug: "cyberpunk-2077", title: "Cyberpunk 2077", productType: "game", platform: "Steam", region: "GLOBAL",
		publisher: "CD PROJEKT RED", developer: "CD PROJEKT RED", released: day(2020, 12, 10),
		description: "An open-world action RPG set in Night City, a megalopolis obsessed with power, glamour and body modification.", genres: []string{"action", "rpg", "shooter"},
		priceCents: 2999, originalPriceCents: 5999, sold: 1},
	{slug: "cyberpunk-2077-phantom-liberty", title: "Cyberpunk 2077: Phantom Liberty", productType: "dlc", platform: "Steam", region: "GLOBAL",
		publisher: "CD PROJEKT RED", developer: "CD PROJEKT RED", released: day(2023, 9, 26),
		description: "A spy-thriller expansion set in Dogtown, a new district of Night City.", genres: []string{"action", "rpg"},
		priceCents: 2499},
	{slug: "elden-ring", title: "Elden Ring", productType: "game", platform: "PlayStation", region: "GLOBAL",
		publisher: "Bandai Namco Entertainment", developer: "FromSoftware", released: day(2022, 2, 25),
		description: "A vast fantasy action RPG: explore the Lands Between and face its demigods.", genres: []string{"action", "adventure", "rpg"},
		priceCents: 3999},
	{slug: "elden-ring-shadow-of-the-erdtree", title: "Elden Ring: Shadow of the Erdtree", productType: "dlc", platform: "PlayStation", region: "LITHUANIA",
		publisher: "Bandai Namco Entertainment", developer: "FromSoftware", released: day(2024, 6, 21),
		description: "An expansion that opens the Land of Shadow, with new areas, weapons and bosses.", genres: []string{"adventure", "rpg"},
		priceCents: 3499},
	{slug: "forza-horizon-5", title: "Forza Horizon 5", productType: "game", platform: "Xbox", region: "GLOBAL",
		publisher: "Xbox Game Studios", developer: "Playground Games", released: day(2021, 11, 9),
		description: "Open-world racing across the deserts, jungles and cities of Mexico.", genres: []string{"simulation"},
		priceCents: 2999, originalPriceCents: 5999, sold: 1},
	{slug: "stardew-valley", title: "Stardew Valley", productType: "game", platform: "Nintendo", region: "GLOBAL",
		publisher: "ConcernedApe", developer: "ConcernedApe", released: day(2017, 10, 5),
		description: "Take over your grandfather's old farm, grow crops and get to know the townsfolk.", genres: []string{"indie", "rpg", "simulation"},
		priceCents: 1399},
	{slug: "sid-meiers-civilization-vi", title: "Sid Meier's Civilization VI", productType: "game", platform: "Steam", region: "LITHUANIA",
		publisher: "2K", developer: "Firaxis Games", released: day(2016, 10, 21),
		description: "Turn-based strategy: build an empire to stand the test of time, from the Stone Age to the Information Age.", genres: []string{"strategy"},
		priceCents: 999, originalPriceCents: 5999},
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
