import type { MapDefinition } from '../engine/types';
import { KMIT_GROUPS, KMIT_TILES } from './kmitPropertyConfig';
import { KMIT_MAP_ID } from './kmitTheme';

export const MAP_KMITIANS_ONLY: MapDefinition = {
  id: KMIT_MAP_ID,
  name: 'KMITIANS-ONLY',
  shortName: 'KMITians-Only',
  subtitle: 'Welcome to the chaos.',
  mechanicSummary:
    'Open campus edition: Surprise Internals, Lab Trouble, Attendance Penalties, Timetable Reshuffles, and 32 unpredictable Chaos Events.',
  tileCount: 40,
  sideInteriorCount: 9,
  currency: '₹',
  defaultStartingCash: 1500,
  defaultSalary: 200,
  defaultRoundLimit: null,
  structureNames: { small: 'Project Desk', smallPlural: 'Project Desks', large: 'Center of Excellence' },
  jailName: 'Detention Hall',
  chanceDeckName: 'Campus Chaos',
  chestDeckName: 'Admin Circular',
  tiles: KMIT_TILES,
  groups: KMIT_GROUPS,
  decks: ['chance', 'chest'],
  mechanics: KMIT_MAP_ID,
  layoutConfig: {
    gridSize: 11,
    cornerRatio: 1.55,
    edgeTileRatio: 1.0,
    tileFontScale: 0.92,
    maxLabelLines: 2,
    boardPaddingPx: 6,
    colorBandPct: 21,
    boardTheme: {
      frameBg: '#EBE5F4',
      boardBg: '#F6F3FA',
      tileBg: '#FCFAFF',
      centerBg: 'linear-gradient(135deg, #F5F0FC 0%, #EDE5FA 50%, #E5DCF7 100%)',
      borderColor: '#D4C8E8',
      accentColor: '#7C3AED',
    },
  },
};
