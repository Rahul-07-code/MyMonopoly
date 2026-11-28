import type { GroupDef, Tile } from '../engine/types';

/**
 * IPL Cricket Universe – 40-tile board layout.
 *
 * Board structure mirrors the classic Monopoly layout:
 *   Corner 0  → Season Opener (GO)
 *   Corner 10 → Dugout (Jail / Visit)
 *   Corner 20 → Fan Zone (Free Parking)
 *   Corner 30 → Match Suspension (Go To Jail)
 *
 * Transports (5, 15, 25, 35) = Broadcasting & Tournament Rights
 * Utilities (12, 28) = Stadium Power & Broadcast Infrastructure
 * Tax (4, 38) = Franchise Operating Expenses / Luxury Player Acquisition Tax
 * Cards (2, 7, 17, 22, 33, 36) = IPL Chance / Community decks
 *
 * Property groups (8 color tiers, T1–T8) map to cricket asset categories.
 */

export const IPL_GROUPS: GroupDef[] = [
  // T1 – Local Grounds (cheapest)
  { id: 'T1', name: 'Local Grounds', color: '#92400E', pattern: 'stripes', tier: 'T1', tileIndices: [1, 3] },
  // T2 – Training Facilities
  { id: 'T2', name: 'Training Facilities', color: '#38BDF8', pattern: 'dots', tier: 'T2', tileIndices: [6, 8, 9] },
  // T3 – Domestic Stadiums
  { id: 'T3', name: 'Domestic Stadiums', color: '#EC4899', pattern: 'checks', tier: 'T3', tileIndices: [11, 13, 14] },
  // T4 – Iconic IPL Stadiums
  { id: 'T4', name: 'Iconic IPL Stadiums', color: '#F97316', pattern: 'waves', tier: 'T4', tileIndices: [16, 18, 19] },
  // T5 – Premium Franchises (South & West)
  { id: 'T5', name: 'Premier Franchises – South & West', color: '#EF4444', pattern: 'zigzag', tier: 'T5', tileIndices: [21, 23, 24] },
  // T6 – Premier Franchises (North & East)
  { id: 'T6', name: 'Premier Franchises – North & East', color: '#EAB308', pattern: 'grid', tier: 'T6', tileIndices: [26, 27, 29] },
  // T7 – Elite Cricket Business
  { id: 'T7', name: 'Elite Cricket Business', color: '#22C55E', pattern: 'diamonds', tier: 'T7', tileIndices: [31, 32, 34] },
  // T8 – Championship Crown (most expensive)
  { id: 'T8', name: 'Championship Crown', color: '#2563EB', pattern: 'solid', tier: 'T8', tileIndices: [37, 39] },
];

