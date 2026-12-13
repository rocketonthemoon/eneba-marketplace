package main

import (
	"bytes"
	"context"
	"image/jpeg"
	"io/fs"
	"testing"
)

// TestEveryGameHasItsArt checks that each game and DLC has a committed JPEG
// under the size cap, and that covers/ holds nothing the catalog doesn't use.
func TestEveryGameHasItsArt(t *testing.T) {
	t.Parallel()
	used := map[string]bool{}
	for _, p := range catalog {
		if !hasArt(p) {
			continue
		}
		used[artPath(p)] = true
		body, contentType, err := coverImage(p)
		if err != nil {
			t.Errorf("%s: %v", p.slug, err)
			continue
		}
		if contentType != "image/jpeg" {
			t.Errorf("%s: content type %s", p.slug, contentType)
		}
		if len(body) > maxCoverBytes {
			t.Errorf("%s: art is %d bytes, over %d", p.slug, len(body), maxCoverBytes)
		}
		if _, err := jpeg.DecodeConfig(bytes.NewReader(body)); err != nil {
			t.Errorf("%s: art is not a JPEG: %v", p.slug, err)
		}
	}

	files, err := fs.Glob(gameArt, "covers/*.jpg")
	if err != nil {
		t.Fatal(err)
	}
	for _, f := range files {
		if !used[f] {
			t.Errorf("%s is not used by any product", f)
		}
	}
}

func TestGiftCardsGetAGeneratedCover(t *testing.T) {
	t.Parallel()
	card := product{slug: "some-card"}
	body, contentType, err := coverImage(card)
	if err != nil || contentType != "image/png" || !bytes.Equal(body, coverPNG(card.slug)) {
		t.Fatalf("got %s, %d bytes, %v", contentType, len(body), err)
	}
}

func TestMissingArtIsAnError(t *testing.T) {
	t.Parallel()
	if _, _, err := coverImage(product{slug: "not-in-covers", productType: "game"}); err == nil {
		t.Fatal("a game without committed art gave no error")
	}
}

func TestUploadCoversStoresEveryCoverOnce(t *testing.T) {
	t.Parallel()
	bucket := &memBucket{objects: map[string][]byte{}}
	d := seedDeps{covers: bucket, logger: quietLogger()}

	n, err := d.uploadCovers(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if n != len(catalog) {
		t.Fatalf("uploaded %d covers, want %d", n, len(catalog))
	}
	for _, p := range catalog {
		want, _, err := coverImage(p)
		if err != nil {
			t.Fatal(err)
		}
		if got := bucket.objects[coverKey(p)]; !bytes.Equal(got, want) {
			t.Errorf("%s: wrong cover at %s", p.slug, coverKey(p))
		}
	}

	again, err := d.uploadCovers(context.Background())
	if err != nil || again != 0 {
		t.Fatalf("second upload = %d, %v; want 0, nil", again, err)
	}
}

func TestCoverKeyMatchesTheArt(t *testing.T) {
	t.Parallel()
	if got := coverKey(product{slug: "a", productType: "dlc"}); got != "covers/a.jpg" {
		t.Errorf("game key = %s", got)
	}
	if got := coverKey(product{slug: "b", productType: "egift"}); got != "covers/b.png" {
		t.Errorf("gift card key = %s", got)
	}
}
