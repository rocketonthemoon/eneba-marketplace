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
	steamAppID                                 int   // where its art in covers/ came from; 0: from eneba.com (not on Steam)
}

func day(y int, m time.Month, d int) time.Time { return time.Date(y, m, d, 0, 0, 0, 0, time.UTC) }

// catalog is the sample data (US-7.3). The games and DLC are real titles
// with their real publisher, developer and release date; steamAppID records
// where a title's art in covers/ came from (0: eneba.com). The descriptions
// are written for this project, and the prices are test prices. Gift cards
// get generated covers.
var catalog = []product{
	// Games and DLC.
	{slug: "cyberpunk-2077", title: "Cyberpunk 2077", productType: "game", platform: "Steam", region: "GLOBAL",
		publisher: "CD PROJEKT RED", developer: "CD PROJEKT RED", released: day(2020, 12, 10), steamAppID: 1091500,
		description: "An open-world action RPG set in Night City, a megalopolis obsessed with power, glamour and body modification. Play as V, a mercenary chasing a one-of-a-kind implant that holds the key to immortality.",
		genres:      []string{"action", "rpg", "shooter"}, priceCents: 2999, originalPriceCents: 5999, sold: 1},
	{slug: "cyberpunk-2077-phantom-liberty", title: "Cyberpunk 2077: Phantom Liberty", productType: "dlc", platform: "Steam", region: "GLOBAL",
		publisher: "CD PROJEKT RED", developer: "CD PROJEKT RED", released: day(2023, 9, 26), steamAppID: 2138330,
		description: "A spy-thriller expansion for Cyberpunk 2077. Return as V to Dogtown, a walled-off district of Night City, on a mission to save the President of the New United States. Requires the base game.",
		genres:      []string{"action", "rpg"}, priceCents: 2499},
	{slug: "elden-ring", title: "Elden Ring", productType: "game", platform: "PlayStation", region: "GLOBAL",
		publisher: "Bandai Namco Entertainment", developer: "FromSoftware", released: day(2022, 2, 25), steamAppID: 1245620,
		description: "A vast fantasy action RPG. Rise, Tarnished, explore the open fields and sprawling dungeons of the Lands Between, and face the demigods who hold the shards of the Elden Ring.",
		genres:      []string{"action", "adventure", "rpg"}, priceCents: 3999},
	{slug: "elden-ring-shadow-of-the-erdtree", title: "Elden Ring: Shadow of the Erdtree", productType: "dlc", platform: "PlayStation", region: "LITHUANIA",
		publisher: "Bandai Namco Entertainment", developer: "FromSoftware", released: day(2024, 6, 21), steamAppID: 2778580,
		description: "The expansion that opens the Land of Shadow, following Miquella's footsteps through new areas, weapons and bosses. Requires the base game and reaching the late game.",
		genres:      []string{"adventure", "rpg"}, priceCents: 3499},
	{slug: "forza-horizon-5", title: "Forza Horizon 5", productType: "game", platform: "Xbox", region: "GLOBAL",
		publisher: "Xbox Game Studios", developer: "Playground Games", released: day(2021, 11, 9), steamAppID: 1551360,
		description: "Open-world racing across the deserts, jungles, cities and volcanoes of Mexico, with hundreds of real cars and seasons that change the map every week.",
		genres:      []string{"simulation"}, priceCents: 2999, originalPriceCents: 5999, sold: 1},
	{slug: "stardew-valley", title: "Stardew Valley", productType: "game", platform: "Nintendo", region: "GLOBAL",
		publisher: "ConcernedApe", developer: "ConcernedApe", released: day(2017, 10, 5), steamAppID: 413150,
		description: "Take over your grandfather's old farm in Pelican Town. Grow crops, raise animals, fish, mine the caves and get to know the townsfolk, alone or with friends in co-op.",
		genres:      []string{"indie", "rpg", "simulation"}, priceCents: 1399},
	{slug: "sid-meiers-civilization-vi", title: "Sid Meier's Civilization VI", productType: "game", platform: "Steam", region: "LITHUANIA",
		publisher: "2K", developer: "Firaxis Games", released: day(2016, 10, 21), steamAppID: 289070,
		description: "Turn-based strategy: build an empire to stand the test of time, from the Stone Age to the Information Age, by war, diplomacy, science or culture.",
		genres:      []string{"strategy"}, priceCents: 999, originalPriceCents: 5999},
	{slug: "the-witcher-3-wild-hunt", title: "The Witcher 3: Wild Hunt", productType: "game", platform: "Steam", region: "GLOBAL",
		publisher: "CD PROJEKT RED", developer: "CD PROJEKT RED", released: day(2015, 5, 19), steamAppID: 292030,
		description: "Play as Geralt of Rivia, a monster slayer for hire, searching a war-torn open world for the child of prophecy before the Wild Hunt finds her first.",
		genres:      []string{"action", "adventure", "rpg"}, priceCents: 999, originalPriceCents: 2999, sold: 1},
	{slug: "the-witcher-3-blood-and-wine", title: "The Witcher 3: Wild Hunt – Blood and Wine", productType: "dlc", platform: "Steam", region: "GLOBAL",
		publisher: "CD PROJEKT RED", developer: "CD PROJEKT RED", released: day(2016, 5, 31), steamAppID: 378648,
		description: "Geralt's final adventure: a new region, Toussaint, untouched by war and haunted by a beast that terrorises the duchy. Requires the base game.",
		genres:      []string{"adventure", "rpg"}, priceCents: 1499},
	{slug: "red-dead-redemption-2", title: "Red Dead Redemption 2", productType: "game", platform: "PlayStation", region: "GLOBAL",
		publisher: "Rockstar Games", developer: "Rockstar Games", released: day(2018, 10, 26), steamAppID: 1174180,
		description: "America, 1899. Arthur Morgan and the Van der Linde gang are outlaws on the run across a vast, living frontier as the age of the outlaw comes to an end.",
		genres:      []string{"action", "adventure"}, priceCents: 1999, originalPriceCents: 5999},
	{slug: "grand-theft-auto-v", title: "Grand Theft Auto V", productType: "game", platform: "Xbox", region: "GLOBAL",
		publisher: "Rockstar Games", developer: "Rockstar North", released: day(2013, 9, 17), steamAppID: 271590,
		description: "Three very different criminals plan a series of daring heists across Los Santos and Blaine County. Includes access to the online world of GTA Online.",
		genres:      []string{"action", "adventure"}, priceCents: 1499},
	{slug: "baldurs-gate-3", title: "Baldur's Gate 3", productType: "game", platform: "Steam", region: "GLOBAL",
		publisher: "Larian Studios", developer: "Larian Studios", released: day(2023, 8, 3), steamAppID: 1086940,
		description: "A story-rich party RPG set in the Dungeons & Dragons universe. Gather your party, survive a mind flayer's tadpole and decide the fate of the Forgotten Realms.",
		genres:      []string{"adventure", "rpg", "strategy"}, priceCents: 4999, sold: 1},
	{slug: "hades", title: "Hades", productType: "game", platform: "Nintendo", region: "GLOBAL",
		publisher: "Supergiant Games", developer: "Supergiant Games", released: day(2020, 9, 17), steamAppID: 1145360,
		description: "A rogue-like dungeon crawler. Defy the god of the dead as Zagreus, hacking and slashing your way out of the Underworld with the help of the Olympians.",
		genres:      []string{"action", "indie", "rpg"}, priceCents: 1699, originalPriceCents: 2499},
	{slug: "hollow-knight", title: "Hollow Knight", productType: "game", platform: "Steam", region: "GLOBAL",
		publisher: "Team Cherry", developer: "Team Cherry", released: day(2017, 2, 24), steamAppID: 367520,
		description: "A hand-drawn action adventure through Hallownest, a vast ruined kingdom of insects and heroes. Explore twisting caverns and battle tainted creatures.",
		genres:      []string{"action", "adventure", "indie"}, priceCents: 749, originalPriceCents: 1499},
	{slug: "hogwarts-legacy", title: "Hogwarts Legacy", productType: "game", platform: "PlayStation", region: "LITHUANIA",
		publisher: "Warner Bros. Games", developer: "Avalanche Software", released: day(2023, 2, 10), steamAppID: 990080,
		description: "An open-world action RPG set in the 1800s wizarding world. Attend classes at Hogwarts, learn spells and uncover a hidden truth of the past.",
		genres:      []string{"action", "adventure", "rpg"}, priceCents: 2499, originalPriceCents: 5999},
	{slug: "sekiro-shadows-die-twice", title: "Sekiro: Shadows Die Twice", productType: "game", platform: "Steam", region: "GLOBAL",
		publisher: "Activision", developer: "FromSoftware", released: day(2019, 3, 22), steamAppID: 814380,
		description: "Carve your own path as the one-armed wolf, a disgraced shinobi, in a brutal late-1500s Sengoku Japan. Precise sword fights and a prosthetic arm full of tools.",
		genres:      []string{"action", "adventure"}, priceCents: 2999},
	{slug: "terraria", title: "Terraria", productType: "game", platform: "Steam", region: "GLOBAL",
		publisher: "Re-Logic", developer: "Re-Logic", released: day(2011, 5, 16), steamAppID: 105600,
		description: "Dig, fight, explore and build in a 2D sandbox world that is generated for every new game, alone or with friends.",
		genres:      []string{"action", "adventure", "indie"}, priceCents: 499},
	{slug: "cities-skylines", title: "Cities: Skylines", productType: "game", platform: "Steam", region: "GLOBAL",
		publisher: "Paradox Interactive", developer: "Colossal Order", released: day(2015, 3, 10), steamAppID: 255710,
		description: "A modern city builder: lay out roads, zones, public transport and services, and keep a growing city's citizens happy.",
		genres:      []string{"simulation", "strategy"}, priceCents: 699, originalPriceCents: 2799},
	{slug: "doom-eternal", title: "DOOM Eternal", productType: "game", platform: "Xbox", region: "GLOBAL",
		publisher: "Bethesda Softworks", developer: "id Software", released: day(2020, 3, 20), steamAppID: 782330,
		description: "Hell's armies have invaded Earth. Become the Slayer in a fast, brutal first-person shooter and rip and tear across dimensions.",
		genres:      []string{"action", "shooter"}, priceCents: 1499},
	{slug: "disco-elysium", title: "Disco Elysium", productType: "game", platform: "Steam", region: "GLOBAL",
		publisher: "ZA/UM", developer: "ZA/UM", released: day(2019, 10, 15), steamAppID: 632470,
		description: "A detective RPG without combat. Solve a murder in the city of Revachol by talking, thinking and arguing with the voices in your own head.",
		genres:      []string{"adventure", "indie", "rpg"}, priceCents: 999},
	{slug: "starfield", title: "Starfield", productType: "game", platform: "Xbox", region: "GLOBAL",
		publisher: "Bethesda Softworks", developer: "Bethesda Game Studios", released: day(2023, 9, 6), steamAppID: 1716740,
		description: "A space RPG from the makers of Skyrim. Join Constellation, build your own ship and explore the Settled Systems in search of humanity's greatest mystery.",
		genres:      []string{"action", "adventure", "rpg"}, priceCents: 3999, originalPriceCents: 6999},
	{slug: "microsoft-flight-simulator", title: "Microsoft Flight Simulator", productType: "game", platform: "Steam", region: "GLOBAL",
		publisher: "Xbox Game Studios", developer: "Asobo Studio", released: day(2020, 8, 18), steamAppID: 1250410,
		description: "Fly anywhere on a detailed model of the whole planet, with live weather and real-world air traffic, from light planes to airliners.",
		genres:      []string{"simulation"}, priceCents: 4999},

	{slug: "portal-2", title: "Portal 2", productType: "game", platform: "Steam", region: "GLOBAL",
		publisher: "Valve", developer: "Valve", released: day(2011, 4, 18), steamAppID: 620,
		description: "A first-person puzzle game: use the portal gun to solve test chambers in the ruins of Aperture Science, alone or in a two-player co-op campaign.",
		genres:      []string{"action", "adventure"}, priceCents: 299, originalPriceCents: 999},
	{slug: "dark-souls-iii", title: "Dark Souls III", productType: "game", platform: "Steam", region: "GLOBAL",
		publisher: "Bandai Namco Entertainment", developer: "FromSoftware", released: day(2016, 4, 12), steamAppID: 374320,
		description: "A dark fantasy action RPG of punishing, deliberate combat. Journey through the dying Kingdom of Lothric and link the fire once more.",
		genres:      []string{"action", "rpg"}, priceCents: 1999, originalPriceCents: 5999},
	{slug: "subnautica", title: "Subnautica", productType: "game", platform: "Steam", region: "LITHUANIA",
		publisher: "Unknown Worlds Entertainment", developer: "Unknown Worlds Entertainment", released: day(2018, 1, 23), steamAppID: 264710,
		description: "An underwater survival adventure on an alien ocean planet. Gather resources, build a base and submarines, and dive ever deeper.",
		genres:      []string{"adventure", "indie"}, priceCents: 1199, originalPriceCents: 2999},
	{slug: "monster-hunter-world", title: "Monster Hunter: World", productType: "game", platform: "Steam", region: "GLOBAL",
		publisher: "Capcom", developer: "Capcom", released: day(2018, 8, 9), steamAppID: 582010,
		description: "Hunt huge monsters across a living New World, craft gear from what you carve, and team up with up to three friends.",
		genres:      []string{"action", "rpg"}, priceCents: 1499, originalPriceCents: 2999},
	{slug: "black-myth-wukong", title: "Black Myth: Wukong", productType: "game", platform: "Steam", region: "GLOBAL",
		publisher: "Game Science", developer: "Game Science", released: day(2024, 8, 20), steamAppID: 2358720,
		description: "An action RPG based on Journey to the West. As the Destined One, fight legendary foes through the landscapes of ancient China.",
		genres:      []string{"action", "adventure", "rpg"}, priceCents: 4999, originalPriceCents: 5999, sold: 1},
	{slug: "slay-the-spire", title: "Slay the Spire", productType: "game", platform: "Steam", region: "GLOBAL",
		publisher: "Mega Crit", developer: "Mega Crit", released: day(2019, 1, 23), steamAppID: 646570,
		description: "A deck-building rogue-like: craft a unique deck, find powerful relics and climb the ever-changing Spire.",
		genres:      []string{"indie", "strategy"}, priceCents: 699, originalPriceCents: 2499},
	{slug: "grand-theft-auto-vi", title: "Grand Theft Auto VI", productType: "game", platform: "PlayStation", region: "LITHUANIA",
		publisher: "Rockstar Games", developer: "Rockstar Games", released: day(2026, 11, 19), steamAppID: 0,
		description: "Rockstar's return to Vice City and the state of Leonida, following Lucia and Jason through a crime story set in the sun-soaked modern day.",
		genres:      []string{"action", "adventure", "shooter"}, priceCents: 7999},
	{slug: "god-of-war-ragnarok", title: "God of War Ragnarök", productType: "game", platform: "PlayStation", region: "GLOBAL",
		publisher: "Sony Interactive Entertainment", developer: "Santa Monica Studio", released: day(2022, 11, 9), steamAppID: 2322010,
		description: "Kratos and Atreus journey through the Nine Realms as Fimbulwinter ends and Ragnarök draws near.",
		genres:      []string{"action", "adventure"}, priceCents: 3999, originalPriceCents: 6999},
	{slug: "marvels-spider-man-2", title: "Marvel's Spider-Man 2", productType: "game", platform: "PlayStation", region: "GLOBAL",
		publisher: "Sony Interactive Entertainment", developer: "Insomniac Games", released: day(2023, 10, 20), steamAppID: 2651280,
		description: "Peter Parker and Miles Morales swing through an expanded Marvel's New York to face Venom and Kraven the Hunter.",
		genres:      []string{"action", "adventure"}, priceCents: 4999, originalPriceCents: 6999},
	{slug: "ghost-of-tsushima", title: "Ghost of Tsushima", productType: "game", platform: "PlayStation", region: "LITHUANIA",
		publisher: "Sony Interactive Entertainment", developer: "Sucker Punch Productions", released: day(2020, 7, 17), steamAppID: 2215430,
		description: "Samurai Jin Sakai defends the island of Tsushima from the first Mongol invasion of Japan in 1274.",
		genres:      []string{"action", "adventure"}, priceCents: 2999, originalPriceCents: 5999},
	{slug: "horizon-forbidden-west", title: "Horizon Forbidden West", productType: "game", platform: "PlayStation", region: "GLOBAL",
		publisher: "Sony Interactive Entertainment", developer: "Guerrilla Games", released: day(2022, 2, 18), steamAppID: 2420110,
		description: "Aloy ventures into the Forbidden West, a frontier of machines and new tribes, to find the source of a deadly blight.",
		genres:      []string{"action", "adventure", "rpg"}, priceCents: 2499, originalPriceCents: 5999},
	{slug: "the-last-of-us-part-i", title: "The Last of Us Part I", productType: "game", platform: "PlayStation", region: "GLOBAL",
		publisher: "Sony Interactive Entertainment", developer: "Naughty Dog", released: day(2022, 9, 2), steamAppID: 1888930,
		description: "Joel and Ellie cross a ruined post-pandemic America in this remake of Naughty Dog's acclaimed story.",
		genres:      []string{"action", "adventure"}, priceCents: 3999, originalPriceCents: 7999},
	{slug: "gran-turismo-7", title: "Gran Turismo 7", productType: "game", platform: "PlayStation", region: "GLOBAL",
		publisher: "Sony Interactive Entertainment", developer: "Polyphony Digital", released: day(2022, 3, 4), steamAppID: 0,
		description: "The real driving simulator: collect, tune and race hundreds of cars on famous circuits around the world.",
		genres:      []string{"simulation"}, priceCents: 3499, originalPriceCents: 6999},
	{slug: "astro-bot", title: "Astro Bot", productType: "game", platform: "PlayStation", region: "LITHUANIA",
		publisher: "Sony Interactive Entertainment", developer: "Team Asobi", released: day(2024, 9, 6), steamAppID: 0,
		description: "A 3D platformer: Astro crosses more than 50 planets to rescue his crew and rebuild the PS5 mothership.",
		genres:      []string{"action", "adventure"}, priceCents: 4999, originalPriceCents: 5999},
	{slug: "borderlands-3", title: "Borderlands 3", productType: "game", platform: "PlayStation", region: "GLOBAL",
		publisher: "2K", developer: "Gearbox Software", released: day(2019, 9, 13), steamAppID: 397540,
		description: "The looter-shooter returns: blast through new worlds and enemies with a billion guns, solo or in co-op.",
		genres:      []string{"action", "rpg", "shooter"}, priceCents: 899, originalPriceCents: 5999},
	{slug: "doom", title: "DOOM", productType: "game", platform: "PlayStation", region: "GLOBAL",
		publisher: "Bethesda Softworks", developer: "id Software", released: day(2016, 5, 13), steamAppID: 379720,
		description: "The demon-slaying first-person shooter reborn: fast, brutal combat on a Mars research base overrun by Hell.",
		genres:      []string{"action", "shooter"}, priceCents: 799, originalPriceCents: 1999},
	{slug: "titanfall-2", title: "Titanfall 2", productType: "game", platform: "PlayStation", region: "GLOBAL",
		publisher: "Electronic Arts", developer: "Respawn Entertainment", released: day(2016, 10, 28), steamAppID: 1237970,
		description: "A first-person shooter where pilots and their giant Titans fight together, with a story campaign and fast multiplayer.",
		genres:      []string{"action", "shooter"}, priceCents: 499, originalPriceCents: 2999},
	{slug: "helldivers-2", title: "Helldivers 2", productType: "game", platform: "PlayStation", region: "GLOBAL",
		publisher: "Sony Interactive Entertainment", developer: "Arrowhead Game Studios", released: day(2024, 2, 8), steamAppID: 553850,
		description: "A co-op third-person shooter: as elite Helldivers, spread managed democracy across the galaxy, one bug war at a time.",
		genres:      []string{"action", "shooter"}, priceCents: 3499, originalPriceCents: 3999, sold: 1},
	{slug: "halo-the-master-chief-collection", title: "Halo: The Master Chief Collection", productType: "game", platform: "Xbox", region: "GLOBAL",
		publisher: "Xbox Game Studios", developer: "343 Industries", released: day(2014, 11, 11), steamAppID: 976730,
		description: "Master Chief's story in one collection: Halo: Reach, Combat Evolved Anniversary, Halo 2 Anniversary, Halo 3, ODST and Halo 4.",
		genres:      []string{"action", "shooter"}, priceCents: 1999, originalPriceCents: 3999},
	{slug: "halo-infinite", title: "Halo Infinite", productType: "game", platform: "Xbox", region: "GLOBAL",
		publisher: "Xbox Game Studios", developer: "343 Industries", released: day(2021, 12, 8), steamAppID: 1240440,
		description: "Master Chief returns to fight the Banished on Zeta Halo, in the largest Halo campaign so far.",
		genres:      []string{"action", "shooter"}, priceCents: 2999, originalPriceCents: 5999},
	{slug: "forza-motorsport", title: "Forza Motorsport", productType: "game", platform: "Xbox", region: "LITHUANIA",
		publisher: "Xbox Game Studios", developer: "Turn 10 Studios", released: day(2023, 10, 10), steamAppID: 2440510,
		description: "Track racing with over 500 cars, dynamic time of day and weather, and a career that upgrades your cars as you drive.",
		genres:      []string{"simulation"}, priceCents: 3499, originalPriceCents: 6999},
	{slug: "gears-5", title: "Gears 5", productType: "game", platform: "Xbox", region: "GLOBAL",
		publisher: "Xbox Game Studios", developer: "The Coalition", released: day(2019, 9, 10), steamAppID: 1097840,
		description: "Kait Diaz uncovers the origin of the Locust in a third-person shooter campaign, with co-op and versus modes.",
		genres:      []string{"action", "shooter"}, priceCents: 999, originalPriceCents: 2999},
	{slug: "indiana-jones-and-the-great-circle", title: "Indiana Jones and the Great Circle", productType: "game", platform: "Xbox", region: "GLOBAL",
		publisher: "Bethesda Softworks", developer: "MachineGames", released: day(2024, 12, 9), steamAppID: 2677660,
		description: "A first-person adventure set in 1937: Indy races rival forces around the world to uncover a secret connecting ancient sites.",
		genres:      []string{"action", "adventure"}, priceCents: 5499, originalPriceCents: 6999},
	{slug: "senuas-saga-hellblade-ii", title: "Senua's Saga: Hellblade II", productType: "game", platform: "Xbox", region: "GLOBAL",
		publisher: "Xbox Game Studios", developer: "Ninja Theory", released: day(2024, 5, 21), steamAppID: 2461850,
		description: "Senua travels to Viking-age Iceland in a brutal, cinematic journey through myth and her own mind.",
		genres:      []string{"action", "adventure"}, priceCents: 2999, originalPriceCents: 4999},
	{slug: "it-takes-two", title: "It Takes Two", productType: "game", platform: "Xbox", region: "GLOBAL",
		publisher: "Electronic Arts", developer: "Hazelight Studios", released: day(2021, 3, 26), steamAppID: 1426210,
		description: "A co-op-only adventure: Cody and May, turned into dolls, must work together to fix their relationship.",
		genres:      []string{"action", "adventure"}, priceCents: 1499, originalPriceCents: 3999},
	{slug: "the-legend-of-zelda-tears-of-the-kingdom", title: "The Legend of Zelda: Tears of the Kingdom", productType: "game", platform: "Nintendo", region: "GLOBAL",
		publisher: "Nintendo", developer: "Nintendo EPD", released: day(2023, 5, 12), steamAppID: 0,
		description: "Link explores the land and skies of Hyrule, building vehicles and weapons with new abilities, to find Princess Zelda.",
		genres:      []string{"action", "adventure"}, priceCents: 5999, originalPriceCents: 6999, sold: 1},
	{slug: "mario-kart-8-deluxe", title: "Mario Kart 8 Deluxe", productType: "game", platform: "Nintendo", region: "GLOBAL",
		publisher: "Nintendo", developer: "Nintendo EPD", released: day(2017, 4, 28), steamAppID: 0,
		description: "Race and battle Mario and friends on 48 courses, with up to 12 players online or 4 on one console.",
		genres:      []string{"action"}, priceCents: 4499, originalPriceCents: 5999},
	{slug: "super-mario-bros-wonder", title: "Super Mario Bros. Wonder", productType: "game", platform: "Nintendo", region: "LITHUANIA",
		publisher: "Nintendo", developer: "Nintendo EPD", released: day(2023, 10, 20), steamAppID: 0,
		description: "A new 2D Mario adventure in the Flower Kingdom, where Wonder Flowers twist every level in surprising ways.",
		genres:      []string{"action", "adventure"}, priceCents: 4999, originalPriceCents: 5999},
	{slug: "animal-crossing-new-horizons", title: "Animal Crossing: New Horizons", productType: "game", platform: "Nintendo", region: "GLOBAL",
		publisher: "Nintendo", developer: "Nintendo EPD", released: day(2020, 3, 20), steamAppID: 0,
		description: "Move to a deserted island and build a community: gather, craft and decorate at your own pace with animal neighbours.",
		genres:      []string{"simulation"}, priceCents: 4499, originalPriceCents: 5999},
	{slug: "pokemon-scarlet", title: "Pokémon Scarlet", productType: "game", platform: "Nintendo", region: "GLOBAL",
		publisher: "Nintendo", developer: "Game Freak", released: day(2022, 11, 18), steamAppID: 0,
		description: "The first open-world Pokémon game: explore the Paldea region, catch Pokémon and choose your own path.",
		genres:      []string{"adventure", "rpg"}, priceCents: 4999, originalPriceCents: 5999},
	{slug: "celeste", title: "Celeste", productType: "game", platform: "Nintendo", region: "GLOBAL",
		publisher: "Maddy Makes Games", developer: "Maddy Makes Games", released: day(2018, 1, 25), steamAppID: 504230,
		description: "Help Madeline climb Celeste Mountain in a tight, challenging platformer about facing your inner demons.",
		genres:      []string{"action", "adventure", "indie"}, priceCents: 499, originalPriceCents: 1999},
	{slug: "dead-cells", title: "Dead Cells", productType: "game", platform: "Nintendo", region: "LITHUANIA",
		publisher: "Motion Twin", developer: "Motion Twin", released: day(2018, 8, 7), steamAppID: 588650,
		description: "A rogue-lite action platformer: explore an ever-changing castle, die, learn and try again.",
		genres:      []string{"action", "adventure", "indie"}, priceCents: 1199, originalPriceCents: 2499},
	{slug: "cuphead", title: "Cuphead", productType: "game", platform: "Nintendo", region: "GLOBAL",
		publisher: "Studio MDHR", developer: "Studio MDHR", released: day(2019, 4, 18), steamAppID: 268910,
		description: "A run-and-gun game drawn in the style of 1930s cartoons, built around tough boss fights.",
		genres:      []string{"action", "indie"}, priceCents: 1499, originalPriceCents: 1999},
	{slug: "the-witcher-3-hearts-of-stone", title: "The Witcher 3: Wild Hunt – Hearts of Stone", productType: "dlc", platform: "Steam", region: "GLOBAL",
		publisher: "CD PROJEKT RED", developer: "CD PROJEKT RED", released: day(2015, 10, 13), steamAppID: 378649,
		description: "Geralt is hired to fight a bandit captain and becomes tangled with Olgierd von Everec and the mysterious Man of Glass. Requires the base game.",
		genres:      []string{"adventure", "rpg"}, priceCents: 999},
	{slug: "sid-meiers-civilization-vi-gathering-storm", title: "Sid Meier's Civilization VI: Gathering Storm", productType: "dlc", platform: "Steam", region: "LITHUANIA",
		publisher: "2K", developer: "Firaxis Games", released: day(2019, 2, 14), steamAppID: 947510,
		description: "An expansion that brings climate change, natural disasters, the World Congress and nine new civilizations. Requires the base game.",
		genres:      []string{"strategy"}, priceCents: 1499, originalPriceCents: 3999},
	{slug: "cities-skylines-after-dark", title: "Cities: Skylines – After Dark", productType: "dlc", platform: "Steam", region: "GLOBAL",
		publisher: "Paradox Interactive", developer: "Colossal Order", released: day(2015, 9, 24), steamAppID: 369150,
		description: "A day and night cycle for your city, with nightlife, tourism, leisure districts and new services. Requires the base game.",
		genres:      []string{"simulation", "strategy"}, priceCents: 599, originalPriceCents: 1499},
	{slug: "starfield-shattered-space", title: "Starfield: Shattered Space", productType: "dlc", platform: "Xbox", region: "GLOBAL",
		publisher: "Bethesda Softworks", developer: "Bethesda Game Studios", released: day(2024, 9, 30), steamAppID: 2721670,
		description: "An expansion set on Va'ruun'kai, home of House Va'ruun, with a new story, weapons and gear. Requires the base game.",
		genres:      []string{"action", "rpg"}, priceCents: 1999, originalPriceCents: 2999},
	{slug: "doom-eternal-the-ancient-gods-part-one", title: "DOOM Eternal: The Ancient Gods – Part One", productType: "dlc", platform: "Xbox", region: "GLOBAL",
		publisher: "Bethesda Softworks", developer: "id Software", released: day(2020, 10, 20), steamAppID: 1098292,
		description: "The first campaign expansion for DOOM Eternal: the Slayer fights to restore balance after defeating the Khan Maykr. Requires the base game.",
		genres:      []string{"action", "shooter"}, priceCents: 999, originalPriceCents: 1999},
	{slug: "forza-horizon-5-rally-adventure", title: "Forza Horizon 5: Rally Adventure", productType: "dlc", platform: "Xbox", region: "LITHUANIA",
		publisher: "Xbox Game Studios", developer: "Playground Games", released: day(2023, 3, 29), steamAppID: 1613281,
		description: "A rally expansion: a new map, Sierra Nueva, with gravel stages, night races and new rally cars. Requires the base game.",
		genres:      []string{"simulation"}, priceCents: 1499},
	{slug: "monster-hunter-world-iceborne", title: "Monster Hunter World: Iceborne", productType: "dlc", platform: "PlayStation", region: "GLOBAL",
		publisher: "Capcom", developer: "Capcom", released: day(2019, 9, 6), steamAppID: 1118010,
		description: "A massive expansion: hunt new monsters in the frozen Hoarfrost Reach, with Master Rank quests and gear. Requires the base game.",
		genres:      []string{"action", "rpg"}, priceCents: 1999, originalPriceCents: 3999},
	{slug: "dark-souls-iii-the-ringed-city", title: "Dark Souls III: The Ringed City", productType: "dlc", platform: "PlayStation", region: "GLOBAL",
		publisher: "Bandai Namco Entertainment", developer: "FromSoftware", released: day(2017, 3, 28), steamAppID: 506971,
		description: "The final expansion for Dark Souls III, a journey to the end of the world and the Ringed City. Requires the base game.",
		genres:      []string{"action", "rpg"}, priceCents: 999, originalPriceCents: 1499},
	{slug: "cuphead-the-delicious-last-course", title: "Cuphead: The Delicious Last Course", productType: "dlc", platform: "Nintendo", region: "GLOBAL",
		publisher: "Studio MDHR", developer: "Studio MDHR", released: day(2022, 6, 30), steamAppID: 1117850,
		description: "A new island, new bosses and a new playable character, Ms. Chalice. Requires the base game.",
		genres:      []string{"action", "indie"}, priceCents: 749},
	{slug: "dead-cells-return-to-castlevania", title: "Dead Cells: Return to Castlevania", productType: "dlc", platform: "Nintendo", region: "GLOBAL",
		publisher: "Motion Twin", developer: "Motion Twin", released: day(2023, 3, 6), steamAppID: 2101430,
		description: "Team up with Richter Belmont and Alucard in Dracula's castle, with new biomes, weapons and bosses. Requires the base game.",
		genres:      []string{"action", "adventure", "indie"}, priceCents: 999},
	{slug: "animal-crossing-new-horizons-happy-home-paradise", title: "Animal Crossing: New Horizons – Happy Home Paradise", productType: "dlc", platform: "Nintendo", region: "LITHUANIA",
		publisher: "Nintendo", developer: "Nintendo EPD", released: day(2021, 11, 5), steamAppID: 0,
		description: "Design holiday homes for villagers on a new archipelago, and bring your new skills home. Requires the base game.",
		genres:      []string{"simulation"}, priceCents: 2499},
	{slug: "mario-kart-8-deluxe-booster-course-pass", title: "Mario Kart 8 Deluxe – Booster Course Pass", productType: "dlc", platform: "Nintendo", region: "GLOBAL",
		publisher: "Nintendo", developer: "Nintendo EPD", released: day(2022, 3, 18), steamAppID: 0,
		description: "48 remastered courses from across the Mario Kart series, released in six waves. Requires the base game.",
		genres:      []string{"action"}, priceCents: 2499},

	// Gaming eCards: platform wallets, subscriptions and game currencies.
	{slug: "steam-gift-card-5-eur", title: "Steam Gift Card 5 EUR", productType: "giftcard", platform: "Steam", region: "GLOBAL",
		description: "Adds 5 EUR to a Steam Wallet. Use it on games, DLC and in-game items on Steam.", priceCents: 500},
	{slug: "steam-gift-card-10-eur", title: "Steam Gift Card 10 EUR", productType: "giftcard", platform: "Steam", region: "GLOBAL",
		description: "Adds 10 EUR to a Steam Wallet. Use it on games, DLC and in-game items on Steam.", priceCents: 1000, sold: 1},
	{slug: "steam-gift-card-20-eur", title: "Steam Gift Card 20 EUR", productType: "giftcard", platform: "Steam", region: "GLOBAL",
		description: "Adds 20 EUR to a Steam Wallet. Use it on games, DLC and in-game items on Steam.", priceCents: 2000},
	{slug: "steam-gift-card-50-eur", title: "Steam Gift Card 50 EUR", productType: "giftcard", platform: "Steam", region: "GLOBAL",
		description: "Adds 50 EUR to a Steam Wallet. Use it on games, DLC and in-game items on Steam.", priceCents: 5000},
	{slug: "playstation-store-gift-card-10-eur", title: "PlayStation Store Gift Card 10 EUR", productType: "giftcard", platform: "PlayStation", region: "LITHUANIA",
		description: "Adds 10 EUR to a PlayStation Store wallet. Works on Lithuanian accounts only.", priceCents: 1000},
	{slug: "playstation-store-gift-card-25-eur", title: "PlayStation Store Gift Card 25 EUR", productType: "giftcard", platform: "PlayStation", region: "LITHUANIA",
		description: "Adds 25 EUR to a PlayStation Store wallet. Works on Lithuanian accounts only.", priceCents: 2500},
	{slug: "playstation-store-gift-card-50-eur", title: "PlayStation Store Gift Card 50 EUR", productType: "giftcard", platform: "PlayStation", region: "LITHUANIA",
		description: "Adds 50 EUR to a PlayStation Store wallet. Works on Lithuanian accounts only.", priceCents: 5000},
	{slug: "xbox-gift-card-15-eur", title: "Xbox Gift Card 15 EUR", productType: "giftcard", platform: "Xbox", region: "GLOBAL",
		description: "Adds 15 EUR to a Microsoft account.", priceCents: 1500},
	{slug: "xbox-gift-card-25-eur", title: "Xbox Gift Card 25 EUR", productType: "giftcard", platform: "Xbox", region: "LITHUANIA",
		description: "Adds 25 EUR to a Microsoft account. Use it on games, add-ons and subscriptions in the Microsoft Store.", priceCents: 2500},
	{slug: "nintendo-eshop-card-15-eur", title: "Nintendo eShop Card 15 EUR", productType: "giftcard", platform: "Nintendo", region: "GLOBAL",
		description: "Adds 15 EUR to a Nintendo Account for games and DLC in the Nintendo eShop.", priceCents: 1500},
	{slug: "nintendo-eshop-card-30-eur", title: "Nintendo eShop Card 30 EUR", productType: "giftcard", platform: "Nintendo", region: "GLOBAL",
		description: "Adds 30 EUR to a Nintendo Account.", priceCents: 3000, originalPriceCents: 3200},
	{slug: "roblox-gift-card-10-eur", title: "Roblox Gift Card 10 EUR", productType: "giftcard", platform: "Other", region: "GLOBAL",
		description: "Adds 10 EUR of credit to a Roblox account, to spend on Robux or a Premium membership.", priceCents: 1000},

	{slug: "steam-gift-card-100-eur", title: "Steam Gift Card 100 EUR", productType: "giftcard", platform: "Steam", region: "LITHUANIA",
		description: "Adds 100 EUR to a Steam Wallet. Works on Lithuanian accounts only.", priceCents: 10000},
	{slug: "playstation-plus-essential-12-months", title: "PlayStation Plus Essential 12 Months", productType: "giftcard", platform: "PlayStation", region: "LITHUANIA",
		description: "A 12-month PlayStation Plus Essential membership: online multiplayer, monthly games and cloud saves. Works on Lithuanian accounts only.", priceCents: 7199, originalPriceCents: 7999},
	{slug: "playstation-store-gift-card-20-eur", title: "PlayStation Store Gift Card 20 EUR", productType: "giftcard", platform: "PlayStation", region: "GLOBAL",
		description: "Adds 20 EUR to a PlayStation Store wallet.", priceCents: 2000},
	{slug: "xbox-gift-card-50-eur", title: "Xbox Gift Card 50 EUR", productType: "giftcard", platform: "Xbox", region: "LITHUANIA",
		description: "Adds 50 EUR to a Microsoft account. Use it on games, add-ons and subscriptions in the Microsoft Store.", priceCents: 5000},
	{slug: "xbox-game-pass-ultimate-1-month", title: "Xbox Game Pass Ultimate 1 Month", productType: "giftcard", platform: "Xbox", region: "GLOBAL",
		description: "One month of Xbox Game Pass Ultimate: hundreds of games on console, PC and cloud, plus online multiplayer.", priceCents: 1799, originalPriceCents: 2299, sold: 1},
	{slug: "nintendo-eshop-card-50-eur", title: "Nintendo eShop Card 50 EUR", productType: "giftcard", platform: "Nintendo", region: "LITHUANIA",
		description: "Adds 50 EUR to a Nintendo Account for games and DLC in the Nintendo eShop.", priceCents: 5000},
	{slug: "nintendo-switch-online-12-months", title: "Nintendo Switch Online 12 Months", productType: "giftcard", platform: "Nintendo", region: "GLOBAL",
		description: "A 12-month Nintendo Switch Online individual membership: online play, cloud saves and classic games.", priceCents: 1999},
	{slug: "fortnite-1000-v-bucks", title: "Fortnite 1,000 V-Bucks", productType: "giftcard", platform: "Other", region: "GLOBAL",
		description: "1,000 V-Bucks for Fortnite, to spend on outfits, emotes and the Battle Pass.", priceCents: 799, originalPriceCents: 899},
	{slug: "razer-gold-gift-card-50-eur", title: "Razer Gold Gift Card 50 EUR", productType: "giftcard", platform: "Other", region: "GLOBAL",
		description: "Adds 50 EUR of Razer Gold, a game credit accepted in thousands of games and stores.", priceCents: 5000},
	{slug: "valorant-gift-card-10-eur", title: "Valorant Gift Card 10 EUR", productType: "giftcard", platform: "Other", region: "LITHUANIA",
		description: "Adds 10 EUR of Valorant Points to a Riot account in the Europe region.", priceCents: 1000},

	// eGift cards for other shops and services.
	{slug: "bookshop-egift-card-25-eur", title: "Bookshop eGift Card 25 EUR", productType: "egift", platform: "Other", region: "LITHUANIA",
		description: "A 25 EUR eGift card for an online bookshop.", priceCents: 2500},
	{slug: "netflix-gift-card-25-eur", title: "Netflix Gift Card 25 EUR", productType: "egift", platform: "Other", region: "LITHUANIA",
		description: "Adds 25 EUR to a Netflix account, used to pay for the membership. Works on Lithuanian accounts.", priceCents: 2500},
	{slug: "spotify-premium-gift-card-30-eur", title: "Spotify Premium Gift Card 30 EUR", productType: "egift", platform: "Other", region: "LITHUANIA",
		description: "Pays 30 EUR towards Spotify Premium: ad-free music, offline listening and unlimited skips.", priceCents: 3000},
	{slug: "google-play-gift-card-15-eur", title: "Google Play Gift Card 15 EUR", productType: "egift", platform: "Other", region: "LITHUANIA",
		description: "Adds 15 EUR to a Google Play balance for apps, games, books and in-app items.", priceCents: 1500, sold: 1},
	{slug: "apple-gift-card-25-eur", title: "Apple Gift Card 25 EUR", productType: "egift", platform: "Other", region: "LITHUANIA",
		description: "Adds 25 EUR to an Apple Account for apps, games, iCloud+ and other Apple services.", priceCents: 2500},
	{slug: "amazon-de-gift-card-25-eur", title: "Amazon.de Gift Card 25 EUR", productType: "egift", platform: "Other", region: "GLOBAL",
		description: "A 25 EUR gift card for Amazon.de, redeemable on any eligible item sold on the German Amazon store.", priceCents: 2500},
	{slug: "zalando-gift-card-25-eur", title: "Zalando Gift Card 25 EUR", productType: "egift", platform: "Other", region: "LITHUANIA",
		description: "A 25 EUR gift card for Zalando's online fashion store.", priceCents: 2500, originalPriceCents: 2700},
	{slug: "google-play-gift-card-25-eur", title: "Google Play Gift Card 25 EUR", productType: "egift", platform: "Other", region: "LITHUANIA",
		description: "Adds 25 EUR to a Google Play balance for apps, games, books and in-app items.", priceCents: 2500},
	{slug: "google-play-gift-card-50-eur", title: "Google Play Gift Card 50 EUR", productType: "egift", platform: "Other", region: "GLOBAL",
		description: "Adds 50 EUR to a Google Play balance for apps, games, books and in-app items.", priceCents: 5000},
	{slug: "apple-gift-card-50-eur", title: "Apple Gift Card 50 EUR", productType: "egift", platform: "Other", region: "LITHUANIA",
		description: "Adds 50 EUR to an Apple Account for apps, games, iCloud+ and other Apple services.", priceCents: 5000},
	{slug: "uber-gift-card-25-eur", title: "Uber Gift Card 25 EUR", productType: "egift", platform: "Other", region: "GLOBAL",
		description: "Adds 25 EUR to an Uber account, for rides and Uber Eats orders.", priceCents: 2500},
	{slug: "uber-eats-gift-card-25-eur", title: "Uber Eats Gift Card 25 EUR", productType: "egift", platform: "Other", region: "LITHUANIA",
		description: "Adds 25 EUR to an Uber account, for food delivery with Uber Eats.", priceCents: 2500},
	{slug: "airbnb-gift-card-50-eur", title: "Airbnb Gift Card 50 EUR", productType: "egift", platform: "Other", region: "GLOBAL",
		description: "A 50 EUR Airbnb gift card for stays and experiences.", priceCents: 5000},
	{slug: "ikea-gift-card-50-eur", title: "IKEA Gift Card 50 EUR", productType: "egift", platform: "Other", region: "LITHUANIA",
		description: "A 50 EUR IKEA gift card for furniture and home accessories.", priceCents: 5000},
	{slug: "discord-nitro-1-month", title: "Discord Nitro 1 Month", productType: "egift", platform: "Other", region: "GLOBAL",
		description: "One month of Discord Nitro: bigger uploads, HD streaming, custom emoji everywhere and two server boosts.", priceCents: 999},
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

// coverKey is where p's cover lives in R2: JPEG art for games and DLC, a
// generated PNG for gift cards.
func coverKey(p product) string {
	if hasArt(p) {
		return "covers/" + p.slug + ".jpg"
	}
	return "covers/" + p.slug + ".png"
}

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
