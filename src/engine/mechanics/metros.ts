import type { MapMechanics } from './types';

// Map 1: Global Metros — classic balanced economy with no special modifiers (FR-MAP-01)
export const metrosMechanics: MapMechanics = {
  modifyRent(ctx) {
    return { rent: ctx.baseRent };
  },
  onLand() {
    return {};
  },
  onRoundEnd() {
    // Classic rules: no round-end global modifiers
  },
};
