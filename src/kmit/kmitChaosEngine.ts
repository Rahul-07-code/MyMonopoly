import { chargeOrEnterDebt, payFromBank, transferCash, addLog } from '../engine/ledger';
import { nextFloat, pickOneSeeded, shuffleSeeded } from '../engine/rng';
import { getActivePlayers, getMap, getPlayer, getPlayerOwnedTiles } from '../engine/selectors';
import type { GameEvent, GameState } from '../engine/types';
import {
  KMIT_CHAOS_EVENTS,
  KMIT_CHAOS_EVENT_MAP,
  type KmitChaosCategory,
  type KmitChaosEventDef,
  type KmitChaosTone,
} from './kmitChaosEvents';
import { KMIT_MAP_ID } from './kmitTheme';

export interface KmitChaosNotification {
  id: string;
  eventId: string;
  category: KmitChaosCategory;
  tone: KmitChaosTone;
  headline: string;
  title: string;
  description: string;
  effectSummary: string;
  targetPlayerId: string;
  round: number;
  turnNumber: number;
}

export interface KmitChaosState {
  activeEvent: KmitChaosNotification | null;
  history: KmitChaosNotification[];
  shields: Record<string, number>;
  skippedPlayers: Record<string, string>;
  rentMultiplier: { factor: number; label: string; roundsLeft: number } | null;
  frozenTile: { tileIndex: number; roundsLeft: number } | null;
  triggeredKeys: string[];
  eventSeq: number;
}

export function ensureKmitChaosState(state: GameState): KmitChaosState {
  if (!state.kmitChaos) {
    state.kmitChaos = {
      activeEvent: null,
      history: [],
      shields: {},
      skippedPlayers: {},
      rentMultiplier: null,
      frozenTile: null,
      triggeredKeys: [],
      eventSeq: 0,
    };
  }
  return state.kmitChaos;
}

function recordNotification(
  state: GameState,
  ev: KmitChaosEventDef,
  targetPlayerId: string,
  effectSummary: string,
  events: GameEvent[]
): KmitChaosNotification {
  const chaos = ensureKmitChaosState(state);
  chaos.eventSeq += 1;
  const note: KmitChaosNotification = {
    id: `kmit_ev_${state.turn.turnNumber}_${chaos.eventSeq}`,
    eventId: ev.id,
    category: ev.category,
    tone: ev.tone,
    headline: ev.headline,
    title: ev.title,
    description: ev.description,
    effectSummary,
    targetPlayerId,
    round: state.turn.round,
    turnNumber: state.turn.turnNumber,
  };
  chaos.activeEvent = note;
  chaos.history = [note, ...chaos.history].slice(0, 20);

  events.push({
    type: 'ChaosTriggered',
    id: note.id,
    eventId: ev.id,
    category: ev.category,
    tone: ev.tone,
    headline: ev.headline,
    title: ev.title,
    description: ev.description,
    effectSummary,
    targetPlayerId,
  });

  addLog(
    state,
    'BANK',
    targetPlayerId,
    0,
    'event',
    `[KMIT CHAOS] ${ev.title}: ${effectSummary}`
  );

  return note;
}

/**
 * Triggers a specific or seeded random KMIT Chaos Event on behalf of `playerId`.
 * Duplicate guard (`dedupeKey`) prevents identical triggers firing twice in the same turn.
 * `depth` caps nested triggers (e.g., Double Trouble) to guarantee termination.
 */
