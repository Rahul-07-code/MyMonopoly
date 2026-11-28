import { TRANSPORT_RENTS } from '../data/constants';
import { getTierRents } from '../data/tiers';
import { getMapMechanics } from './mechanics';
import { getMap, getOwnedCountByKind, ownsFullGroup } from './selectors';
import type { GameState } from './types';

export interface RentCalculation {
  total: number;
  ownerAmount: number;
  siphonTo?: string;
  siphonAmount: number;
  consumeSiphonId?: string;
  note?: string;
}

export interface RentOptions {
  diceTotal?: number;
  transportMultiplier?: number;
  utilityMultiplierOverride?: number;
  freeRent?: boolean;
}

export function calculateRent(
  state: GameState,
  tileIndex: number,
  payerId: string,
  options: RentOptions = {}
): RentCalculation {
  if (options.freeRent) {
    return { total: 0, ownerAmount: 0, siphonAmount: 0, note: 'Free pass' };
  }

  const map = getMap(state);
  const tile = map.tiles[tileIndex];
  const owned = state.tiles[tileIndex];
  if (!tile || !owned || !owned.owner || owned.owner === payerId || owned.mortgaged) {
    return { total: 0, ownerAmount: 0, siphonAmount: 0 };
  }

  const ownerId = owned.owner;
  let baseRent = 0;

  if (tile.kind === 'property' && tile.tier) {
    const rents = getTierRents(tile.tier, tile.isLastInTier);
    baseRent = rents[owned.level];
    if (
      owned.level === 0 &&
      tile.group &&
      state.config.houseRules.doubleRentFullSet &&
      ownsFullGroup(state, ownerId, tile.group)
    ) {
      baseRent *= 2;
    }
  } else if (tile.kind === 'transport') {
    const count = Math.min(4, Math.max(1, getOwnedCountByKind(state, ownerId, 'transport')));
    baseRent = TRANSPORT_RENTS[count];
    if (options.transportMultiplier) {
      baseRent *= options.transportMultiplier;
    }
  } else if (tile.kind === 'utility') {
    const diceSum =
      options.diceTotal ??
      (state.turn.lastRoll ? state.turn.lastRoll[0] + state.turn.lastRoll[1] : 7);
    if (options.utilityMultiplierOverride) {
      baseRent = diceSum * options.utilityMultiplierOverride;
    } else {
      const count = getOwnedCountByKind(state, ownerId, 'utility');
      baseRent = diceSum * (count >= 2 ? 10 : 4);
    }
  }

  const mechanics = getMapMechanics(map.mechanics);
  const mod = mechanics.modifyRent({
    state,
    tile,
    payerId,
    ownerId,
    baseRent,
  });

  const total = Math.max(0, Math.round(mod.rent));
  const siphonAmount = mod.siphonTo && mod.siphonAmount ? Math.min(total, mod.siphonAmount) : 0;
  const ownerAmount = total - siphonAmount;

  return {
    total,
    ownerAmount,
    siphonTo: mod.siphonTo,
    siphonAmount,
    consumeSiphonId: mod.consumeSiphonId,
    note: mod.note,
  };
}
