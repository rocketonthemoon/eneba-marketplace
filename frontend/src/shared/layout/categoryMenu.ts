// The category side menu: static links into the store (search.md parameters).

export interface CategoryMenuNode {
  id: string;
  label: string;
  path?: string;
  children?: CategoryMenuNode[];
}

export const CATEGORY_MENU_TREE: CategoryMenuNode[] = [
  { id: 'all-offers', label: 'All offers', path: '/store' },
  {
    id: 'mobile-games',
    label: 'Mobile games',
    children: [
      { id: 'mobile-all', label: 'All offers', path: '/store?type=game' },
      { id: 'mobile-pubg', label: 'PUBG Mobile', path: '/store?q=PUBG' },
      { id: 'mobile-mlbb', label: 'Mobile Legends', path: '/store?q=Mobile%20Legends' },
      { id: 'mobile-roblox', label: 'Roblox', path: '/store?q=Roblox' },
      { id: 'mobile-brawl', label: 'Brawl Stars', path: '/store?q=Brawl' },
      { id: 'mobile-genshin', label: 'Genshin Impact', path: '/store?q=Genshin' },
      { id: 'mobile-freefire', label: 'Free Fire', path: '/store?q=Free%20Fire' },
      { id: 'mobile-codm', label: 'Call of Duty Mobile', path: '/store?q=Call%20of%20Duty' },
    ],
  },
  {
    id: 'games',
    label: 'Games',
    children: [
      { id: 'games-all', label: 'All offers', path: '/store?type=game' },
      {
        id: 'games-platforms',
        label: 'Games by platform',
        children: [
          { id: 'games-plat-all', label: 'All offers', path: '/store?type=game' },
          { id: 'games-plat-steam', label: 'Steam Games', path: '/store?type=game&platform=Steam' },
          { id: 'games-plat-psn', label: 'PlayStation Games', path: '/store?platform=PlayStation' },
          { id: 'games-plat-xbox', label: 'Xbox Games', path: '/store?platform=Xbox' },
          { id: 'games-plat-windows', label: 'Windows Store', path: '/store?type=game&platform=Other' },
        ],
      },
      { id: 'games-action', label: 'Action', path: '/store?type=game&genre=action' },
      { id: 'games-adventure', label: 'Adventure', path: '/store?type=game&genre=adventure' },
      { id: 'games-rpg', label: 'RPG', path: '/store?type=game&genre=rpg' },
      { id: 'games-strategy', label: 'Strategy', path: '/store?type=game&genre=strategy' },
    ],
  },
  { id: 'steam-accounts', label: 'Steam Accounts', path: '/store?platform=Steam' },
  {
    id: 'gaming-ecards',
    label: 'Gaming eCards',
    children: [
      { id: 'gec-all', label: 'All offers', path: '/store?type=giftcard' },
      { id: 'gec-steam', label: 'Steam Gift Cards', path: '/store?type=giftcard&platform=Steam' },
      { id: 'gec-roblox', label: 'Roblox Gift Cards', path: '/store?type=giftcard&q=Roblox' },
      { id: 'gec-psn', label: 'PlayStation Store Cards', path: '/store?platform=PlayStation' },
      { id: 'gec-xbox', label: 'Xbox Gift Cards', path: '/store?platform=Xbox' },
    ],
  },
  {
    id: 'egift-cards',
    label: 'eGift Cards',
    children: [
      { id: 'egift-all', label: 'All offers', path: '/store?type=egift' },
      {
        id: 'popular-egift-cards',
        label: 'Popular eGift Cards',
        children: [
          { id: 'pop-egift-all', label: 'All offers', path: '/store?type=egift' },
          { id: 'pop-eneba-gc', label: 'Eneba Gift Cards', path: '/wallet' },
          { id: 'pop-razer-gold', label: 'Razer Gold Gift Cards', path: '/store?type=egift&q=Razer' },
          { id: 'pop-itunes', label: 'iTunes Gift Cards', path: '/store?type=egift&q=iTunes' },
          { id: 'pop-discord', label: 'Discord', path: '/store?type=egift&q=Discord' },
          { id: 'pop-spotify', label: 'Spotify Gift Cards', path: '/store?type=egift&q=Spotify' },
          { id: 'pop-amazon', label: 'Amazon Gift Cards', path: '/store?type=egift&q=Amazon' },
          { id: 'pop-gplay', label: 'Google Play Gift Cards', path: '/store?type=egift&q=Google%20Play' },
          { id: 'pop-netflix', label: 'Netflix Gift Cards', path: '/store?type=egift&q=Netflix' },
        ],
      },
      {
        id: 'entertainment',
        label: 'Entertainment',
        children: [
          { id: 'ent-all', label: 'All offers', path: '/store?type=egift' },
          { id: 'ent-netflix', label: 'Netflix', path: '/store?type=egift&q=Netflix' },
          { id: 'ent-spotify', label: 'Spotify', path: '/store?type=egift&q=Spotify' },
          { id: 'ent-youtube', label: 'YouTube Premium', path: '/store?type=egift&q=YouTube' },
        ],
      },
      { id: 'shopping', label: 'Shopping', path: '/store?type=egift' },
      { id: 'vpn', label: 'VPN', path: '/store?type=egift&q=VPN' },
    ],
  },
  {
    id: 'emoney-cards',
    label: 'E-money cards',
    children: [
      { id: 'em-all', label: 'All offers', path: '/store?type=giftcard' },
      { id: 'em-paysafecard', label: 'Paysafecard', path: '/store?type=giftcard&q=Paysafecard' },
      { id: 'em-neosurf', label: 'Neosurf', path: '/store?type=giftcard&q=Neosurf' },
    ],
  },
  {
    id: 'psn',
    label: 'PSN',
    children: [
      { id: 'psn-all', label: 'All offers', path: '/store?platform=PlayStation' },
      { id: 'psn-plus', label: 'PlayStation Plus', path: '/store?platform=PlayStation&q=Plus' },
      { id: 'psn-cards', label: 'PSN Gift Cards', path: '/store?platform=PlayStation&type=giftcard' },
    ],
  },
  {
    id: 'xbox',
    label: 'Xbox',
    children: [
      { id: 'xbox-all', label: 'All offers', path: '/store?platform=Xbox' },
      { id: 'xbox-gp', label: 'Xbox Game Pass', path: '/store?platform=Xbox&q=Game%20Pass' },
      { id: 'xbox-cards', label: 'Xbox Gift Cards', path: '/store?platform=Xbox&type=giftcard' },
    ],
  },
  {
    id: 'nintendo',
    label: 'Nintendo',
    children: [
      { id: 'nin-all', label: 'All offers', path: '/store?platform=Nintendo' },
      { id: 'nin-eshop', label: 'Nintendo eShop Gift Cards', path: '/store?type=giftcard&q=Nintendo' },
    ],
  },
  {
    id: 'software',
    label: 'Software',
    children: [
      { id: 'sw-all', label: 'All offers', path: '/store?q=Software' },
      { id: 'sw-os', label: 'Operating Systems', path: '/store?q=Windows' },
      { id: 'sw-office', label: 'Microsoft Office', path: '/store?q=Office' },
    ],
  },
  { id: 'mobile-recharges', label: 'Mobile recharges', path: '/store?type=giftcard' },
  {
    id: 'esim',
    label: 'eSIM',
    children: [
      { id: 'esim-all', label: 'All offers', path: '/store?q=eSIM' },
    ],
  },
  { id: 'gift-guide', label: 'Enebium Club', path: '/enebium' },
];
