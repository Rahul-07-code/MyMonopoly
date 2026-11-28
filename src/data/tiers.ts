import type { TierId } from '../engine/types';

export interface TierSpec {
  id: TierId;
  buildCost: number;
  baseRents: [number, number, number, number, number, number];
  lastRents: [number, number, number, number, number, number];
}

// Section 7.1 Shared Economy Tiers
export const ECONOMY_TIERS: Record<TierId, TierSpec> = {
  T1: {
    id: 'T1',
    buildCost: 50,
    baseRents: [2, 10, 30, 90, 160, 250],
    lastRents: [4, 20, 60, 180, 320, 450],
  },
  T2: {
    id: 'T2',
    buildCost: 50,
    baseRents: [6, 30, 90, 270, 400, 550],
    lastRents: [8, 40, 100, 300, 450, 600],
  },
  T3: {
    id: 'T3',
    buildCost: 100,
    baseRents: [10, 50, 150, 450, 625, 750],
    lastRents: [12, 60, 180, 500, 700, 900],
  },
  T4: {
    id: 'T4',
    buildCost: 100,
    baseRents: [14, 70, 200, 550, 750, 950],
    lastRents: [16, 80, 220, 600, 800, 1000],
  },
  T5: {
    id: 'T5',
    buildCost: 150,
    baseRents: [18, 90, 250, 700, 875, 1050],
    lastRents: [20, 100, 300, 750, 925, 1100],
  },
  T6: {
    id: 'T6',
    buildCost: 150,
    baseRents: [22, 110, 330, 800, 975, 1150],
    lastRents: [24, 120, 360, 850, 1025, 1200],
  },
  T7: {
    id: 'T7',
    buildCost: 200,
    baseRents: [26, 130, 390, 900, 1100, 1275],
    lastRents: [28, 150, 450, 1000, 1200, 1400],
  },
  T8: {
    id: 'T8',
    buildCost: 200,
    baseRents: [35, 175, 500, 1100, 1300, 1500],
    lastRents: [50, 200, 600, 1400, 1700, 2000],
  },
};

export function getTierRents(tier: TierId, isLastInTier?: boolean): [number, number, number, number, number, number] {
  const spec = ECONOMY_TIERS[tier];
  return isLastInTier ? spec.lastRents : spec.baseRents;
}

export function getTierBuildCost(tier: TierId): number {
  return ECONOMY_TIERS[tier].buildCost;
}
