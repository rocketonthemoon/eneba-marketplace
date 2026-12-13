package main

import (
	"testing"
	"time"
)

// TestCatalogHoldsRealGames pins the games and DLC to real titles with
// their real publisher, developer, release date and Steam app id (US-7.3).
// Descriptions and prices are this project's own and are not checked here.
func TestCatalogHoldsRealGames(t *testing.T) {
	t.Parallel()
	want := []struct {
		slug, title, productType, publisher, developer string
		released                                       time.Time
		steamAppID                                     int
	}{
		{"cyberpunk-2077", "Cyberpunk 2077", "game", "CD PROJEKT RED", "CD PROJEKT RED", day(2020, 12, 10), 1091500},
		{"cyberpunk-2077-phantom-liberty", "Cyberpunk 2077: Phantom Liberty", "dlc", "CD PROJEKT RED", "CD PROJEKT RED", day(2023, 9, 26), 2138330},
		{"elden-ring", "Elden Ring", "game", "Bandai Namco Entertainment", "FromSoftware", day(2022, 2, 25), 1245620},
		{"elden-ring-shadow-of-the-erdtree", "Elden Ring: Shadow of the Erdtree", "dlc", "Bandai Namco Entertainment", "FromSoftware", day(2024, 6, 21), 2778580},
		{"forza-horizon-5", "Forza Horizon 5", "game", "Xbox Game Studios", "Playground Games", day(2021, 11, 9), 1551360},
		{"stardew-valley", "Stardew Valley", "game", "ConcernedApe", "ConcernedApe", day(2017, 10, 5), 413150},
		{"sid-meiers-civilization-vi", "Sid Meier's Civilization VI", "game", "2K", "Firaxis Games", day(2016, 10, 21), 289070},
		{"the-witcher-3-wild-hunt", "The Witcher 3: Wild Hunt", "game", "CD PROJEKT RED", "CD PROJEKT RED", day(2015, 5, 19), 292030},
		{"the-witcher-3-blood-and-wine", "The Witcher 3: Wild Hunt – Blood and Wine", "dlc", "CD PROJEKT RED", "CD PROJEKT RED", day(2016, 5, 31), 378648},
		{"red-dead-redemption-2", "Red Dead Redemption 2", "game", "Rockstar Games", "Rockstar Games", day(2018, 10, 26), 1174180},
		{"grand-theft-auto-v", "Grand Theft Auto V", "game", "Rockstar Games", "Rockstar North", day(2013, 9, 17), 271590},
		{"baldurs-gate-3", "Baldur's Gate 3", "game", "Larian Studios", "Larian Studios", day(2023, 8, 3), 1086940},
		{"hades", "Hades", "game", "Supergiant Games", "Supergiant Games", day(2020, 9, 17), 1145360},
		{"hollow-knight", "Hollow Knight", "game", "Team Cherry", "Team Cherry", day(2017, 2, 24), 367520},
		{"hogwarts-legacy", "Hogwarts Legacy", "game", "Warner Bros. Games", "Avalanche Software", day(2023, 2, 10), 990080},
		{"sekiro-shadows-die-twice", "Sekiro: Shadows Die Twice", "game", "Activision", "FromSoftware", day(2019, 3, 22), 814380},
		{"terraria", "Terraria", "game", "Re-Logic", "Re-Logic", day(2011, 5, 16), 105600},
		{"cities-skylines", "Cities: Skylines", "game", "Paradox Interactive", "Colossal Order", day(2015, 3, 10), 255710},
		{"doom-eternal", "DOOM Eternal", "game", "Bethesda Softworks", "id Software", day(2020, 3, 20), 782330},
		{"disco-elysium", "Disco Elysium", "game", "ZA/UM", "ZA/UM", day(2019, 10, 15), 632470},
		{"starfield", "Starfield", "game", "Bethesda Softworks", "Bethesda Game Studios", day(2023, 9, 6), 1716740},
		{"microsoft-flight-simulator", "Microsoft Flight Simulator", "game", "Xbox Game Studios", "Asobo Studio", day(2020, 8, 18), 1250410},
	}

	bySlug := make(map[string]product, len(catalog))
	games := 0
	for _, p := range catalog {
		bySlug[p.slug] = p
		if p.productType == "game" || p.productType == "dlc" {
			games++
		}
	}
	if games < len(want) {
		t.Errorf("catalog has %d games and DLC, want at least the %d pinned here", games, len(want))
	}
	for _, w := range want {
		t.Run(w.slug, func(t *testing.T) {
			t.Parallel()
			p, ok := bySlug[w.slug]
			if !ok {
				t.Fatalf("%s is not in the catalog", w.slug)
			}
			if p.title != w.title || p.productType != w.productType || p.publisher != w.publisher ||
				p.developer != w.developer || !p.released.Equal(w.released) {
				t.Errorf("got %q %s %q/%q %s, want %q %s %q/%q %s",
					p.title, p.productType, p.publisher, p.developer, p.released.Format(time.DateOnly),
					w.title, w.productType, w.publisher, w.developer, w.released.Format(time.DateOnly))
			}
			if p.steamAppID != w.steamAppID {
				t.Errorf("Steam app id = %d, want %d", p.steamAppID, w.steamAppID)
			}
			if p.description == "" {
				t.Error("no description")
			}
		})
	}
}

// TestCatalogIsConsistent checks rules every product must follow: unique
// slugs and Steam app ids, no Steam app id on a gift card, valid prices.
func TestCatalogIsConsistent(t *testing.T) {
	t.Parallel()
	slugs := map[string]bool{}
	appIDs := map[int]string{}
	for _, p := range catalog {
		if slugs[p.slug] {
			t.Errorf("slug %s is used twice", p.slug)
		}
		slugs[p.slug] = true

		if !hasArt(p) && p.steamAppID != 0 {
			t.Errorf("%s: a gift card with a Steam app id", p.slug)
		}
		if other, dup := appIDs[p.steamAppID]; p.steamAppID != 0 && dup {
			t.Errorf("Steam app id %d is used by %s and %s", p.steamAppID, other, p.slug)
		}
		appIDs[p.steamAppID] = p.slug

		if p.priceCents <= 0 || (p.originalPriceCents != 0 && p.originalPriceCents <= p.priceCents) {
			t.Errorf("%s: price %d, original %d", p.slug, p.priceCents, p.originalPriceCents)
		}
		if p.sold >= keysPerProduct {
			t.Errorf("%s: sells %d of %d keys", p.slug, p.sold, keysPerProduct)
		}
	}
}
