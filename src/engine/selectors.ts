import { getMapById } from '../data/maps';
import { getTierBuildCost, getTierRents } from '../data/tiers';
import { JAIL_FINE } from '../data/constants';
import type {
  ActiveModifier,
  GameState,
  GroupDef,
  MapDefinition,
  PlayerState,
  Tile,
} from './types';

export function getMap(state: GameState): MapDefinition {
  return getMapById(state.map);
}

export function getPlayer(state: GameState, playerId: string): PlayerState | undefined {
  return state.players.find((p) => p.id === playerId);
}

export function getActivePlayers(state: GameState): PlayerState[] {
  return state.players.filter((p) => !p.bankrupt);
}

export function getGroupById(map: MapDefinition, groupId: string): GroupDef | undefined {
  return map.groups.find((g) => g.id === groupId);
}

export function getTile(state: GameState, tileIndex: number): Tile {
  const map = getMap(state);
  return map.tiles[tileIndex];
}

export function getPlayerOwnedTiles(state: GameState, playerId: string): number[] {
  const indices: number[] = [];
  for (const [k, v] of Object.entries(state.tiles)) {
    if (v.owner === playerId) indices.push(Number(k));
  }
  return indices.sort((a, b) => a - b);
}

export function ownsFullGroup(state: GameState, playerId: string, groupId: string): boolean {
  const map = getMap(state);
  const group = getGroupById(map, groupId);
  if (!group) return false;
  return group.tileIndices.every((idx) => state.tiles[idx]?.owner === playerId);
}

export function groupHasAnyStructures(state: GameState, groupId: string): boolean {
  const map = getMap(state);
  const group = getGroupById(map, groupId);
  if (!group) return false;
  return group.tileIndices.some((idx) => (state.tiles[idx]?.level ?? 0) > 0);
}

export function groupHasAnyMortgaged(state: GameState, groupId: string): boolean {
  const map = getMap(state);
  const group = getGroupById(map, groupId);
  if (!group) return false;
  return group.tileIndices.some((idx) => state.tiles[idx]?.mortgaged);
}

export function getOwnedCountByKind(
  state: GameState,
  playerId: string,
  kind: 'transport' | 'utility'
): number {
  const map = getMap(state);
  let count = 0;
  for (const tile of map.tiles) {
    if (tile.kind === kind && state.tiles[tile.index]?.owner === playerId) {
      count++;
    }
  }
  return count;
}

export function getNetWorth(state: GameState, playerId: string): number {
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return 0;
  const map = getMap(state);
  let worth = player.cash;
  for (const tile of map.tiles) {
    const owned = state.tiles[tile.index];
    if (!owned || owned.owner !== playerId) continue;
    const price = tile.price ?? 0;
    worth += owned.mortgaged ? Math.floor(price * 0.5) : price;
    if (owned.level > 0 && tile.tier) {
      worth += owned.level * getTierBuildCost(tile.tier);
    }
  }
  return worth;
}

export function getMortgageValue(tile: Tile): number {
  return Math.floor((tile.price ?? 0) * 0.5);
}

export function getUnmortgageCost(tile: Tile): number {
  const m = getMortgageValue(tile);
  return m + Math.ceil(m / 10);
}

export function getMortgageTransferFee(tile: Tile): number {
  return Math.ceil(getMortgageValue(tile) / 10);
}

export function canBuild(
  state: GameState,
  playerId: string,
  tileIndex: number
): { ok: boolean; reason?: string; cost?: number } {
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return { ok: false, reason: 'Player is not active.' };
  const map = getMap(state);
  const tile = map.tiles[tileIndex];
  if (!tile || tile.kind !== 'property' || !tile.group || !tile.tier) {
    return { ok: false, reason: 'Only color-group properties can be improved.' };
  }
  const owned = state.tiles[tileIndex];
  if (!owned || owned.owner !== playerId) return { ok: false, reason: 'You do not own this tile.' };
  if (owned.level >= 5) return { ok: false, reason: `Already at maximum level (${map.structureNames.large}).` };
  if (!ownsFullGroup(state, playerId, tile.group)) {
    return { ok: false, reason: 'Own every property in this color set before building.' };
  }
  if (groupHasAnyMortgaged(state, tile.group)) {
    return { ok: false, reason: 'Cannot build while any tile in this color set is mortgaged.' };
  }

  // Even building rule: target level cannot exceed min(levels in group)
  const group = getGroupById(map, tile.group)!;
  const levels = group.tileIndices.map((idx) => state.tiles[idx]?.level ?? 0);
  const minLevel = Math.min(...levels);
  if (owned.level > minLevel) {
    return { ok: false, reason: 'Even building rule: build on lower-level tiles in this set first.' };
  }

  // Supply check
  if (state.config.houseRules.limitedSupply) {
    if (owned.level === 4) {
      if (state.supply.hotels <= 0) {
        return { ok: false, reason: `No ${map.structureNames.large}s remaining in supply.` };
      }
    } else if (state.supply.houses <= 0) {
      return { ok: false, reason: `No ${map.structureNames.smallPlural} remaining in supply.` };
    }
  }

  const cost = getTierBuildCost(tile.tier);
  if (player.cash < cost) {
    return { ok: false, reason: `Need ${map.currency}${cost} to build.` };
  }
  return { ok: true, cost };
}

