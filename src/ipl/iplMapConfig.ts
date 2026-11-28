import type { MapDefinition } from '../engine/types';
import { IPL_GROUPS, IPL_TILES } from './iplPropertyConfig';
import { IPL_MAP_ID } from './iplTheme';

export const MAP_IPL_CRICKET: MapDefinition = {
  id: IPL_MAP_ID,
  name: 'IPL Cricket Universe',
  shortName: 'IPL Cricket',
  subtitle: '40-Tile Cricket Franchise League (₹)',
  mechanicSummary:
    'Match Day bonuses, IPL Auction surprises, Powerplay rent boosts (×2), Fan Zone rallies, and iconic stadium & franchise ownership.',
  tileCount: 40,
  sideInteriorCount: 9,
  currency: '₹',
  defaultStartingCash: 1500,
  defaultSalary: 200,
  defaultRoundLimit: null,
  structureNames: { small: 'Box Suite', smallPlural: 'Box Suites', large: 'Championship Pavilion' },
  jailName: 'Dugout',
  chanceDeckName: 'IPL Chance',
  chestDeckName: 'Team Community',
  tiles: IPL_TILES,
  groups: IPL_GROUPS,
  decks: ['chance', 'chest'],
  mechanics: IPL_MAP_ID,
  layoutConfig: {
    gridSize: 11,
    cornerRatio: 1.55,
    edgeTileRatio: 1.0,
    tileFontScale: 0.9,
    maxLabelLines: 2,
    boardPaddingPx: 6,
    colorBandPct: 20,
    boardTheme: {
      frameBg: '#E6EFEA',
      boardBg: '#F2F7F4',
      tileBg: '#FAFDFB',
      centerBg: 'linear-gradient(135deg, #F0F9F4 0%, #E6F4EC 50%, #DCF0E4 100%)',
      borderColor: '#C4DDD0',
      accentColor: '#D97706',
    },
  },
};
