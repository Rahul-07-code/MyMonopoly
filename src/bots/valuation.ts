import { getTierBuildCost, getTierRents } from '../data/tiers';
import { calculateRent } from '../engine/rent';
import { nextFloat } from '../engine/rng';
import {
  canBuild,
  getActivePlayers,
  getGroupById,
  getMap,
  getOwnedCountByKind,
  getPlayer,
  getPlayerOwnedTiles,
} from '../engine/selectors';
import type { Difficulty, GameState } from '../engine/types';
import { getBotProfile } from './profiles';

export function wouldCompleteOwnSet(state: GameState, playerId: string, tileIndex: number): boolean {
  const map = getMap(state);
  const tile = map.tiles[tileIndex];
  if (!tile || tile.kind !== 'property' || !tile.group) return false;
  const grp = getGroupById(map, tile.group);
  if (!grp) return false;
  return grp.tileIndices.every((idx) => idx === tileIndex || state.tiles[idx]?.owner === playerId);
}

export function wouldBlockRivalSet(state: GameState, playerId: string, tileIndex: number): boolean {
  const map = getMap(state);
  const tile = map.tiles[tileIndex];
  if (!tile || tile.kind !== 'property' || !tile.group) return false;
  const grp = getGroupById(map, tile.group);
  if (!grp) return false;

  for (const rival of getActivePlayers(state)) {
    if (rival.id === playerId) continue;
    const missing = grp.tileIndices.filter((idx) => state.tiles[idx]?.owner !== rival.id);
    if (missing.length === 1 && missing[0] === tileIndex) {
      return true;
    }
  }
  return false;
}

/**
 * FR-BOT-01 & FR-MAP-18: Property valuation with set-completion, rival-blocking,
 * transport/utility factors, and Island Resort zone crowd multiplier history.
 */
export function evaluatePropertyValue(
  state: GameState,
  playerId: string,
  tileIndex: number,
  difficulty: Difficulty
): { value: number; weight: number; completesSet: boolean } {
  const map = getMap(state);
  const tile = map.tiles[tileIndex];
  const price = tile?.price ?? 0;
  if (!tile || price <= 0) return { value: 0, weight: 0, completesSet: false };

  const profile = getBotProfile(difficulty);
  let weight = 1.0;
  let completesSet = false;

  if (tile.kind === 'property' && tile.group) {
    const grp = getGroupById(map, tile.group);
    const ownedInGroup = grp
      ? grp.tileIndices.filter((idx) => idx !== tileIndex && state.tiles[idx]?.owner === playerId).length
      : 0;

    if (wouldCompleteOwnSet(state, playerId, tileIndex)) {
      weight *= profile.setCompletionWeight;
      completesSet = true;
    } else if (ownedInGroup > 0) {
      weight *= 1.2;
    }

    if (wouldBlockRivalSet(state, playerId, tileIndex) && profile.blockRivalChance > 0) {
      const roll = nextFloat(state.rng ^ (tileIndex * 997)).value;
      if (roll <= profile.blockRivalChance) {
        weight *= 1.5;
      }
    }

    // FR-MAP-18: Island Resort average crowd multiplier of last 10 landings in zone
    if (state.map === 'island') {
      const history = state.zoneLandings[tile.group] ?? [];
      if (history.length > 0) {
        const recent = history.slice(-10);
        const avgMult = recent.reduce((sum, r) => sum + r.crowdMultiplier, 0) / recent.length;
        weight *= avgMult;
      }
    }
  } else if (tile.kind === 'transport') {
    const ownedT = getOwnedCountByKind(state, playerId, 'transport');
    weight *= Math.pow(1.1, ownedT);
  } else if (tile.kind === 'utility') {
    weight *= 0.9;
  }

  return { value: Math.round(price * weight), weight, completesSet };
}

/**
 * FR-BOT-02: Dynamic cash reserve = baseReserve + dangerFactor * maxRentAhead (next 12 tiles).
 */
export function computeCashReserve(
  state: GameState,
  playerId: string,
  difficulty: Difficulty
): number {
  const player = getPlayer(state, playerId);
  if (!player) return 150;
  const profile = getBotProfile(difficulty);
  const map = getMap(state);

  let maxRentAhead = 0;
  for (let step = 1; step <= 12; step++) {
    const idx = (player.position + step) % map.tileCount;
    const calc = calculateRent(state, idx, playerId, { diceTotal: 7 });
    if (calc.total > maxRentAhead) maxRentAhead = calc.total;
  }

  return Math.round(profile.baseReserve + profile.dangerFactor * maxRentAhead);
}

/**
 * FR-BOT-03: Choose the best legal tile to build on (rent gain / build cost) while respecting reserve.
 */
export function chooseBestBuildTile(
  state: GameState,
  playerId: string,
  difficulty: Difficulty
): { tileIndex: number; reason: string } | null {
  const player = getPlayer(state, playerId);
  if (!player) return null;
  const profile = getBotProfile(difficulty);
  const map = getMap(state);
  const reserve =
    profile.buildMinCashAfter === 'dynamic'
      ? computeCashReserve(state, playerId, difficulty)
      : profile.buildMinCashAfter;

  const candidates: Array<{ tileIndex: number; score: number; tileName: string }> = [];
  const rivals = getActivePlayers(state).filter((p) => p.id !== playerId);

  for (const idx of getPlayerOwnedTiles(state, playerId)) {
    const check = canBuild(state, playerId, idx);
    if (!check.ok || !check.cost) continue;
    if (player.cash - check.cost < reserve) continue;

    const tile = map.tiles[idx];
    const owned = state.tiles[idx]!;
    if (!tile.tier) continue;

    // Hard stops at level 3 if any rival can hit it next turn and cash is thin
    if (difficulty === 'hard' && owned.level >= 3) {
      const rivalNear = rivals.some((r) => {
        const dist = (idx - r.position + map.tileCount) % map.tileCount;
        return dist >= 1 && dist <= 12;
      });
      if (rivalNear && player.cash - check.cost < reserve * 1.35) continue;
    }

    const rents = getTierRents(tile.tier, tile.isLastInTier);
    const gain = rents[owned.level + 1] - rents[owned.level];
    const score = gain / getTierBuildCost(tile.tier);
    candidates.push({ tileIndex: idx, score, tileName: tile.name });
  }

  if (candidates.length === 0) return null;

  if (difficulty === 'easy') {
    const pickIdx = Math.floor(nextFloat(state.rng ^ 313).value * candidates.length);
    const chosen = candidates[pickIdx];
    return { tileIndex: chosen.tileIndex, reason: `Building on ${chosen.tileName}` };
  }

  candidates.sort((a, b) => b.score - a.score);
  return {
    tileIndex: candidates[0].tileIndex,
    reason: `Best rent-per-cost upgrade: ${candidates[0].tileName}`,
  };
}