export function canSell(
  state: GameState,
  playerId: string,
  tileIndex: number
): { ok: boolean; reason?: string; refund?: number; targetLevel?: 0 | 1 | 2 | 3 | 4 } {
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return { ok: false, reason: 'Player is not active.' };
  const map = getMap(state);
  const tile = map.tiles[tileIndex];
  if (!tile || tile.kind !== 'property' || !tile.group || !tile.tier) {
    return { ok: false, reason: 'Tile has no structures.' };
  }
  const owned = state.tiles[tileIndex];
  if (!owned || owned.owner !== playerId) return { ok: false, reason: 'You do not own this tile.' };
  if (owned.level <= 0) return { ok: false, reason: 'No structures to sell on this tile.' };

  // Even selling rule: must sell from highest-level tiles in the set first
  const group = getGroupById(map, tile.group)!;
  const levels = group.tileIndices.map((idx) => state.tiles[idx]?.level ?? 0);
  const maxLevel = Math.max(...levels);
  if (owned.level < maxLevel) {
    return { ok: false, reason: 'Even selling rule: sell structures from higher-level tiles in this set first.' };
  }

  const halfBuild = Math.floor(getTierBuildCost(tile.tier) / 2);

  // Limited Supply Hotel Downgrade (Section 2.3):
  // If >= 4 houses exist in bank pool, convert Hotel -> 4 Houses (refund 1 level).
  // Otherwise sell straight down to available bank house count (0..3) and refund all dropped levels.
  if (owned.level === 5 && state.config.houseRules.limitedSupply && state.supply.houses < 4) {
    const targetLevel = Math.max(0, Math.min(3, state.supply.houses)) as 0 | 1 | 2 | 3;
    const droppedLevels = 5 - targetLevel;
    return {
      ok: true,
      refund: droppedLevels * halfBuild,
      targetLevel,
      reason: `Limited supply (${state.supply.houses} ${map.structureNames.smallPlural} left): downgrades straight to level ${targetLevel}.`,
    };
  }

  const targetLevel = (owned.level - 1) as 0 | 1 | 2 | 3 | 4;
  return { ok: true, refund: halfBuild, targetLevel };
}

export function canMortgage(
  state: GameState,
  playerId: string,
  tileIndex: number
): { ok: boolean; reason?: string; payout?: number } {
  const map = getMap(state);
  const tile = map.tiles[tileIndex];
  const owned = state.tiles[tileIndex];
  if (!tile || !owned || owned.owner !== playerId) return { ok: false, reason: 'You do not own this tile.' };
  if (owned.mortgaged) return { ok: false, reason: 'Tile is already mortgaged.' };
  if (owned.level > 0) return { ok: false, reason: 'Sell all structures on this tile before mortgaging.' };
  if (tile.group && groupHasAnyStructures(state, tile.group)) {
    return { ok: false, reason: 'Sell all structures in this color set before mortgaging.' };
  }
  return { ok: true, payout: getMortgageValue(tile) };
}

export function canUnmortgage(
  state: GameState,
  playerId: string,
  tileIndex: number
): { ok: boolean; reason?: string; cost?: number } {
  const player = getPlayer(state, playerId);
  const map = getMap(state);
  const tile = map.tiles[tileIndex];
  const owned = state.tiles[tileIndex];
  if (!player || !tile || !owned || owned.owner !== playerId) return { ok: false, reason: 'You do not own this tile.' };
  if (state.turn.phase === 'DEBT' && state.pending.debt?.debtor === playerId) {
    return { ok: false, reason: 'Cannot unmortgage properties while resolving an active debt.' };
  }
  if (!owned.mortgaged) return { ok: false, reason: 'Tile is not mortgaged.' };
  const cost = getUnmortgageCost(tile);
  if (player.cash < cost) return { ok: false, reason: `Need ${map.currency}${cost} to unmortgage.` };
  return { ok: true, cost };
}

