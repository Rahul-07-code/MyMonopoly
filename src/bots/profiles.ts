import type { Difficulty } from '../engine/types';

export interface BotProfile {
  difficulty: Difficulty;
  buyMinCashAfter: number | 'dynamic';
  setCompletionWeight: number;
  blockRivalChance: number; // 0, 0.5, 1.0
  auctionShare: number;
  auctionSetCompletionShare: number;
  buildMinCashAfter: number | 'dynamic';
  baseReserve: number;
  dangerFactor: number;
  mortgageForSet: boolean;
  mortgageForBuild: boolean;
  proposesTrades: boolean;
  tradeThresholdPct: number;
  mistakeChance: number;
}

// Section 6.1 Difficulty Profiles
export const BOT_PROFILES: Record<Difficulty, BotProfile> = {
  easy: {
    difficulty: 'easy',
    buyMinCashAfter: 100,
    setCompletionWeight: 1.0,
    blockRivalChance: 0,
    auctionShare: 0.7,
    auctionSetCompletionShare: 0.7,
    buildMinCashAfter: 200,
    baseReserve: 100,
    dangerFactor: 0,
    mortgageForSet: false,
    mortgageForBuild: false,
    proposesTrades: false,
    tradeThresholdPct: 0,
    mistakeChance: 0.15,
  },
  medium: {
    difficulty: 'medium',
    buyMinCashAfter: 250,
    setCompletionWeight: 1.5,
    blockRivalChance: 0.5,
    auctionShare: 1.0,
    auctionSetCompletionShare: 1.0,
    buildMinCashAfter: 300,
    baseReserve: 200,
    dangerFactor: 0.5,
    mortgageForSet: true,
    mortgageForBuild: false,
    proposesTrades: false,
    tradeThresholdPct: 0.05,
    mistakeChance: 0.05,
  },
  hard: {
    difficulty: 'hard',
    buyMinCashAfter: 'dynamic',
    setCompletionWeight: 2.0,
    blockRivalChance: 1.0,
    auctionShare: 1.0,
    auctionSetCompletionShare: 1.15,
    buildMinCashAfter: 'dynamic',
    baseReserve: 150,
    dangerFactor: 1.0,
    mortgageForSet: true,
    mortgageForBuild: true,
    proposesTrades: true,
    tradeThresholdPct: 0.1,
    mistakeChance: 0,
  },
};

export function getBotProfile(difficulty?: Difficulty): BotProfile {
  return BOT_PROFILES[difficulty ?? 'medium'];
}
