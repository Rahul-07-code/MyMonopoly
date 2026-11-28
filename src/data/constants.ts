import type { HouseRules, PlayerSlotConfig, TokenId } from '../engine/types';

// 8 Colorblind-safe Okabe-Ito inspired player colors (FR-ACC-02, FR-LOB-02)
export const PLAYER_COLORS: { id: string; name: string; hex: string }[] = [
  { id: 'vermilion', name: 'Vermilion', hex: '#D55E00' },
  { id: 'sky', name: 'Sky Blue', hex: '#56B4E9' },
  { id: 'teal', name: 'Bluish Green', hex: '#009E73' },
  { id: 'amber', name: 'Amber Gold', hex: '#E69F00' },
  { id: 'cobalt', name: 'Cobalt', hex: '#0072B2' },
  { id: 'magenta', name: 'Reddish Purple', hex: '#CC79A7' },
  { id: 'yellow', name: 'Bright Lemon', hex: '#F0E442' },
  { id: 'slate', name: 'Ivory Steel', hex: '#CBD5E1' },
];

export const TOKENS: { id: TokenId; label: string }[] = [
  { id: 'car', label: 'Car' },
  { id: 'hat', label: 'Top Hat' },
  { id: 'ship', label: 'Ship' },
  { id: 'rocket', label: 'Rocket' },
  { id: 'crown', label: 'Crown' },
  { id: 'boot', label: 'Boot' },
  { id: 'thimble', label: 'Thimble' },
  { id: 'robot', label: 'Robot' },
];

export const DEFAULT_HOUSE_RULES: HouseRules = {
  freeParkingJackpot: false,
  doubleRentFullSet: true,
  auctions: true,
  startingCash: 1500,
  turnTimerSeconds: 60,
  limitedSupply: true,
  roundLimit: null,
  salary: 200,
};

export const BOT_NAMES = [
  'Astra',
  'Vikram',
  'Kira',
  'Marco',
  'Nadia',
  'Taro',
  'Elena',
  'Devon',
];

export function createDefaultSlots(): PlayerSlotConfig[] {
  return [
    {
      id: 'p1',
      name: 'Player 1',
      kind: 'human',
      difficulty: 'medium',
      token: 'car',
      color: PLAYER_COLORS[0].hex,
    },
    {
      id: 'p2',
      name: 'Astra',
      kind: 'bot',
      difficulty: 'medium',
      token: 'rocket',
      color: PLAYER_COLORS[1].hex,
    },
    {
      id: 'p3',
      name: 'Vikram',
      kind: 'bot',
      difficulty: 'hard',
      token: 'crown',
      color: PLAYER_COLORS[2].hex,
    },
    {
      id: 'p4',
      name: 'Kira',
      kind: 'bot',
      difficulty: 'easy',
      token: 'ship',
      color: PLAYER_COLORS[3].hex,
    },
    {
      id: 'p5',
      name: 'Marco',
      kind: 'empty',
      difficulty: 'medium',
      token: 'hat',
      color: PLAYER_COLORS[4].hex,
    },
    {
      id: 'p6',
      name: 'Nadia',
      kind: 'empty',
      difficulty: 'medium',
      token: 'robot',
      color: PLAYER_COLORS[5].hex,
    },
    {
      id: 'p7',
      name: 'Taro',
      kind: 'empty',
      difficulty: 'medium',
      token: 'boot',
      color: PLAYER_COLORS[6].hex,
    },
    {
      id: 'p8',
      name: 'Elena',
      kind: 'empty',
      difficulty: 'medium',
      token: 'thimble',
      color: PLAYER_COLORS[7].hex,
    },
  ];
}

export const JAIL_FINE = 50;
export const TRANSPORT_PRICE = 200;
export const UTILITY_PRICE = 150;
export const TRANSPORT_RENTS = [0, 25, 50, 100, 200];
export const SUPPLY_LIMITED = { houses: 32, hotels: 12 };
export const SUPPLY_UNLIMITED = { houses: 200, hotels: 80 };
export const STALEMATE_ROUND_LIMIT = 100;
