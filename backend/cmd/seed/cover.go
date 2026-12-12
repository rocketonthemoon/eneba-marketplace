package main

import (
	"bytes"
	"crypto/sha256"
	"image"
	"image/color"
	"image/png"
)

// Cover size: portrait, like a game box.
const (
	coverWidth  = 300
	coverHeight = 400
)

// coverPNG draws a placeholder cover: a vertical gradient between two
// colours picked from the slug. It is made in code so the repository ships
// no third-party artwork, and the same slug always gives the same bytes.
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
