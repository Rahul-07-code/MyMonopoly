import { getActivePlayers, getPlayerOwnedTiles, isTileFrozen } from '../selectors';
import type { MapMechanics } from './types';

// Map 3: Cyberpunk Neo-Tokyo (FR-MAP-07 to FR-MAP-13)
export const neotokyoMechanics: MapMechanics = {
  modifyRent(ctx) {
    // All rents ×1.5 rounded up to nearest 5 (Section 7.6)
    let rent = Math.ceil((ctx.baseRent * 1.5) / 5) * 5;

    // Check Freeze hack (Skyscrapers immune, handled in isTileFrozen)
    const frozen = isTileFrozen(ctx.state, ctx.tile.index);
    if (frozen) {
      return { rent: 0, note: 'Frozen (0 rent)' };
    }

    // Check Siphon hack on the owner
    const siphon = ctx.state.modifiers.find(
      (m) => m.kind === 'hack_siphon' && m.targetId === ctx.ownerId
    );
    if (siphon && siphon.kind === 'hack_siphon' && rent > 0) {
      const siphonAmount = Math.floor(rent * 0.3);
      return {
        rent,
        siphonTo: siphon.hackerId,
        siphonAmount,
        consumeSiphonId: siphon.id,
        note: 'Siphoned 30%',
      };
    }

    return { rent, note: 'Neo-Tokyo ×1.5' };
  },

  onLand(ctx) {
    if (ctx.tile.kind !== 'hack') return {};
    const { state, playerId } = ctx;
    // Check if any rival owns at least one tile (FR-MAP-07)
    const rivalsWithTiles = getActivePlayers(state).filter(
      (p) => p.id !== playerId && getPlayerOwnedTiles(state, p.id).length > 0
    );
    const alreadyHasHack = state.modifiers.some(
      (m) => (m.kind === 'hack_freeze' || m.kind === 'hack_siphon') && m.hackerId === playerId
    );
    if (rivalsWithTiles.length === 0 || alreadyHasHack) {
      return {};
    }
    state.pending.hackChoice = {
      playerId,
      fee: 50,
      returnPhase: 'POST_ACTION',
    };
    state.turn.phase = 'HACK_CHOICE';
    return { interceptPhase: 'HACK_CHOICE' };
  },

  onRoundEnd(ctx) {
    const { state } = ctx;
    state.modifiers = state.modifiers
      .map((m) => {
        if (m.kind === 'hack_freeze' || m.kind === 'hack_siphon') {
          return { ...m, roundsLeft: m.roundsLeft - 1 };
        }
        return m;
      })
      .filter((m) => m.roundsLeft > 0);
  },
};
