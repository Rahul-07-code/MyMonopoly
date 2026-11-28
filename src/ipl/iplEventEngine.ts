import { addLog, chargeOrEnterDebt, payFromBank } from '../engine/ledger';
import { nextFloat } from '../engine/rng';
import { getMap, getPlayer, ownsFullGroup } from '../engine/selectors';
import type { GameEvent, GameState } from '../engine/types';
import {
  IPL_EVENTS,
  IPL_EVENT_MAP,
  type IplEventCategory,
  type IplEventDef,
  type IplEventTone,
} from './iplEvents';

export interface IplEventNotification {
  id: string;
  eventId: string;
  category: IplEventCategory;
  tone: IplEventTone;
  headline: string;
  title: string;
  description: string;
  effectSummary: string;
  targetPlayerId: string;
  round: number;
  turnNumber: number;
}

export interface IplUniverseState {
  activeEvent: IplEventNotification | null;
  history: IplEventNotification[];
  powerplayRentBoost: Record<string, { multiplier: number; usesLeft: number }>;
  buyDiscount: Record<string, { discountPct: number; usesLeft: number }>;
  penaltyShield: Record<string, number>;
  passGoBonus: Record<string, number>;
  matchdayBanner: { label: string; multiplier: number; roundsLeft: number } | null;
  triggeredKeys: string[];
  eventSeq: number;
}

export function ensureIplState(state: GameState): IplUniverseState {
  if (!state.iplState) {
    state.iplState = {
      activeEvent: null,
      history: [],
      powerplayRentBoost: {},
      buyDiscount: {},
      penaltyShield: {},
      passGoBonus: {},
      matchdayBanner: null,
      triggeredKeys: [],
      eventSeq: 0,
    };
  }
  return state.iplState;
}

function pickWeightedEvent(
  state: GameState,
  categories?: IplEventCategory[]
): IplEventDef {
  const pool = categories?.length
    ? IPL_EVENTS.filter((e) => categories.includes(e.category))
    : IPL_EVENTS;
  const totalWeight = pool.reduce((s, e) => s + e.weight, 0);
  const r = nextFloat(state.rng);
  state.rng = r.nextSeed;
  let cursor = r.value * totalWeight;
  for (const item of pool) {
    cursor -= item.weight;
    if (cursor <= 0) return item;
  }
  return pool[pool.length - 1];
}

export function triggerIplEvent(
  state: GameState,
  playerId: string,
  options: {
    eventId?: string;
    categories?: IplEventCategory[];
    dedupeKey?: string;
    returnPhase?: 'POST_ACTION' | 'AWAIT_ROLL';
  },
  events: GameEvent[]
): { triggered: boolean; enteredDebt: boolean } {
  const ipl = ensureIplState(state);

  // Deduplication guard so WebSocket retries never execute an event twice
  if (options.dedupeKey && ipl.triggeredKeys.includes(options.dedupeKey)) {
    return { triggered: false, enteredDebt: false };
  }
  if (options.dedupeKey) {
    ipl.triggeredKeys = [...ipl.triggeredKeys.slice(-80), options.dedupeKey];
  }

  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return { triggered: false, enteredDebt: false };

  const ev = options.eventId
    ? IPL_EVENT_MAP[options.eventId] ?? pickWeightedEvent(state, options.categories)
    : pickWeightedEvent(state, options.categories);

  let effectSummary = '';
  let enteredDebt = false;

  switch (ev.effect.kind) {
    case 'cash': {
      if (ev.effect.amount >= 0) {
        payFromBank(state, playerId, ev.effect.amount, ev.title, 'event', events);
        effectSummary = `${player.name} +₹${ev.effect.amount}`;
      } else {
        const loss = Math.abs(ev.effect.amount);
        // Check penalty shield (Free Hit)
        const shields = ipl.penaltyShield[playerId] ?? 0;
        if (shields > 0) {
          ipl.penaltyShield[playerId] = shields - 1;
          effectSummary = `${player.name} used Free Hit (₹${loss} waived)`;
          addLog(state, playerId, 'BANK', 0, 'event', `${player.name} used a Free Hit to waive ₹${loss} (${ev.title}).`);
        } else {
          const ok = chargeOrEnterDebt(
            state,
            playerId,
            'BANK',
            loss,
            ev.title,
            'event',
            options.returnPhase ?? 'POST_ACTION',
            events,
            true
          );
          enteredDebt = !ok;
          effectSummary = `${player.name} -₹${loss}`;
        }
      }
      break;
    }
    case 'powerplay_rent': {
      const existing = ipl.powerplayRentBoost[playerId];
      ipl.powerplayRentBoost[playerId] = {
        multiplier: ev.effect.multiplier,
        usesLeft: Math.min(2, (existing?.usesLeft ?? 0) + ev.effect.uses),
      };
      effectSummary = `${player.name}: Next rent ×${ev.effect.multiplier}`;
      break;
    }
    case 'buy_discount': {
      ipl.buyDiscount[playerId] = {
        discountPct: ev.effect.discountPct,
        usesLeft: 1,
      };
      effectSummary = `${player.name}: ${ev.effect.discountPct}% off next property`;
      break;
    }
    case 'penalty_shield': {
      ipl.penaltyShield[playerId] = Math.min(2, (ipl.penaltyShield[playerId] ?? 0) + ev.effect.charges);
      effectSummary = `${player.name}: Free Hit shield active`;
      break;
    }
    case 'pass_go_bonus': {
      ipl.passGoBonus[playerId] = Math.min(200, (ipl.passGoBonus[playerId] ?? 0) + ev.effect.amount);
      effectSummary = `${player.name}: +₹${ev.effect.amount} next Season Opener`;
      break;
    }
    case 'group_bonus': {
      const map = getMap(state);
      let completed = 0;
      for (const g of map.groups) {
        if (ownsFullGroup(state, playerId, g.id)) completed += 1;
      }
      const reward = completed > 0 ? completed * ev.effect.perGroup : ev.effect.fallback;
      payFromBank(state, playerId, reward, ev.title, 'event', events);
      effectSummary = `${player.name} +₹${reward}`;
      break;
    }
    case 'matchday_banner': {
      ipl.matchdayBanner = {
        label: ev.effect.label,
        multiplier: ev.effect.multiplier,
        roundsLeft: ev.effect.rounds,
      };
      effectSummary = `All stadium rents ×${ev.effect.multiplier} (${ev.effect.rounds}r)`;
      events.push({
        type: 'EventStarted',
        kind: 'ipl_matchday',
        title: ev.title,
        description: ev.description,
        roundsLeft: ev.effect.rounds,
      });
      break;
    }
  }

  ipl.eventSeq += 1;
  const note: IplEventNotification = {
    id: `ipl_ev_${state.turn.turnNumber}_${ipl.eventSeq}`,
    eventId: ev.id,
    category: ev.category,
    tone: ev.tone,
    headline: ev.headline,
    title: ev.title,
    description: ev.description,
    effectSummary,
    targetPlayerId: playerId,
    round: state.turn.round,
    turnNumber: state.turn.turnNumber,
  };
  ipl.activeEvent = note;
  ipl.history = [note, ...ipl.history].slice(0, 20);

  events.push({
    type: 'IplEventTriggered',
    id: note.id,
    eventId: ev.id,
    category: ev.category,
    tone: ev.tone,
    headline: ev.headline,
    title: ev.title,
    description: ev.description,
    effectSummary,
    targetPlayerId: playerId,
  });

  addLog(state, 'BANK', playerId, 0, 'event', `[IPL] ${ev.title}: ${effectSummary}`);
  return { triggered: true, enteredDebt };
}