export function getTileRentLadder(map: MapDefinition, tile: Tile): number[] {
  if (tile.kind !== 'property' || !tile.tier) return [];
  const raw = getTierRents(tile.tier, tile.isLastInTier);
  if (map.id === 'neotokyo') {
    return raw.map((r) => Math.ceil((r * 1.5) / 5) * 5);
  }
  return [...raw];
}

export function getCrowdCountForGroup(
  state: GameState,
  groupId: string,
  excludePlayerId?: string
): number {
  const map = getMap(state);
  const group = getGroupById(map, groupId);
  if (!group) return 0;
  const set = new Set(group.tileIndices);
  let count = 0;
  for (const p of state.players) {
    if (p.bankrupt) continue;
    if (excludePlayerId && p.id === excludePlayerId) continue;
    if (set.has(p.position)) count++;
  }
  return count;
}

export function isPeakSeason(state: GameState, groupId: string): boolean {
  return state.modifiers.some((m) => m.kind === 'peak_season' && m.groupId === groupId);
}

export function getIslandZoneMultiplier(
  state: GameState,
  groupId: string,
  excludePlayerId?: string
): number {
  const crowd = getCrowdCountForGroup(state, groupId, excludePlayerId);
  const peakBonus = isPeakSeason(state, groupId) ? 0.25 : 0;
  return Math.min(2.0, 1 + 0.25 * crowd + peakBonus);
}

export function isTileFrozen(state: GameState, tileIndex: number): ActiveModifier | undefined {
  const map = getMap(state);
  const tile = map.tiles[tileIndex];
  const owned = state.tiles[tileIndex];
  if (!tile || !owned) return undefined;
  // Level 5 Neon Skyscraper is immune to Freeze (FR-MAP-09)
  if (owned.level === 5) return undefined;
  return state.modifiers.find(
    (m) =>
      m.kind === 'hack_freeze' &&
      m.targetId === owned.owner &&
      (m.scope === tileIndex || (tile.group && m.scope === tile.group))
  );
}

export function getSuggestedLiquidation(
  state: GameState,
  playerId: string
): Array<{ kind: 'sell' | 'mortgage'; tileIndex: number; value: number; label: string }> {
  const map = getMap(state);
  const suggestions: Array<{ kind: 'sell' | 'mortgage'; tileIndex: number; value: number; label: string; priority: number }> = [];

  for (const idx of getPlayerOwnedTiles(state, playerId)) {
    const tile = map.tiles[idx];
    const sellCheck = canSell(state, playerId, idx);
    if (sellCheck.ok && sellCheck.refund) {
      const groupCount = tile.group
        ? (getGroupById(map, tile.group)?.tileIndices.reduce((acc, i) => acc + (state.tiles[i]?.level ?? 0), 0) ?? 0)
        : 0;
      // Prefer selling from highest-count sets that stay cheapest to lose (FR-DBT-04)
      suggestions.push({
        kind: 'sell',
        tileIndex: idx,
        value: sellCheck.refund,
        label: `Sell ${map.structureNames.small} on ${tile.name} (+${map.currency}${sellCheck.refund})`,
        priority: 100 - groupCount * 5 + (tile.price ?? 0) * 0.05,
      });
    }
    const mortCheck = canMortgage(state, playerId, idx);
    if (mortCheck.ok && mortCheck.payout) {
      const baseRent = tile.tier ? getTierRents(tile.tier, tile.isLastInTier)[0] : 25;
      suggestions.push({
        kind: 'mortgage',
        tileIndex: idx,
        value: mortCheck.payout,
        label: `Mortgage ${tile.name} (+${map.currency}${mortCheck.payout})`,
        priority: 200 + baseRent,
      });
    }
  }

  suggestions.sort((a, b) => a.priority - b.priority);
  return suggestions.map(({ priority: _p, ...rest }) => rest);
}

export function getMaxLiquidatableValue(state: GameState, playerId: string): number {
  const map = getMap(state);
  let total = 0;
  for (const idx of getPlayerOwnedTiles(state, playerId)) {
    const owned = state.tiles[idx];
    const tile = map.tiles[idx];
    if (!owned || !tile) continue;
    if (owned.level > 0 && tile.tier) {
      total += owned.level * Math.floor(getTierBuildCost(tile.tier) / 2);
    }
    if (!owned.mortgaged) {
      total += getMortgageValue(tile);
    }
  }
  return total;
}

