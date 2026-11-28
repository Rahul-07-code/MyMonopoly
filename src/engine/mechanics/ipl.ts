import { ensureIplState, triggerIplEvent } from '../../ipl/iplEventEngine';
import { nextFloat } from '../rng';
import { getActivePlayers } from '../selectors';
import type { MapMechanics } from './types';

/**
 * Isolated mechanics implementation for MAP 6: IPL Cricket Universe.
 * None of the existing five maps execute this code path.
 */
export const iplMechanics: MapMechanics = {
  modifyRent(ctx) {
    let rent = ctx.baseRent;
    let note: string | undefined;

    const ipl = ctx.state.iplState;
    if (!ipl) return { rent, note };

    // 1. League-wide Match Day banner (e.g., Playoff Fever ×1.25)
    if (ipl.matchdayBanner && ipl.matchdayBanner.multiplier !== 1) {
      rent = Math.ceil(rent * ipl.matchdayBanner.multiplier);
      note = `${ipl.matchdayBanner.label} ×${ipl.matchdayBanner.multiplier}`;
    }

    // 2. Owner's one-time Powerplay Rent Boost (×2 on next eligible rent collection)
    const boost = ipl.powerplayRentBoost[ctx.ownerId];
    if (boost && boost.usesLeft > 0) {
      rent = Math.ceil(rent * boost.multiplier);
      note = note ? `${note} + Powerplay ×${boost.multiplier}` : `Powerplay ×${boost.multiplier}`;
      // Consume 1 charge
      if (boost.usesLeft <= 1) {
        delete ipl.powerplayRentBoost[ctx.ownerId];
      } else {
        ipl.powerplayRentBoost[ctx.ownerId] = { ...boost, usesLeft: boost.usesLeft - 1 };
      }
    }

    return { rent, note };
  },

  onLand(ctx) {
    const { state, playerId, tile, events } = ctx;
    ensureIplState(state);

    // 1. Powerplay-flagged iconic stadiums (tiles 16, 18): 45% chance of Powerplay / Match Day event
    if (tile.flags?.includes('powerplay')) {
      const r = nextFloat(state.rng);
      state.rng = r.nextSeed;
      if (r.value < 0.45) {
        const res = triggerIplEvent(
          state,
          playerId,
          {
            categories: ['powerplay', 'matchday'],
            dedupeKey: `ipl_pp_${state.turn.turnNumber}_${tile.index}`,
            returnPhase: 'POST_ACTION',
          },
          events
        );
        if (res.enteredDebt) {
          return { interceptPhase: 'DEBT' as never };
        }
      }
      return {};
    }

    // 2. Fan Zone (Free Parking, tile 20): 50% chance of Fan Zone / Match Day celebration
    if (tile.kind === 'freeParking') {
      const r = nextFloat(state.rng);
      state.rng = r.nextSeed;
      if (r.value < 0.5) {
        triggerIplEvent(
          state,
          playerId,
          {
            categories: ['matchday', 'powerplay'],
            dedupeKey: `ipl_fanzone_${state.turn.turnNumber}_${tile.index}`,
            returnPhase: 'POST_ACTION',
          },
          events
        );
      }
      return {};
    }

    // 3. Doubles Match Day spark: 25% chance on doubles when landing on normal property/transport/utility
    if (
      state.turn.doubles > 0 &&
      (tile.kind === 'property' || tile.kind === 'transport' || tile.kind === 'utility')
    ) {
      const r = nextFloat(state.rng);
      state.rng = r.nextSeed;
      if (r.value < 0.25) {
        const res = triggerIplEvent(
          state,
          playerId,
          {
            categories: ['matchday', 'auction'],
            dedupeKey: `ipl_doubles_${state.turn.turnNumber}_${tile.index}`,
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
    const ipl = ensureIplState(state);

    // Decrement matchdayBanner
    if (ipl.matchdayBanner) {
      if (ipl.matchdayBanner.roundsLeft > 1) {
        ipl.matchdayBanner = {
          ...ipl.matchdayBanner,
          roundsLeft: ipl.matchdayBanner.roundsLeft - 1,
        };
      } else {
        ipl.matchdayBanner = null;
      }
    }

    // Every 3rd round, trigger a league-wide Match Day / Auction update for the active player
    if (state.turn.round > 0 && state.turn.round % 3 === 0) {
      const active = getActivePlayers(state);
      const target = active[0];
      if (target) {
        triggerIplEvent(
          state,
          target.id,
          {
            categories: ['matchday', 'auction'],
            dedupeKey: `ipl_round_${state.turn.round}`,
            returnPhase: 'AWAIT_ROLL',
          },
          events
        );
      }
    }
  },
};
