import { nextFloat, pickOneSeeded } from '../rng';
import { getMap, getPlayer } from '../selectors';
import type { MapMechanics } from './types';

// Map 2: Indian Tech & Heritage Circuit (FR-MAP-02 to FR-MAP-06)
export const indiaMechanics: MapMechanics = {
  modifyRent(ctx) {
    let rent = ctx.baseRent;
    let note: string | undefined;

    // Bullet Train charges 1.5x transport rent (FR-MAP-06)
    if (ctx.tile.flags?.includes('bulletTrain')) {
      rent = Math.ceil(rent * 1.5);
      note = 'Bullet Train ×1.5';
    }

    // Startup Boom: T6 or T7 group rent ×1.5 rounded up (FR-MAP-04)
    const boom = ctx.state.modifiers.find((m) => m.kind === 'startup_boom');
    if (boom && boom.kind === 'startup_boom' && ctx.tile.group === boom.groupId) {
      rent = Math.ceil(rent * 1.5);
      note = 'Startup Boom ×1.5';
    }

    // Monsoon Tax: rent on Monsoon-flagged tiles reduced by 25% (FR-MAP-05)
    const monsoon = ctx.state.modifiers.find((m) => m.kind === 'monsoon_tax');
    if (monsoon && ctx.tile.flags?.includes('monsoon')) {
      rent = Math.floor(rent * 0.75);
      note = 'Monsoon −25%';
    }

    return { rent, note };
  },

  onLand() {
    return {};
  },

  onBuy(ctx) {
    // Startup Boom grant: buying a tile in the boom group grants ₹50 from the Bank (FR-MAP-04)
    const boom = ctx.state.modifiers.find((m) => m.kind === 'startup_boom');
    if (boom && boom.kind === 'startup_boom' && ctx.tile.group === boom.groupId) {
      const player = getPlayer(ctx.state, ctx.playerId);
      if (player) {
        player.cash += 50;
        ctx.events.push({
          type: 'MoneyMoved',
          from: 'BANK',
          to: player.id,
          amount: 50,
          reason: `Startup Boom grant for buying ${ctx.tile.name}`,
          category: 'event',
        });
        ctx.state.log.push({
          id: ctx.state.nextLogId++,
          round: ctx.state.turn.round,
          turn: ctx.state.turn.turnNumber,
          from: 'BANK',
          to: player.id,
          amount: 50,
          category: 'event',
          message: `${player.name} received ₹50 Startup Boom grant for ${ctx.tile.name}.`,
        });
      }
    }
  },

  onRoundEnd(ctx) {
    const { state, events } = ctx;
    // Decrement active global events
    const nextMods = [];
    for (const m of state.modifiers) {
      if (m.kind === 'startup_boom' || m.kind === 'monsoon_tax') {
        if (m.roundsLeft > 1) {
          nextMods.push({ ...m, roundsLeft: m.roundsLeft - 1 });
        }
      } else {
        nextMods.push(m);
      }
    }
    state.modifiers = nextMods;

    // At the end of every 5th round, roll a global event if none active (FR-MAP-03)
    const hasGlobal = state.modifiers.some((m) => m.kind === 'startup_boom' || m.kind === 'monsoon_tax');
    if (state.turn.round > 0 && state.turn.round % 5 === 0 && !hasGlobal) {
      const r = nextFloat(state.rng);
      state.rng = r.nextSeed;
      if (r.value < 0.4) {
        // 40% Startup Boom on T6 or T7 for 3 rounds
        const pick = pickOneSeeded(['T6', 'T7'], state.rng);
        state.rng = pick.nextSeed;
        const map = getMap(state);
        const grp = map.groups.find((g) => g.id === pick.item);
        state.modifiers.push({
          id: `boom_${state.turn.round}`,
          kind: 'startup_boom',
          groupId: pick.item,
          roundsLeft: 3,
        });
        events.push({
          type: 'EventStarted',
          kind: 'startup_boom',
          title: 'Startup Boom',
          description: `${grp?.name ?? pick.item} rent ×1.5 and ₹50 buy grant for 3 rounds!`,
          roundsLeft: 3,
        });
        state.log.push({
          id: state.nextLogId++,
          round: state.turn.round,
          turn: state.turn.turnNumber,
          from: 'BANK',
          to: 'ALL',
          amount: 0,
          category: 'event',
          message: `Startup Boom! ${grp?.name ?? pick.item} earns ×1.5 rent and ₹50 buy grants for 3 rounds.`,
        });
      } else if (r.value < 0.8) {
        // 40% Monsoon Tax for 2 rounds
        state.modifiers.push({
          id: `monsoon_${state.turn.round}`,
          kind: 'monsoon_tax',
          roundsLeft: 2,
        });
        events.push({
          type: 'EventStarted',
          kind: 'monsoon_tax',
          title: 'Monsoon Tax',
          description: 'Coastal (M) owners pay ₹15/tile + ₹10/level; coastal rent −25% for 2 rounds.',
          roundsLeft: 2,
        });
        state.log.push({
          id: state.nextLogId++,
          round: state.turn.round,
          turn: state.turn.turnNumber,
          from: 'ALL',
          to: 'BANK',
          amount: 0,
          category: 'event',
          message: 'Monsoon Tax begins for 2 rounds! Coastal (M) owners pay storm upkeep.',
        });

        // Charge owners of Monsoon-flagged tiles immediately (debt handled via pay-what-can or debt queue on next turn / immediate deduction)
        const map = getMap(state);
        for (const p of state.players) {
          if (p.bankrupt) continue;
          let due = 0;
          for (const t of map.tiles) {
            if (!t.flags?.includes('monsoon')) continue;
            const owned = state.tiles[t.index];
            if (owned && owned.owner === p.id) {
              due += 15 + owned.level * 10;
            }
          }
          if (due <= 0) continue;
          if (p.cash >= due) {
            p.cash -= due;
            if (state.config.houseRules.freeParkingJackpot) state.pool += due;
            events.push({
              type: 'MoneyMoved',
              from: p.id,
              to: 'BANK',
              amount: due,
              reason: 'Monsoon Tax upkeep',
              category: 'tax',
            });
            state.log.push({
              id: state.nextLogId++,
              round: state.turn.round,
              turn: state.turn.turnNumber,
              from: p.id,
              to: 'BANK',
              amount: due,
              category: 'tax',
              message: `${p.name} paid ₹${due} in Monsoon Tax upkeep.`,
            });
          } else {
            // If current player can't cover, enter DEBT; otherwise collect available cash and log debt for active player
            if (!state.pending.debt) {
              state.pending.debt = {
                debtor: p.id,
                creditor: 'BANK',
                amount: due,
                reason: 'Monsoon Tax upkeep',
                returnPhase: 'AWAIT_ROLL',
              };
              state.turn.phase = 'DEBT';
              events.push({
                type: 'DebtEntered',
                debtor: p.id,
                creditor: 'BANK',
                amount: due,
                reason: 'Monsoon Tax upkeep',
              });
            } else {
              const paid = Math.min(p.cash, due);
              p.cash -= paid;
              if (state.config.houseRules.freeParkingJackpot) state.pool += paid;
              events.push({
                type: 'MoneyMoved',
                from: p.id,
                to: 'BANK',
                amount: paid,
                reason: 'Monsoon Tax upkeep (partial)',
                category: 'tax',
              });
            }
          }
        }
      }
    }
  },
};
