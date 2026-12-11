import type { Product } from '../types';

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

export const QUICK_CATEGORIES = [
  { id: 'cat-games', label: 'Games', filterType: 'game' as const },
  { id: 'cat-gaming-ecards', label: 'Gaming eCards', filterType: 'giftcard' as const },
  { id: 'cat-egift', label: 'eGift Cards', filterType: 'egift' as const },
  { id: 'cat-emoney', label: 'E-money', filterType: 'giftcard' as const },
  { id: 'cat-steam', label: 'Steam', platform: 'Steam' },
  { id: 'cat-steam-gift', label: 'Steam Gift Cards', platform: 'Steam Gift Card' },
  { id: 'cat-psn', label: 'PSN', platform: 'PSN' },
  { id: 'cat-xbox', label: 'Xbox', platform: 'Xbox Live' },
];

export const GENRES = [
  { id: 'genre-adventure', label: 'Adventure' },
  { id: 'genre-indie', label: 'Indie' },
  { id: 'genre-sim', label: 'Simulation' },
  { id: 'genre-strategy', label: 'Strategy' },
  { id: 'genre-action', label: 'Action' },
  { id: 'genre-rpg', label: 'RPG' },
  { id: 'genre-fps', label: 'FPS / TPS' },
];

// Initial catalog starts empty until populated from the backend API.
export const PRODUCTS: Product[] = [];
