import { getIslandZoneMultiplier, getMap } from '../selectors';
import type { MapMechanics } from './types';

// Map 4: Island Resort Tycoon (FR-MAP-14 to FR-MAP-18)
export const islandMechanics: MapMechanics = {
  modifyRent(ctx) {
    if (ctx.tile.kind !== 'property' || !ctx.tile.group) {
      return { rent: ctx.baseRent };
    }
    const mult = getIslandZoneMultiplier(ctx.state, ctx.tile.group, ctx.payerId);
    const rent = Math.ceil(ctx.baseRent * mult);
    return {
      rent,
      note: mult > 1 ? `Zone ×${mult.toFixed(2)}` : undefined,
    };
  },

  onLand(ctx) {
    const { state, playerId, tile, events } = ctx;
    if (tile.kind !== 'property' || !tile.group) return {};
    const groupId = tile.group;
    const mult = getIslandZoneMultiplier(state, groupId, playerId);

    const history = state.zoneLandings[groupId] ?? [];
    history.push({
      round: state.turn.round,
      playerId,
      crowdMultiplier: mult,
    });
    // Keep last 20 records for bot average & Peak Season check
    state.zoneLandings[groupId] = history.slice(-20);

    // Check Peak Season condition (FR-MAP-16):
    // >= 3 distinct players landed in this zone within the last 2 rounds
    const recentPlayers = new Set(
      state.zoneLandings[groupId]
        .filter((r) => state.turn.round - r.round <= 1)
        .map((r) => r.playerId)
    );
    const existingPeak = state.modifiers.find(
      (m) => m.kind === 'peak_season' && m.groupId === groupId
    );
    if (recentPlayers.size >= 3) {
      if (existingPeak) {
        existingPeak.roundsLeft = 2;
      } else {
        const map = getMap(state);
        const grp = map.groups.find((g) => g.id === groupId);
        state.modifiers.push({
          id: `peak_${groupId}_${state.turn.round}`,
          kind: 'peak_season',
          groupId,
          roundsLeft: 2,
        });
        events.push({
          type: 'EventStarted',
          kind: 'peak_season',
          title: 'Peak Season',
          description: `${grp?.name ?? groupId} is surging! +0.25 crowd multiplier active.`,
          roundsLeft: 2,
        });
        state.log.push({
          id: state.nextLogId++,
          round: state.turn.round,
          turn: state.turn.turnNumber,
          from: 'BANK',
          to: 'ALL',
          amount: 0,
          category: 'event',
          message: `Peak Season begins in ${grp?.name ?? groupId}! (+0.25 zone rent multiplier)`,
        });
      }
    }
    return {};
  },

  onRoundEnd(ctx) {
    const { state } = ctx;
    // Peak Season expires when fewer than 3 distinct players landed in the zone within last 2 rounds
    state.modifiers = state.modifiers.filter((m) => {
      if (m.kind !== 'peak_season') return true;
      const history = state.zoneLandings[m.groupId] ?? [];
      const recent = new Set(
        history
          .filter((r) => state.turn.round - r.round < 2)
          .map((r) => r.playerId)
      );
      return recent.size >= 3;
    });
  },
};
