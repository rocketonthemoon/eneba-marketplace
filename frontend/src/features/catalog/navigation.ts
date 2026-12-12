
export const HERO_SLIDES = [
  {
    id: 'marketplace-home',
    title: 'The Game Awards · Best of the Best',
    image: '/assets/001e7c58.jpg',
    targetQuery: '',
  },
  {
    id: 'mega-giveaway',
    title: 'Eneba Marketplace Deals',
    image: '/assets/d8a39778.png',
    targetQuery: 'game',
  },
  {
    id: 'instant-delivery',
    title: 'Instant Key Delivery',
    image: '/assets/8cbab248.png',
    targetQuery: '',
  },
  {
    id: 'wallet-cashback',
    title: 'Gift Cards & Cashback',
    image: '/assets/9553ff99.png',
    targetQuery: 'gift',
  },
];

// Links into the store: platforms and types are the API's own values (search.md).
export const QUICK_CATEGORIES = [
  { id: 'cat-games', label: 'Games', path: '/store?type=game' },
  { id: 'cat-gaming-ecards', label: 'Gaming eCards', path: '/store?type=giftcard' },
  { id: 'cat-egift', label: 'eGift Cards', path: '/store?type=egift' },
  { id: 'cat-emoney', label: 'E-money', path: '/store?type=giftcard' },
  { id: 'cat-steam', label: 'Steam', path: '/store?platform=Steam' },
  { id: 'cat-steam-gift', label: 'Steam Gift Cards', path: '/store?type=giftcard&platform=Steam' },
  { id: 'cat-psn', label: 'PSN', path: '/store?platform=PlayStation' },
  { id: 'cat-xbox', label: 'Xbox', path: '/store?platform=Xbox' },
];

// `genre` is the API's genre id: each tile opens /store?genre=… (search.md).
export const GENRES = [
  { id: 'genre-adventure', genre: 'adventure', label: 'Adventure' },
  { id: 'genre-indie', genre: 'indie', label: 'Indie' },
  { id: 'genre-sim', genre: 'simulation', label: 'Simulation' },
  { id: 'genre-strategy', genre: 'strategy', label: 'Strategy' },
  { id: 'genre-action', genre: 'action', label: 'Action' },
  { id: 'genre-rpg', genre: 'rpg', label: 'RPG' },
  { id: 'genre-fps', genre: 'shooter', label: 'FPS / TPS' },
];

