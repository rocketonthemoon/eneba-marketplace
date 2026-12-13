# Seed cover art

Portrait store art for every game and DLC in the seed catalog (`../data.go`), one file per product: `<slug>.jpg`.

- **Sources:**
  - **Steam's store CDN** for titles on Steam: the portrait `library_600x900.jpg` of the product's `steamAppID`.
  - **eneba.com** for titles not on Steam (Nintendo and PlayStation exclusives, GTA VI) and for DLC whose Steam art is only a landscape banner. Those have `steamAppID: 0`, or keep their Steam id as a reference.
- **Ownership:** the art belongs to each game's publisher. It is here only to show the product in this demo store. Remove or replace it before any commercial use.
- **How it's used:** `go:embed` puts these files in the seed binary, which uploads them to R2 as `covers/<slug>.jpg`. Gift cards have no art here and get a generated cover.
- **Adding a game:** add a portrait JPEG (max 2 MB) as `<slug>.jpg`. `TestEveryGameHasItsArt` fails if a game has no file or a file has no game.