const UNSORTED_IPL_TILES: Tile[] = [
  // ── Corners ──────────────────────────────────────────────────────────────────
  { index: 0,  kind: 'start',      name: 'Season Opener' },
  { index: 10, kind: 'jail',       name: 'Dugout' },
  { index: 20, kind: 'freeParking',name: 'Fan Zone' },
  { index: 30, kind: 'goToJail',   name: 'Match Suspension' },

  // ── Tax spaces ───────────────────────────────────────────────────────────────
  { index: 4,  kind: 'tax',   name: 'Franchise Operating Expenses', amount: 200 },
  { index: 38, kind: 'tax',   name: 'Luxury Player Acquisition Tax', amount: 100 },

  // ── Broadcasting & Tournament Rights (Transports) ────────────────────────────
  { index: 5,  kind: 'transport', name: 'Star Sports Rights', price: 200 },
  { index: 15, kind: 'transport', name: 'Sony LIV Rights',    price: 200 },
  { index: 25, kind: 'transport', name: 'JioCinema Rights',   price: 200 },
  { index: 35, kind: 'transport', name: 'ICC Tournament Deal',price: 200 },

  // ── Stadium Infrastructure (Utilities) ───────────────────────────────────────
  { index: 12, kind: 'utility', name: 'Stadium Power Grid', price: 150 },
  { index: 28, kind: 'utility', name: 'Broadcast Tower',    price: 150 },

  // ── Card spaces ──────────────────────────────────────────────────────────────
  { index: 2,  kind: 'card', name: 'IPL Chance',     deck: 'chance' },
  { index: 7,  kind: 'card', name: 'IPL Chance',     deck: 'chance' },
  { index: 17, kind: 'card', name: 'Team Community', deck: 'chest'  },
  { index: 22, kind: 'card', name: 'IPL Chance',     deck: 'chance' },
  { index: 33, kind: 'card', name: 'Team Community', deck: 'chest'  },
  { index: 36, kind: 'card', name: 'IPL Chance',     deck: 'chance' },

  // ── T1 – Local Grounds (₹60) ─────────────────────────────────────────────────
  { index: 1, kind: 'property', name: 'Local Cricket Ground', tier: 'T1', group: 'T1', price: 60 },
  { index: 3, kind: 'property', name: 'Practice Nets Arena',  tier: 'T1', group: 'T1', price: 60, isLastInTier: true },

  // ── T2 – Training Facilities (₹100–120) ─────────────────────────────────────
  { index: 6, kind: 'property', name: 'Training Academy',    tier: 'T2', group: 'T2', price: 100 },
  { index: 8, kind: 'property', name: 'Cricket Skills Lab',  tier: 'T2', group: 'T2', price: 100 },
  { index: 9, kind: 'property', name: 'Youth Development Centre', tier: 'T2', group: 'T2', price: 120, isLastInTier: true },

  // ── T3 – Domestic Stadiums (₹140–160) ────────────────────────────────────────
  { index: 11, kind: 'property', name: 'Sawai Mansingh Stadium', tier: 'T3', group: 'T3', price: 140 },
  { index: 13, kind: 'property', name: 'Arun Jaitley Stadium',   tier: 'T3', group: 'T3', price: 140 },
  { index: 14, kind: 'property', name: 'M. Chinnaswamy Stadium', tier: 'T3', group: 'T3', price: 160, isLastInTier: true },

  // ── T4 – Iconic IPL Stadiums (₹180–200) ──────────────────────────────────────
  { index: 16, kind: 'property', name: 'Rajiv Gandhi Intl. Stadium', tier: 'T4', group: 'T4', price: 180, flags: ['powerplay'] },
  { index: 18, kind: 'property', name: 'Eden Gardens',               tier: 'T4', group: 'T4', price: 180, flags: ['powerplay'] },
  { index: 19, kind: 'property', name: 'MA Chidambaram Stadium',     tier: 'T4', group: 'T4', price: 200, isLastInTier: true },

  // ── T5 – Premier Franchises South & West (₹220–240) ──────────────────────────
  { index: 21, kind: 'property', name: 'Chennai Super Kings',     tier: 'T5', group: 'T5', price: 220 },
  { index: 23, kind: 'property', name: 'Mumbai Indians',          tier: 'T5', group: 'T5', price: 220 },
  { index: 24, kind: 'property', name: 'Royal Challengers Bengaluru', tier: 'T5', group: 'T5', price: 240, isLastInTier: true },

  // ── T6 – Premier Franchises North & East (₹260–280) ──────────────────────────
  { index: 26, kind: 'property', name: 'Kolkata Knight Riders',  tier: 'T6', group: 'T6', price: 260 },
  { index: 27, kind: 'property', name: 'Sunrisers Hyderabad',    tier: 'T6', group: 'T6', price: 260 },
  { index: 29, kind: 'property', name: 'Rajasthan Royals',       tier: 'T6', group: 'T6', price: 280, isLastInTier: true },

  // ── T7 – Elite Cricket Business (₹300–320) ───────────────────────────────────
  { index: 31, kind: 'property', name: 'Narendra Modi Stadium',  tier: 'T7', group: 'T7', price: 300 },
  { index: 32, kind: 'property', name: 'Wankhede Stadium',       tier: 'T7', group: 'T7', price: 300 },
  { index: 34, kind: 'property', name: 'Delhi Capitals Franchise',tier: 'T7', group: 'T7', price: 320, isLastInTier: true },

  // ── T8 – Championship Crown (₹350–400) ───────────────────────────────────────
  { index: 37, kind: 'property', name: 'Gujarat Titans HQ',         tier: 'T8', group: 'T8', price: 350 },
  { index: 39, kind: 'property', name: 'Lucknow Super Giants Arena', tier: 'T8', group: 'T8', price: 400, isLastInTier: true },
];

export const IPL_TILES: Tile[] = [...UNSORTED_IPL_TILES].sort((a, b) => a.index - b.index);
