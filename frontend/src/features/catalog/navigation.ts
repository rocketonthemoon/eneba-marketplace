// Static home-page navigation: links into the store, not product data.

import type { MessageKey } from '@/shared/i18n/en';
import type { Named } from '@/shared/i18n/named';

// Links into the store: platforms and types are the API's own values (search.md).
export const QUICK_CATEGORIES: ({ id: string; path: string } & Named)[] = [
  { id: 'cat-games', label: 'type.game', path: '/store?type=game' },
  { id: 'cat-gaming-ecards', label: 'type.giftcard', path: '/store?type=giftcard' },
  { id: 'cat-egift', label: 'type.egift', path: '/store?type=egift' },
  { id: 'cat-emoney', label: 'nav.eMoney', path: '/store?type=giftcard' },
  { id: 'cat-steam', brand: 'Steam', path: '/store?platform=Steam' },
  { id: 'cat-steam-gift', label: 'menu.steamGiftCards', path: '/store?type=giftcard&platform=Steam' },
  { id: 'cat-psn', brand: 'PSN', path: '/store?platform=PlayStation' },
  { id: 'cat-xbox', brand: 'Xbox', path: '/store?platform=Xbox' },
];

// `genre` is the API's genre id: each tile opens /store?genre=… (search.md).
export const GENRES = [
  { id: 'genre-adventure', genre: 'adventure', label: 'genre.adventure' },
  { id: 'genre-indie', genre: 'indie', label: 'genre.indie' },
  { id: 'genre-sim', genre: 'simulation', label: 'genre.simulation' },
  { id: 'genre-strategy', genre: 'strategy', label: 'genre.strategy' },
  { id: 'genre-action', genre: 'action', label: 'genre.action' },
  { id: 'genre-rpg', genre: 'rpg', label: 'genre.rpg' },
  { id: 'genre-fps', genre: 'shooter', label: 'genre.shooter' },
] as const satisfies readonly { id: string; genre: string; label: MessageKey }[];

