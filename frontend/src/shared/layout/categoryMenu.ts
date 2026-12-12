// The category side menu: static links into the store (search.md parameters).

import type { Named } from '../i18n/named';

/** A menu row: a dictionary key, or a brand name that is never translated. */
export type CategoryMenuNode = {
  id: string;
  path?: string;
  children?: CategoryMenuNode[];
} & Named;

export const CATEGORY_MENU_TREE: CategoryMenuNode[] = [
  { id: 'all-offers', label: 'menu.allOffers', path: '/store' },
  {
    id: 'mobile-games',
    label: 'menu.mobileGames',
    children: [
      { id: 'mobile-all', label: 'menu.allOffers', path: '/store?type=game' },
      { id: 'mobile-pubg', brand: 'PUBG Mobile', path: '/store?q=PUBG' },
      { id: 'mobile-mlbb', brand: 'Mobile Legends', path: '/store?q=Mobile%20Legends' },
      { id: 'mobile-roblox', brand: 'Roblox', path: '/store?q=Roblox' },
      { id: 'mobile-brawl', brand: 'Brawl Stars', path: '/store?q=Brawl' },
      { id: 'mobile-genshin', brand: 'Genshin Impact', path: '/store?q=Genshin' },
      { id: 'mobile-freefire', brand: 'Free Fire', path: '/store?q=Free%20Fire' },
      { id: 'mobile-codm', brand: 'Call of Duty Mobile', path: '/store?q=Call%20of%20Duty' },
    ],
  },
  {
    id: 'games',
    label: 'menu.games',
    children: [
      { id: 'games-all', label: 'menu.allOffers', path: '/store?type=game' },
      {
        id: 'games-platforms',
        label: 'menu.gamesByPlatform',
        children: [
          { id: 'games-plat-all', label: 'menu.allOffers', path: '/store?type=game' },
          { id: 'games-plat-steam', label: 'menu.steamGames', path: '/store?type=game&platform=Steam' },
          { id: 'games-plat-psn', label: 'menu.playstationGames', path: '/store?platform=PlayStation' },
          { id: 'games-plat-xbox', label: 'menu.xboxGames', path: '/store?platform=Xbox' },
          { id: 'games-plat-windows', brand: 'Windows Store', path: '/store?type=game&platform=Other' },
        ],
      },
      { id: 'games-action', label: 'menu.action', path: '/store?type=game&genre=action' },
      { id: 'games-adventure', label: 'menu.adventure', path: '/store?type=game&genre=adventure' },
      { id: 'games-rpg', label: 'menu.rpg', path: '/store?type=game&genre=rpg' },
      { id: 'games-strategy', label: 'menu.strategy', path: '/store?type=game&genre=strategy' },
    ],
  },
  { id: 'steam-accounts', label: 'menu.steamAccounts', path: '/store?platform=Steam' },
  {
    id: 'gaming-ecards',
    label: 'menu.gamingECards',
    children: [
      { id: 'gec-all', label: 'menu.allOffers', path: '/store?type=giftcard' },
      { id: 'gec-steam', label: 'menu.steamGiftCards', path: '/store?type=giftcard&platform=Steam' },
      { id: 'gec-roblox', label: 'menu.robloxGiftCards', path: '/store?type=giftcard&q=Roblox' },
      { id: 'gec-psn', label: 'menu.psStoreCards', path: '/store?platform=PlayStation' },
      { id: 'gec-xbox', label: 'menu.xboxGiftCards', path: '/store?platform=Xbox' },
    ],
  },
  {
    id: 'egift-cards',
    label: 'menu.eGiftCards',
    children: [
      { id: 'egift-all', label: 'menu.allOffers', path: '/store?type=egift' },
      {
        id: 'popular-egift-cards',
        label: 'menu.popularEGiftCards',
        children: [
          { id: 'pop-egift-all', label: 'menu.allOffers', path: '/store?type=egift' },
          { id: 'pop-eneba-gc', label: 'menu.enebaGiftCards', path: '/wallet' },
          { id: 'pop-razer-gold', label: 'menu.razerGiftCards', path: '/store?type=egift&q=Razer' },
          { id: 'pop-itunes', label: 'menu.itunesGiftCards', path: '/store?type=egift&q=iTunes' },
          { id: 'pop-discord', brand: 'Discord', path: '/store?type=egift&q=Discord' },
          { id: 'pop-spotify', label: 'menu.spotifyGiftCards', path: '/store?type=egift&q=Spotify' },
          { id: 'pop-amazon', label: 'menu.amazonGiftCards', path: '/store?type=egift&q=Amazon' },
          { id: 'pop-gplay', label: 'menu.googlePlayGiftCards', path: '/store?type=egift&q=Google%20Play' },
          { id: 'pop-netflix', label: 'menu.netflixGiftCards', path: '/store?type=egift&q=Netflix' },
        ],
      },
      {
        id: 'entertainment',
        label: 'menu.entertainment',
        children: [
          { id: 'ent-all', label: 'menu.allOffers', path: '/store?type=egift' },
          { id: 'ent-netflix', brand: 'Netflix', path: '/store?type=egift&q=Netflix' },
          { id: 'ent-spotify', brand: 'Spotify', path: '/store?type=egift&q=Spotify' },
          { id: 'ent-youtube', brand: 'YouTube Premium', path: '/store?type=egift&q=YouTube' },
        ],
      },
      { id: 'shopping', label: 'menu.shopping', path: '/store?type=egift' },
      { id: 'vpn', brand: 'VPN', path: '/store?type=egift&q=VPN' },
    ],
  },
  {
    id: 'emoney-cards',
    label: 'menu.eMoneyCards',
    children: [
      { id: 'em-all', label: 'menu.allOffers', path: '/store?type=giftcard' },
      { id: 'em-paysafecard', brand: 'Paysafecard', path: '/store?type=giftcard&q=Paysafecard' },
      { id: 'em-neosurf', brand: 'Neosurf', path: '/store?type=giftcard&q=Neosurf' },
    ],
  },
  {
    id: 'psn',
    brand: 'PSN',
    children: [
      { id: 'psn-all', label: 'menu.allOffers', path: '/store?platform=PlayStation' },
      { id: 'psn-plus', brand: 'PlayStation Plus', path: '/store?platform=PlayStation&q=Plus' },
      { id: 'psn-cards', label: 'menu.psnGiftCards', path: '/store?platform=PlayStation&type=giftcard' },
    ],
  },
  {
    id: 'xbox',
    brand: 'Xbox',
    children: [
      { id: 'xbox-all', label: 'menu.allOffers', path: '/store?platform=Xbox' },
      { id: 'xbox-gp', brand: 'Xbox Game Pass', path: '/store?platform=Xbox&q=Game%20Pass' },
      { id: 'xbox-cards', label: 'menu.xboxGiftCards', path: '/store?platform=Xbox&type=giftcard' },
    ],
  },
  {
    id: 'nintendo',
    brand: 'Nintendo',
    children: [
      { id: 'nin-all', label: 'menu.allOffers', path: '/store?platform=Nintendo' },
      { id: 'nin-eshop', label: 'menu.nintendoGiftCards', path: '/store?type=giftcard&q=Nintendo' },
    ],
  },
  {
    id: 'software',
    label: 'menu.software',
    children: [
      { id: 'sw-all', label: 'menu.allOffers', path: '/store?q=Software' },
      { id: 'sw-os', label: 'menu.operatingSystems', path: '/store?q=Windows' },
      { id: 'sw-office', brand: 'Microsoft Office', path: '/store?q=Office' },
    ],
  },
  { id: 'mobile-recharges', label: 'menu.mobileRecharges', path: '/store?type=giftcard' },
  {
    id: 'esim',
    brand: 'eSIM',
    children: [
      { id: 'esim-all', label: 'menu.allOffers', path: '/store?q=eSIM' },
    ],
  },
  { id: 'gift-guide', label: 'menu.enebiumClub', path: '/enebium' },
];
