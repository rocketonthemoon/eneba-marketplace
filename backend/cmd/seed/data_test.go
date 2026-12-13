package main

import (
	"testing"
	"time"
)

// TestCatalogHoldsRealGames pins the games and DLC to real titles with
// their real publisher, developer and release date (US-7.3). Descriptions
// and prices are this project's own and are not checked here.
func TestCatalogHoldsRealGames(t *testing.T) {
	t.Parallel()
	want := []struct {
		slug, title, productType, publisher, developer string
		released                                       time.Time
	}{
		{"cyberpunk-2077", "Cyberpunk 2077", "game", "CD PROJEKT RED", "CD PROJEKT RED", day(2020, 12, 10)},
		{"cyberpunk-2077-phantom-liberty", "Cyberpunk 2077: Phantom Liberty", "dlc", "CD PROJEKT RED", "CD PROJEKT RED", day(2023, 9, 26)},
		{"elden-ring", "Elden Ring", "game", "Bandai Namco Entertainment", "FromSoftware", day(2022, 2, 25)},
		{"elden-ring-shadow-of-the-erdtree", "Elden Ring: Shadow of the Erdtree", "dlc", "Bandai Namco Entertainment", "FromSoftware", day(2024, 6, 21)},
		{"forza-horizon-5", "Forza Horizon 5", "game", "Xbox Game Studios", "Playground Games", day(2021, 11, 9)},
		{"stardew-valley", "Stardew Valley", "game", "ConcernedApe", "ConcernedApe", day(2017, 10, 5)},
		{"sid-meiers-civilization-vi", "Sid Meier's Civilization VI", "game", "2K", "Firaxis Games", day(2016, 10, 21)},
	}

	bySlug := make(map[string]product, len(catalog))
	games := 0
	for _, p := range catalog {
		bySlug[p.slug] = p
		if p.productType == "game" || p.productType == "dlc" {
			games++
		}
	}
	if games != len(want) {
		t.Errorf("catalog has %d games and DLC, want %d", games, len(want))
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
			if p.description == "" {
				t.Error("no description")
			}
		})
	}
}