export function triggerKmitChaosEvent(
  state: GameState,
  playerId: string,
  opts: {
    eventId?: string;
    spaceTag?: KmitChaosEventDef['spaceTag'];
    categories?: KmitChaosCategory[];
    allowMovement?: boolean;
    dedupeKey?: string;
    returnPhase?: 'POST_ACTION' | 'AWAIT_ROLL' | 'AWAIT_BUY_DECISION';
    depth?: number;
  },
  events: GameEvent[]
): { triggered: boolean; enteredDebt: boolean; forcedPhase?: 'POST_ACTION' | 'DEBT' | 'AWAIT_ROLL' } {
  if (state.map !== KMIT_MAP_ID) {
    return { triggered: false, enteredDebt: false };
  }

  const chaos = ensureKmitChaosState(state);
  const depth = opts.depth ?? 0;
  if (depth > 1) return { triggered: false, enteredDebt: false };

  if (opts.dedupeKey) {
    if (chaos.triggeredKeys.includes(opts.dedupeKey)) {
      return { triggered: false, enteredDebt: false };
    }
    chaos.triggeredKeys = [...chaos.triggeredKeys.slice(-24), opts.dedupeKey];
  }

  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return { triggered: false, enteredDebt: false };

  let def: KmitChaosEventDef | undefined;
  if (opts.eventId) {
    def = KMIT_CHAOS_EVENT_MAP.get(opts.eventId);
  }
  if (!def && opts.spaceTag) {
    const tagged = KMIT_CHAOS_EVENTS.filter((e) => {
      if (e.spaceTag !== opts.spaceTag) return false;
      if (depth > 0 && e.effect.type === 'doubleTrouble') return false;
      if (opts.allowMovement === false && (e.effect.type === 'moveRelative' || e.effect.type === 'moveToTile')) return false;
      return true;
    });
    if (tagged.length > 0) {
      const picked = pickOneSeeded(tagged, state.rng);
      state.rng = picked.nextSeed;
      def = picked.item;
    }
  }
  if (!def) {
    const pool = KMIT_CHAOS_EVENTS.filter((e) => {
      if (opts.categories && !opts.categories.includes(e.category)) return false;
      if (depth > 0 && e.effect.type === 'doubleTrouble') return false;
      if (opts.allowMovement === false && (e.effect.type === 'moveRelative' || e.effect.type === 'moveToTile')) return false;
      return true;
    });
    if (pool.length === 0) return { triggered: false, enteredDebt: false };
    const picked = pickOneSeeded(pool, state.rng);
    state.rng = picked.nextSeed;
    def = picked.item;
  }

  const returnPhase = opts.returnPhase ?? 'POST_ACTION';
  const map = getMap(state);
  const activePlayers = getActivePlayers(state);

  const tryShieldBlock = (label: string): boolean => {
    const count = chaos.shields[player.id] ?? 0;
    if (count > 0) {
      chaos.shields[player.id] = count - 1;
      recordNotification(
        state,
        def!,
        player.id,
        `SHIELDED! Lucky Escape blocked ${label}.`,
        events
      );
      return true;
    }
    return false;
  };

  let effectSummary = def.title;
  let enteredDebt = false;
  let forcedPhase: 'POST_ACTION' | 'DEBT' | 'AWAIT_ROLL' | undefined;

  switch (def.effect.type) {
    case 'pay': {
      if (tryShieldBlock(`₹${def.effect.amount} fine`)) {
        return { triggered: true, enteredDebt: false };
      }
      const ok = chargeOrEnterDebt(
        state,
        player.id,
        'BANK',
        def.effect.amount,
        def.title,
        'event',
        returnPhase,
        events,
        true
      );
      enteredDebt = !ok;
      forcedPhase = ok ? undefined : 'DEBT';
      effectSummary = `Paid ${map.currency}${def.effect.amount}`;
      break;
    }

    case 'gain': {
      payFromBank(state, player.id, def.effect.amount, def.title, 'event', events);
      effectSummary = `Received +${map.currency}${def.effect.amount}`;
      break;
    }

    case 'randomRangeCash': {
      const r = nextFloat(state.rng);
      state.rng = r.nextSeed;
      const span = def.effect.maxDelta - def.effect.minDelta;
      const raw = Math.round((def.effect.minDelta + r.value * span) / 10) * 10;
      const delta = raw === 0 ? 30 : raw;
      if (delta > 0) {
        payFromBank(state, player.id, delta, def.title, 'event', events);
        effectSummary = `Passed! Earned +${map.currency}${delta}`;
      } else {
        const fine = Math.abs(delta);
        if (tryShieldBlock(`₹${fine} penalty`)) {
          return { triggered: true, enteredDebt: false };
        }
        const ok = chargeOrEnterDebt(
          state,
          player.id,
          'BANK',
          fine,
          def.title,
          'event',
          returnPhase,
          events,
          true
        );
        enteredDebt = !ok;
        forcedPhase = ok ? undefined : 'DEBT';
        effectSummary = `Panicked! Paid ${map.currency}${fine}`;
      }
      break;
    }

    case 'revaluationGamble': {
      if (tryShieldBlock(`₹${def.effect.fee} revaluation fee`)) {
        return { triggered: true, enteredDebt: false };
      }
      const r = nextFloat(state.rng);
      state.rng = r.nextSeed;
      if (r.value >= 0.45) {
        const net = def.effect.bonus - def.effect.fee;
        payFromBank(state, player.id, net, 'Revaluation Marks Increased!', 'event', events);
        effectSummary = `Marks jumped! Net gain +${map.currency}${net}`;
      } else {
        const ok = chargeOrEnterDebt(
          state,
          player.id,
          'BANK',
          def.effect.fee,
          'Revaluation: No Change',
          'event',
          returnPhase,
          events,
          true
        );
        enteredDebt = !ok;
        forcedPhase = ok ? undefined : 'DEBT';
        effectSummary = `No change in marks. Paid ${map.currency}${def.effect.fee} fee`;
      }
      break;
    }

    case 'loseTurn': {
      if (tryShieldBlock('Turn Skip')) {
        return { triggered: true, enteredDebt: false };
      }
      chaos.skippedPlayers[player.id] = def.title;
      effectSummary = `${player.name} loses next roll (${def.title})`;
      break;
    }

    case 'extraRoll': {
      state.turn.extraRollPending = true;
      effectSummary = `${player.name} earned a Bonus Dice Roll after ending actions!`;
      break;
    }

    case 'shuffleTurnOrder': {
      const sh = shuffleSeeded(state.players, state.rng);
      state.rng = sh.nextSeed;
      state.players = sh.items.map((p, i) => ({ ...p, index: i }));
      const orderStr = state.players.filter((p) => !p.bankrupt).map((p) => p.name).join(' → ');
      effectSummary = `New turn order: ${orderStr}`;
      break;
    }

    case 'grantShield': {
      chaos.shields[player.id] = (chaos.shields[player.id] ?? 0) + def.effect.count;
      effectSummary = `${player.name} holds ${chaos.shields[player.id]} Lucky Escape Shield(s)`;
      break;
    }

    case 'rentSurge': {
      chaos.rentMultiplier = {
        factor: def.effect.factor,
        label: def.title,
        roundsLeft: def.effect.roundsLeft,
      };
      effectSummary = `All rents ×${def.effect.factor} for ${def.effect.roundsLeft} rounds`;
      break;
    }

    case 'freezeRandomTile': {
      const ownedIndices = activePlayers.flatMap((p) => getPlayerOwnedTiles(state, p.id));
      if (ownedIndices.length > 0) {
        const pick = pickOneSeeded(ownedIndices, state.rng);
        state.rng = pick.nextSeed;
        chaos.frozenTile = { tileIndex: pick.item, roundsLeft: def.effect.roundsLeft };
        const tName = map.tiles[pick.item]?.name ?? `Tile #${pick.item}`;
        effectSummary = `${tName} rent frozen at ₹0 for ${def.effect.roundsLeft} rounds`;
      } else {
        payFromBank(state, player.id, 50, 'Portal Glitch Compensation', 'event', events);
        effectSummary = `No owned properties yet — compensated +${map.currency}50`;
      }
      break;
    }

    case 'collectEach': {
      let totalCollected = 0;
      for (const other of activePlayers) {
        if (other.id === player.id) continue;
        const payAmt = Math.min(other.cash, def.effect.amount);
        if (payAmt > 0) {
          transferCash(state, other.id, player.id, payAmt, def.title, 'event', events);
          totalCollected += payAmt;
        }
      }
      effectSummary = `Collected +${map.currency}${totalCollected} across campus`;
      break;
    }

    case 'payEach': {
      if (tryShieldBlock(`₹${def.effect.amount} treat`)) {
        return { triggered: true, enteredDebt: false };
      }
      let totalPaid = 0;
      for (const other of activePlayers) {
        if (other.id === player.id) continue;
        if (player.cash >= def.effect.amount) {
          transferCash(state, player.id, other.id, def.effect.amount, def.title, 'event', events);
          totalPaid += def.effect.amount;
        }
      }
      effectSummary = `Shared ${map.currency}${totalPaid} with friends`;
      break;
    }

    case 'moveRelative': {
      const from = player.position;
      const to = (from + def.effect.steps + map.tileCount) % map.tileCount;
      const path: number[] = [];
      let cur = from;
      let passedStart = false;
      while (cur !== to) {
        cur = (cur + 1) % map.tileCount;
        path.push(cur);
        if (cur === 0) passedStart = true;
      }
      player.position = to;
      events.push({
        type: 'TokenMoved',
        playerId: player.id,
        from,
        to,
        path: path.length > 0 ? path : [to],
        teleport: false,
        passedStart,
      });
      if (passedStart) {
        payFromBank(state, player.id, state.config.houseRules.salary, 'Passed Main Gate Check-In', 'salary', events);
      }
      effectSummary = `Dashed +${def.effect.steps} spaces to ${map.tiles[to]?.name ?? to}`;
      break;
    }

    case 'moveToTile': {
      const from = player.position;
      const to = ((def.effect.tileIndex % map.tileCount) + map.tileCount) % map.tileCount;
      player.position = to;
      events.push({
        type: 'TokenMoved',
        playerId: player.id,
        from,
        to,
        path: [to],
        teleport: true,
        passedStart: false,
      });
      effectSummary = `Ended up at ${map.tiles[to]?.name ?? to}!`;
      break;
    }

    case 'doubleTrouble': {
      recordNotification(
        state,
        def,
        player.id,
        'Brace yourself — applying 2 back-to-back Chaos Events!',
        events
      );
      const first = triggerKmitChaosEvent(
        state,
        player.id,
        { allowMovement: false, depth: depth + 1, returnPhase },
        events
      );
      const second = first.enteredDebt
        ? { triggered: false, enteredDebt: true, forcedPhase: 'DEBT' as const }
        : triggerKmitChaosEvent(
            state,
            player.id,
            { allowMovement: false, depth: depth + 1, returnPhase },
            events
          );
      return {
        triggered: true,
        enteredDebt: first.enteredDebt || second.enteredDebt,
        forcedPhase: second.forcedPhase ?? first.forcedPhase,
      };
    }
  }

  recordNotification(state, def, player.id, effectSummary, events);
  return { triggered: true, enteredDebt, forcedPhase };
}
