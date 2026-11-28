import { DEFAULT_HOUSE_RULES, PLAYER_COLORS, TOKENS } from '../data/constants';
import { getMapById } from '../data/maps';
import { applyAction, createInitialState } from '../engine/reducer';
import { validateInvariants } from '../engine/selectors';
import type { Difficulty, MapId, MatchConfig, PlayerSlotConfig } from '../engine/types';
import { decideBotAction } from './brain';

export interface SimulationSummary {
  gamesRun: number;
  gamesFinished: number;
  invariantViolations: string[];
  avgRounds: number;
  durationMs: number;
}

export function runHeadlessBotSimulation(
  mapId: MapId,
  gameCount: number,
  baseSeed = 4200
): SimulationSummary {
  const start = performance.now();
  const map = getMapById(mapId);
  const violations: string[] = [];
  let finished = 0;
  let totalRounds = 0;

  const difficulties: Difficulty[] = ['easy', 'medium', 'hard', 'medium'];

  for (let g = 0; g < gameCount; g++) {
    const slots: PlayerSlotConfig[] = [0, 1, 2, 3].map((i) => ({
      id: `b${i + 1}`,
      name: `Bot ${i + 1}`,
      kind: 'bot',
      difficulty: difficulties[i],
      token: TOKENS[i].id,
      color: PLAYER_COLORS[i].hex,
    }));

    const config: MatchConfig = {
      mapId,
      seed: baseSeed + g * 137,
      turnOrder: 'random',
      houseRules: {
        ...DEFAULT_HOUSE_RULES,
        startingCash: map.defaultStartingCash,
        salary: map.defaultSalary,
        roundLimit: map.defaultRoundLimit ?? 50,
      },
      slots,
    };

    let state = createInitialState(config);
    let steps = 0;
    const maxSteps = 2500;

    while (state.turn.phase !== 'GAME_OVER' && steps < maxSteps) {
      steps++;
      let actorId = state.turn.player;

      if (state.turn.phase === 'DEBT' && state.pending.debt) {
        actorId = state.pending.debt.debtor;
      } else if (state.turn.phase === 'TRADE_RESPONSE' && state.pending.trade) {
        actorId = state.pending.trade.to;
      } else if (state.turn.phase === 'AUCTION' && state.pending.auction) {
        const auc = state.pending.auction;
        const bidder = auc.activeBidders.find(
          (id) => !auc.passedPlayers.includes(id) && id !== auc.highestBidder
        );
        if (!bidder) {
          const res = applyAction(state, { type: 'RESOLVE_AUCTION' });
          state = res.state;
          continue;
        }
        actorId = bidder;
      }

      const actor = state.players.find((p) => p.id === actorId);
      const decision = actor ? decideBotAction(state, actorId, actor.difficulty ?? 'medium') : null;

      if (!decision) {
        // Fallback timeout to keep simulation moving
        state = applyAction(state, { type: 'TIMEOUT' }).state;
      } else {
        if (decision.action.type === 'PROPOSE_TRADE') {
          state = {
            ...state,
            lastBotTradeRound: { ...state.lastBotTradeRound, [actorId]: state.turn.round },
          };
        }
        const res = applyAction(state, decision.action);
        if (res.events.some((e) => e.type === 'Error')) {
          state = applyAction(state, { type: 'TIMEOUT' }).state;
        } else {
          state = res.state;
        }
      }

      if (steps % 25 === 0 || state.turn.phase === 'GAME_OVER') {
        const errs = validateInvariants(state);
        if (errs.length > 0) {
          violations.push(`Game ${g} step ${steps}: ${errs[0]}`);
          break;
        }
      }
    }

    if (state.turn.phase === 'GAME_OVER') {
      finished++;
      totalRounds += state.turn.round;
    }
  }

  return {
    gamesRun: gameCount,
    gamesFinished: finished,
    invariantViolations: violations,
    avgRounds: finished > 0 ? Math.round((totalRounds / finished) * 10) / 10 : 0,
    durationMs: Math.round(performance.now() - start),
  };
}
