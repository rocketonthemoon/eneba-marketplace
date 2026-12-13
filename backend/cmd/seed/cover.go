package main

import (
	"bytes"
	"crypto/sha256"
	"embed"
	"fmt"
	"image"
	"image/color"
	"image/png"
)

// Cover size of the generated placeholder: portrait, like a game box.
const (
	coverWidth  = 300
	coverHeight = 400
)

// gameArt holds the store art of every game and DLC in the catalog,
// downloaded once from Steam's store CDN or eneba.com and committed
// (covers/README.md). The art belongs to its publishers and is used only to
// show the product.
//
//go:embed covers/*.jpg
var gameArt embed.FS

const maxCoverBytes = 2 << 20 // the 2 MB cover cap of specification/specs.md §4.4

// hasArt reports whether p has committed art: games and DLC do, gift cards
// get a generated cover.
func hasArt(p product) bool { return p.productType == "game" || p.productType == "dlc" }

// coverImage returns the cover to upload for p: its committed art for a game
// or DLC, a generated PNG for a gift card.
func coverImage(p product) ([]byte, string, error) {
	if !hasArt(p) {
		return coverPNG(p.slug), "image/png", nil
	}
	body, err := gameArt.ReadFile(artPath(p))
	if err != nil {
		return nil, "", fmt.Errorf("cover art for %s: %w", p.slug, err)
	}
	return body, "image/jpeg", nil
}

func artPath(p product) string { return "covers/" + p.slug + ".jpg" }

// coverPNG draws a placeholder cover: a vertical gradient between two
// colours picked from the slug, so the same slug always gives the same bytes.
func coverPNG(slug string) []byte {
	sum := sha256.Sum256([]byte(slug))
	top := color.RGBA{sum[0], sum[1], sum[2], 255}
	bottom := color.RGBA{sum[3] / 3, sum[4] / 3, sum[5] / 3, 255} // darker, so a title on top stays readable

	img := image.NewRGBA(image.Rect(0, 0, coverWidth, coverHeight))
	for y := range coverHeight {
		c := color.RGBA{
			R: mix(top.R, bottom.R, y),
			G: mix(top.G, bottom.G, y),
			B: mix(top.B, bottom.B, y),
			A: 255,
		}
		for x := range coverWidth {
			img.SetRGBA(x, y, c)
		}
	}

	var buf bytes.Buffer
	// Encoding an in-memory RGBA image into a buffer cannot fail.
	_ = png.Encode(&buf, img)
	return buf.Bytes()
}

func mix(a, b uint8, y int) uint8 {
	return uint8((int(a)*(coverHeight-1-y) + int(b)*y) / (coverHeight - 1))
}
