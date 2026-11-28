import { triggerKmitChaosEvent, ensureKmitChaosState } from '../../kmit/kmitChaosEngine';
import type { KmitChaosEventDef } from '../../kmit/kmitChaosEvents';
import { nextFloat } from '../rng';
import { getActivePlayers } from '../selectors';
import type { MapMechanics } from './types';

function extractSpaceTag(flags?: string[]): KmitChaosEventDef['spaceTag'] | undefined {
  if (!flags) return undefined;
  const f = flags.find((x) => x.startsWith('kmit_space:'));
  return f ? (f.slice('kmit_space:'.length) as KmitChaosEventDef['spaceTag']) : undefined;
}

/**
 * Isolated mechanics implementation for MAP 5: KMITIANS-ONLY.
 * None of the original four maps execute this code path.
 */
export const kmitMechanics: MapMechanics = {
  modifyRent(ctx) {
    let rent = ctx.baseRent;
    let note: string | undefined;

    const chaos = ctx.state.kmitChaos;
    if (chaos?.frozenTile && chaos.frozenTile.tileIndex === ctx.tile.index) {
      return { rent: 0, note: 'Marks Not Updated (₹0)' };
    }

    if (chaos?.rentMultiplier && chaos.rentMultiplier.factor !== 1) {
      rent = Math.ceil(rent * chaos.rentMultiplier.factor);
      note = `${chaos.rentMultiplier.label} (×${chaos.rentMultiplier.factor})`;
    }

    return { rent, note };
  },

  onLand(ctx) {
    const { state, playerId, tile, events } = ctx;
    ensureKmitChaosState(state);

    // 1. Dedicated KMIT Special Spaces (Surprise Internal, Campus Chaos, Lab Trouble, etc.)
    const spaceTag = extractSpaceTag(tile.flags);
    if (spaceTag) {
      const res = triggerKmitChaosEvent(
        state,
        playerId,
        {
          spaceTag,
          allowMovement: false,
          dedupeKey: `land_${state.turn.turnNumber}_${tile.index}`,
          returnPhase: 'POST_ACTION',
        },
        events
      );
      if (res.enteredDebt) {
        return { interceptPhase: 'DEBT' as never };
      }
      state.turn.phase = 'POST_ACTION';
      return { interceptPhase: 'POST_ACTION' as never };
    }

    // 2. Unexpected Holiday (Free Parking corner): occasional festive holiday bonus or shield
    if (tile.kind === 'freeParking') {
      const r = nextFloat(state.rng);
      state.rng = r.nextSeed;
      if (r.value < 0.5) {
        triggerKmitChaosEvent(
          state,
          playerId,
          {
            eventId: r.value < 0.25 ? 'CAMP_UNEXPECTED_HOLIDAY' : 'CHAOS_LUCKY_ESCAPE',
            dedupeKey: `holiday_${state.turn.turnNumber}_${tile.index}`,
            returnPhase: 'POST_ACTION',
          },
          events
        );
      }
      return {};
    }

    // 3. Canteen Space (tile 37): side canteen humor only if unowned/owned triggers organic mini-chaos ~35%
    if (tile.flags?.includes('kmit_canteen')) {
      const r = nextFloat(state.rng);
      state.rng = r.nextSeed;
      if (r.value < 0.35) {
        // Trigger harmless discount or minor spike without blocking buy flow
        triggerKmitChaosEvent(
          state,
          playerId,
          {
            eventId: r.value < 0.18 ? 'CAMP_CANTEEN_DISCOUNT' : 'CAMP_CANTEEN_HIKE',
            dedupeKey: `canteen_${state.turn.turnNumber}_${tile.index}`,
            returnPhase: 'POST_ACTION',
          },
          events
        );
        if (state.turn.phase === 'DEBT') {
          return { interceptPhase: 'DEBT' as never };
        }
      }
      return {};
    }

    // 4. Doubles Chaos Spark: ~28% chance of unpredictable campus chaos when landing on normal tiles on doubles
    if (state.turn.doubles > 0 && (tile.kind === 'property' || tile.kind === 'transport' || tile.kind === 'utility')) {
      const r = nextFloat(state.rng);
      state.rng = r.nextSeed;
      if (r.value < 0.28) {
        const res = triggerKmitChaosEvent(
          state,
          playerId,
          {
            categories: ['academic', 'admin', 'campus'],
            allowMovement: false,
            dedupeKey: `doubles_${state.turn.turnNumber}_${tile.index}`,
            returnPhase: 'POST_ACTION',
          },
          events
        );
        if (res.enteredDebt) {
          return { interceptPhase: 'DEBT' as never };
        }
      }
    }

    return {};
  },

  onRoundEnd(ctx) {
    const { state, events } = ctx;
    const chaos = ensureKmitChaosState(state);

    if (chaos.rentMultiplier) {
      if (chaos.rentMultiplier.roundsLeft > 1) {
        chaos.rentMultiplier = {
          ...chaos.rentMultiplier,
          roundsLeft: chaos.rentMultiplier.roundsLeft - 1,
        };
      } else {
        chaos.rentMultiplier = null;
      }
    }

    if (chaos.frozenTile) {
      if (chaos.frozenTile.roundsLeft > 1) {
        chaos.frozenTile = {
          ...chaos.frozenTile,
          roundsLeft: chaos.frozenTile.roundsLeft - 1,
        };
      } else {
        chaos.frozenTile = null;
      }
    }

    // Every 3rd round, trigger a campus-wide Chaos Circular / Timetable shift if no rent surge is active
    if (state.turn.round > 0 && state.turn.round % 3 === 0) {
      const active = getActivePlayers(state);
      const target = active[0];
      if (target) {
        const r = nextFloat(state.rng);
        state.rng = r.nextSeed;
        const pool = [
          'ADMIN_CIRCULAR_RELEASED',
          'ACAD_TIMETABLE_CHANGED',
          'ADMIN_SERVER_DOWN',
          'ACAD_MARKS_NOT_UPDATED',
        ];
        const idx = Math.floor(r.value * pool.length) % pool.length;
        triggerKmitChaosEvent(
          state,
          target.id,
          {
            eventId: pool[idx],
            dedupeKey: `round_${state.turn.round}`,
            returnPhase: 'POST_ACTION',
          },
          events
        );
      }
    }
  },
};