export function getJailTileIndex(map: MapDefinition): number {
  const found = map.tiles.find((t) => t.kind === 'jail');
  return found ? found.index : 10;
}

export function canFastTravel(state: GameState, playerId: string): { ok: boolean; destinations: number[]; reason?: string } {
  if (state.map !== 'india') return { ok: false, destinations: [], reason: 'Available on Indian Tech & Heritage map only.' };
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return { ok: false, destinations: [], reason: 'Player inactive.' };
  if (state.turn.player !== playerId || state.turn.phase !== 'AWAIT_ROLL') {
    return { ok: false, destinations: [], reason: 'Fast-Travel is only available before rolling.' };
  }
  if (player.jail.in) return { ok: false, destinations: [], reason: 'Cannot Fast-Travel from Detention.' };
  if (player.usedFastTravelThisTurn) return { ok: false, destinations: [], reason: 'Already used Fast-Travel this turn.' };
  const map = getMap(state);
  const currentTile = map.tiles[player.position];
  if (!currentTile?.flags?.includes('hub')) {
    return { ok: false, destinations: [], reason: 'Stand on a Transit Hub to Fast-Travel.' };
  }
  if (player.cash < 50) return { ok: false, destinations: [], reason: 'Need ₹50 for Fast-Travel.' };
  const destinations = map.tiles
    .filter((t) => t.flags?.includes('hub') && t.index !== player.position)
    .map((t) => t.index);
  return { ok: true, destinations };
}

export function canPayJailFine(state: GameState, playerId: string): boolean {
  const p = getPlayer(state, playerId);
  return Boolean(
    p &&
      !p.bankrupt &&
      p.jail.in &&
      state.turn.player === playerId &&
      state.turn.phase === 'AWAIT_ROLL' &&
      p.cash >= JAIL_FINE
  );
}

export function validateInvariants(state: GameState): string[] {
  const errors: string[] = [];
  const map = getMap(state);

  // Check player positions and bankruptcies
  for (const p of state.players) {
    if (p.position < 0 || p.position >= map.tileCount) {
      errors.push(`Invalid position ${p.position} for ${p.id}`);
    }
    if (p.cash < 0) {
      errors.push(`Negative cash ${p.cash} for ${p.id}`);
    }
    if (p.bankrupt) {
      const owned = getPlayerOwnedTiles(state, p.id);
      if (owned.length > 0) {
        errors.push(`Bankrupt player ${p.id} still owns tiles: ${owned.join(',')}`);
      }
      if (p.cash !== 0) {
        errors.push(`Bankrupt player ${p.id} has non-zero cash: ${p.cash}`);
      }
    }
  }

  // Check tile ownership and supply
  let housesUsed = 0;
  let hotelsUsed = 0;
  for (const [k, owned] of Object.entries(state.tiles)) {
    const idx = Number(k);
    if (owned.owner !== null) {
      const owner = getPlayer(state, owned.owner);
      if (!owner || owner.bankrupt) {
        errors.push(`Tile ${idx} owned by missing/bankrupt player ${owned.owner}`);
      }
    }
    if (owned.level < 0 || owned.level > 5) {
      errors.push(`Invalid level ${owned.level} on tile ${idx}`);
    }
    if (owned.level === 5) hotelsUsed++;
    else housesUsed += owned.level;
    if (owned.mortgaged && owned.level > 0) {
      errors.push(`Tile ${idx} is mortgaged while having level ${owned.level}`);
    }
  }

  if (state.supply.houses < 0 || state.supply.hotels < 0) {
    errors.push(`Negative supply: houses=${state.supply.houses}, hotels=${state.supply.hotels}`);
  }
  const maxHouses = state.config.houseRules.limitedSupply ? 32 : 200;
  const maxHotels = state.config.houseRules.limitedSupply ? 12 : 80;
  if (housesUsed + state.supply.houses !== maxHouses) {
    errors.push(`House supply mismatch: used=${housesUsed}, supply=${state.supply.houses}, max=${maxHouses}`);
  }
  if (hotelsUsed + state.supply.hotels !== maxHotels) {
    errors.push(`Hotel supply mismatch: used=${hotelsUsed}, supply=${state.supply.hotels}, max=${maxHotels}`);
  }

  if (state.pool < 0) {
    errors.push(`Negative Free Parking pool: ${state.pool}`);
  }

  return errors;
}
