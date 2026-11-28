import { SUPPLY_LIMITED, SUPPLY_UNLIMITED } from '../data/constants';
import { getDeckCardIdsForMap } from '../data/decks';
import { getMapById } from '../data/maps';
import { passBid, placeBid, resolveAuction } from './auction';
import { chooseAutoLiquidationAction, declareBankruptcyAction, payDebtAction } from './debt';
import { payJailFineAction, useGoojCardAction } from './jail';
import { addLog } from './ledger';
import { rollTwoDice, shuffleSeeded } from './rng';
import { getPlayer } from './selectors';
import {
  buildStructureAction,
  buyTileAction,
  declineTileAction,
  endTurnAction,
  executeHackAction,
  fastTravelAction,
  leaveGameAction,
  mortgageTileAction,
  movePlayerAndResolve,
  rollAction,
  sellStructureAction,
  unmortgageTileAction,
} from './rules';
import { cancelTrade, proposeTrade, respondTrade } from './trade';
import type { Action, ActionResult, GameEvent, GameState, MatchConfig, OwnedTile, PlayerState } from './types';

function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

export function createInitialState(config: MatchConfig): GameState {
  const map = getMapById(config.mapId);
  let rng = config.seed | 0 || 12345;

  const filledSlots = config.slots.filter((s) => s.kind !== 'empty');
  let orderedSlots = [...filledSlots];
  let initialTurnRolls: Record<string, number> | undefined;

  if (config.turnOrder === 'highestRoll') {
    initialTurnRolls = {};
    const scored = orderedSlots.map((slot) => {
      const r = rollTwoDice(rng);
      rng = r.nextSeed;
      const sum = r.dice[0] + r.dice[1];
      initialTurnRolls![slot.id] = sum;
      return { slot, sum };
    });
    scored.sort((a, b) => b.sum - a.sum);
    orderedSlots = scored.map((s) => s.slot);
  } else {
    const sh = shuffleSeeded(orderedSlots, rng);
    rng = sh.nextSeed;
    orderedSlots = sh.items;
  }

  const players: PlayerState[] = orderedSlots.map((slot, idx) => ({
    id: slot.id,
    index: idx,
    name: slot.name.trim().slice(0, 12) || `Player ${idx + 1}`,
    kind: slot.kind === 'bot' ? 'bot' : 'human',
    difficulty: slot.kind === 'bot' ? slot.difficulty : undefined,
    takenOverByBot: false,
    consecutiveTimeouts: 0,
    token: slot.token,
    color: slot.color,
    cash: config.houseRules.startingCash,
    position: 0,
    jail: { in: false, tries: 0 },
    cards: [],
    bankrupt: false,
    usedFastTravelThisTurn: false,
    stats: {
      rentCollected: 0,
      rentPaid: 0,
      turnsTaken: 0,
      bankruptciesCaused: 0,
    },
  }));

  const tiles: Record<number, OwnedTile> = {};
  for (const t of map.tiles) {
    if (t.kind === 'property' || t.kind === 'transport' || t.kind === 'utility') {
      tiles[t.index] = { owner: null, level: 0, mortgaged: false };
    }
  }

  const chanceRaw = getDeckCardIdsForMap(config.mapId, 'chance');
  const chestRaw = getDeckCardIdsForMap(config.mapId, 'chest');
  const shChance = shuffleSeeded(chanceRaw, rng);
  rng = shChance.nextSeed;
  const shChest = shuffleSeeded(chestRaw, rng);
  rng = shChest.nextSeed;

  const supply = config.houseRules.limitedSupply
    ? { ...SUPPLY_LIMITED }
    : { ...SUPPLY_UNLIMITED };

  const state: GameState = {
    version: 1,
    map: config.mapId,
    config: structuredClone(config),
    players,
    tiles,
    turn: {
      player: players[0]?.id ?? 'p1',
      phase: 'AWAIT_ROLL',
      doubles: 0,
      round: 1,
      turnNumber: 1,
      lastRoll: null,
      rolledThisTurn: false,
      extraRollPending: false,
    },
    pending: {},
    queuedTrades: [],
    activeTrades: [],
    tradeHistory: [],
    tradeSeq: 0,
    pool: 0,
    decks: {
      chance: shChance.items,
      chest: shChest.items,
      chanceDiscard: [],
      chestDiscard: [],
    },
    modifiers: [],
    zoneLandings: {},
    supply,
    rng,
    log: [],
    nextLogId: 1,
    lastOwnershipChangeRound: 1,
    lastBotTradeRound: {},
    winnerId: null,
    winReason: null,
    initialTurnRolls,
  };

  addLog(state, 'BANK', 'ALL', 0, 'system', `Match started on ${map.name} with ${players.length} players.`);
  return state;
}

function handleTimeout(state: GameState, events: GameEvent[]): void {
  const activePlayer = getPlayer(state, state.turn.player);
  if (activePlayer && activePlayer.kind === 'human' && !activePlayer.takenOverByBot) {
    activePlayer.consecutiveTimeouts += 1;
    if (activePlayer.consecutiveTimeouts >= 3) {
      activePlayer.takenOverByBot = true;
      activePlayer.difficulty = 'easy';
      addLog(
        state,
        activePlayer.id,
        'BANK',
        0,
        'system',
        `${activePlayer.name} timed out 3 times — Easy Bot took over control.`
      );
    }
  }

  switch (state.turn.phase) {
    case 'AWAIT_ROLL':
      rollAction(state, events);
      break;
    case 'AWAIT_BUY_DECISION':
      declineTileAction(state, events);
      break;
    case 'AUCTION':
      resolveAuction(state, events);
      break;
    case 'POST_ACTION':
      endTurnAction(state, events);
      break;
    case 'TRADE_RESPONSE':
      if (state.pending.trade) {
        const ret = state.pending.trade.returnPhase ?? 'POST_ACTION';
        delete state.pending.trade;
        state.turn.phase = ret;
      }
      break;
    case 'HACK_CHOICE':
      if (state.pending.hackChoice) {
        const ret = state.pending.hackChoice.returnPhase;
        delete state.pending.hackChoice;
        state.turn.phase = ret;
      }
      break;
    case 'CARD_CHOICE':
      if (state.pending.cardChoice) {
        const choice = state.pending.cardChoice;
        const firstOpt = choice.options[0];
        delete state.pending.cardChoice;
        if (choice.kind === 'freeLevel') {
          buildStructureAction(state, choice.playerId, firstOpt, true, events);
          state.turn.phase = choice.returnPhase;
        } else {
          movePlayerAndResolve(state, choice.playerId, firstOpt, { collectSalary: true }, events);
        }
      }
      break;
    case 'DEBT':
      if (state.pending.debt) {
        // Run bot liquidation until settled or bankrupt (FR-UI-08)
        let guard = 0;
        while (state.turn.phase === 'DEBT' && state.pending.debt && guard < 120) {
          guard++;
          const next = chooseAutoLiquidationAction(state, state.pending.debt.debtor);
          if (next.type === 'SELL') sellStructureAction(state, state.pending.debt.debtor, next.tile, events);
          else if (next.type === 'MORTGAGE') mortgageTileAction(state, state.pending.debt.debtor, next.tile, events);
          else if (next.type === 'PAY_DEBT') payDebtAction(state, events);
          else declareBankruptcyAction(state, undefined, events);
        }
      }
      break;
    default:
      break;
  }
}

export function applyAction(prevState: GameState, action: Action): ActionResult {
  if (prevState.turn.phase === 'GAME_OVER') {
    return { state: prevState, events: [{ type: 'Error', message: 'Match has already ended.' }] };
  }

  const state = cloneState(prevState);
  const events: GameEvent[] = [];

  // Reset consecutive timeout counter on voluntary human action
  if (action.type !== 'TIMEOUT' && action.type !== 'TAKE_BACK_CONTROL') {
    const active = getPlayer(state, state.turn.player);
    if (active && active.kind === 'human' && !active.takenOverByBot) {
      active.consecutiveTimeouts = 0;
    }
  }

  const fail = (message: string): ActionResult => ({
    state: prevState,
    events: [{ type: 'Error', message }],
  });

  const advanceIfActivePlayerBankrupt = (): void => {
    if (state.turn.phase === 'POST_ACTION') {
      const active = getPlayer(state, state.turn.player);
      if (active?.bankrupt) {
        state.turn.extraRollPending = false;
        endTurnAction(state, events);
      }
    }
  };

  switch (action.type) {
    case 'ROLL': {
      const res = rollAction(state, events);
      return res.ok ? { state, events } : fail(res.error ?? 'Roll failed.');
    }
    case 'BUY': {
      const res = buyTileAction(state, events);
      return res.ok ? { state, events } : fail(res.error ?? 'Buy failed.');
    }
    case 'DECLINE': {
      const res = declineTileAction(state, events);
      return res.ok ? { state, events } : fail(res.error ?? 'Decline failed.');
    }
    case 'END_TURN': {
      const res = endTurnAction(state, events);
      return res.ok ? { state, events } : fail(res.error ?? 'End turn failed.');
    }
    case 'BID': {
      const res = placeBid(state, action.player, action.amount, events);
      if (!res.ok) return fail(res.error ?? 'Bid rejected.');
      advanceIfActivePlayerBankrupt();
      return { state, events };
    }
    case 'PASS_BID': {
      const res = passBid(state, action.player, events);
      if (!res.ok) return fail(res.error ?? 'Pass rejected.');
      advanceIfActivePlayerBankrupt();
      return { state, events };
    }
    case 'RESOLVE_AUCTION': {
      if (state.turn.phase !== 'AUCTION') return fail('No active auction.');
      resolveAuction(state, events);
      advanceIfActivePlayerBankrupt();
      return { state, events };
    }
    case 'BUILD': {
      if (!['AWAIT_ROLL', 'POST_ACTION'].includes(state.turn.phase)) {
        return fail('Can only build before rolling or after resolving a tile.');
      }
      const res = buildStructureAction(state, state.turn.player, action.tile, false, events);
      return res.ok ? { state, events } : fail(res.error ?? 'Build failed.');
    }
    case 'SELL': {
      const actor = state.turn.phase === 'DEBT' && state.pending.debt ? state.pending.debt.debtor : state.turn.player;
      if (!['AWAIT_ROLL', 'POST_ACTION', 'DEBT'].includes(state.turn.phase)) {
        return fail('Cannot sell structures in this phase.');
      }
      const res = sellStructureAction(state, actor, action.tile, events);
      return res.ok ? { state, events } : fail(res.error ?? 'Sell failed.');
    }
    case 'MORTGAGE': {
      const defaultActor =
        state.turn.phase === 'DEBT' && state.pending.debt ? state.pending.debt.debtor : state.turn.player;
      const actor = action.playerId ?? defaultActor;
      if (state.turn.phase === 'AUCTION' || state.turn.phase === 'GAME_OVER') {
        return fail('Cannot mortgage during an active auction or completed match.');
      }
      if (state.turn.phase === 'DEBT' && state.pending.debt && actor !== state.pending.debt.debtor) {
        return fail('Wait for debt resolution to finish.');
      }
      const res = mortgageTileAction(state, actor, action.tile, events);
      return res.ok ? { state, events } : fail(res.error ?? 'Mortgage failed.');
    }
    case 'UNMORTGAGE': {
      const actor = action.playerId ?? state.turn.player;
      if (state.turn.phase === 'AUCTION' || state.turn.phase === 'GAME_OVER') {
        return fail('Cannot unmortgage during an active auction or completed match.');
      }
      if (state.turn.phase === 'DEBT' && state.pending.debt?.debtor === actor) {
        return fail('Cannot unmortgage properties while resolving an active debt.');
      }
      const res = unmortgageTileAction(state, actor, action.tile, events);
      return res.ok ? { state, events } : fail(res.error ?? 'Unmortgage failed.');
    }
    case 'PROPOSE_TRADE': {
      const res = proposeTrade(state, action.offer, events);
      return res.ok ? { state, events } : fail(res.error ?? 'Trade proposal rejected.');
    }
    case 'RESPOND_TRADE': {
      const res = respondTrade(
        state,
        {
          tradeId: action.tradeId,
          expectedVersion: action.expectedVersion,
          actorId: action.actorId,
          accept: action.accept,
          unmortgageTiles: action.unmortgageTiles,
          counter: action.counter,
        },
        events
      );
      return res.ok ? { state, events } : fail(res.error ?? 'Trade response failed.');
    }
    case 'CANCEL_TRADE': {
      const res = cancelTrade(state, { tradeId: action.tradeId, actorId: action.actorId }, events);
      return res.ok ? { state, events } : fail(res.error ?? 'Trade cancel failed.');
    }
    case 'PAY_JAIL': {
      const res = payJailFineAction(state, state.turn.player, events);
      return res.ok ? { state, events } : fail(res.error ?? 'Cannot pay detention fine.');
    }
    case 'USE_CARD': {
      const res = useGoojCardAction(state, state.turn.player, action.cardId, events);
      return res.ok ? { state, events } : fail(res.error ?? 'Cannot use card.');
    }
    case 'FAST_TRAVEL': {
      const res = fastTravelAction(state, action.to, events);
      return res.ok ? { state, events } : fail(res.error ?? 'Fast-Travel failed.');
    }
    case 'HACK': {
      const res = executeHackAction(state, action.target, action.mode, action.scope, events);
      return res.ok ? { state, events } : fail(res.error ?? 'Hack failed.');
    }
    case 'DECLINE_HACK': {
      if (!state.pending.hackChoice || state.turn.phase !== 'HACK_CHOICE') {
        return fail('No hack prompt active.');
      }
      const ret = state.pending.hackChoice.returnPhase;
      delete state.pending.hackChoice;
      state.turn.phase = ret;
      return { state, events };
    }
    case 'CHOOSE_CARD_OPTION': {
      const choice = state.pending.cardChoice;
      if (!choice || state.turn.phase !== 'CARD_CHOICE') {
        return fail('No card choice pending.');
      }
      if (!choice.options.includes(action.tileIndex)) {
        return fail('Invalid choice option.');
      }
      delete state.pending.cardChoice;
      if (choice.kind === 'freeLevel') {
        buildStructureAction(state, choice.playerId, action.tileIndex, true, events);
        state.turn.phase = choice.returnPhase;
      } else {
        movePlayerAndResolve(state, choice.playerId, action.tileIndex, { collectSalary: true }, events);
      }
      return { state, events };
    }
    case 'PAY_DEBT': {
      const res = payDebtAction(state, events);
      if (!res.ok) return fail(res.error ?? 'Cannot settle debt.');
      if (res.pendingMoveSteps && res.debtorId) {
        const debtor = getPlayer(state, res.debtorId);
        if (debtor && !debtor.bankrupt) {
          const map = getMapById(state.map);
          const target = (debtor.position + res.pendingMoveSteps) % map.tileCount;
          movePlayerAndResolve(state, res.debtorId, target, { collectSalary: true }, events);
        }
      }
      return { state, events };
    }
    case 'BANKRUPT': {
      const res = declareBankruptcyAction(state, action.unmortgageTiles, events);
      if (!res.ok) return fail(res.error ?? 'Bankruptcy failed.');
      advanceIfActivePlayerBankrupt();
      return { state, events };
    }
    case 'TIMEOUT': {
      handleTimeout(state, events);
      advanceIfActivePlayerBankrupt();
      return { state, events };
    }
    case 'TAKE_BACK_CONTROL': {
      const p = getPlayer(state, action.playerId);
      if (!p || p.kind !== 'human') return fail('Only human players can reclaim control.');
      p.takenOverByBot = false;
      p.consecutiveTimeouts = 0;
      addLog(state, p.id, 'BANK', 0, 'system', `${p.name} took back manual control.`);
      return { state, events };
    }
    case 'LEAVE_GAME': {
      const res = leaveGameAction(state, action.playerId, events);
      return res.ok ? { state, events } : fail(res.error ?? 'Could not leave match.');
    }
    default:
      return fail('Unknown action.');
  }
}

/**
 * Authoritative multiplayer permission validator:
 * Ensures a connected player cannot execute actions outside their turn or
 * impersonate another player.
 */
export function validateMultiplayerAction(
  state: GameState,
  action: Action,
  senderPlayerId: string
): { ok: boolean; error?: string } {
  if (state.turn.phase === 'GAME_OVER') {
    return { ok: false, error: 'Match has already ended.' };
  }
  const sender = getPlayer(state, senderPlayerId);
  if (!sender || sender.bankrupt) {
    return { ok: false, error: 'Inactive or bankrupt players cannot act.' };
  }

  switch (action.type) {
    case 'ROLL':
    case 'BUY':
    case 'DECLINE':
    case 'END_TURN':
    case 'BUILD':
    case 'PAY_JAIL':
    case 'USE_CARD':
    case 'FAST_TRAVEL':
    case 'CHOOSE_CARD_OPTION':
    case 'HACK':
    case 'DECLINE_HACK': {
      if (state.turn.player !== senderPlayerId) {
        return { ok: false, error: 'You cannot act outside your turn.' };
      }
      return { ok: true };
    }
    case 'SELL':
    case 'MORTGAGE':
    case 'UNMORTGAGE': {
      if (state.turn.phase === 'DEBT' && state.pending.debt) {
        if (state.pending.debt.debtor !== senderPlayerId) {
          return { ok: false, error: 'Wait for debt resolution to finish.' };
        }
        return { ok: true };
      }
      if (state.turn.player !== senderPlayerId) {
        return { ok: false, error: 'You cannot manage properties outside your turn.' };
      }
      if ('playerId' in action && action.playerId && action.playerId !== senderPlayerId) {
        return { ok: false, error: 'Cannot manage another player’s property.' };
      }
      return { ok: true };
    }
    case 'PAY_DEBT':
    case 'BANKRUPT': {
      if (state.turn.phase !== 'DEBT' || state.pending.debt?.debtor !== senderPlayerId) {
        return { ok: false, error: 'Only the debtor can settle or declare bankruptcy.' };
      }
      return { ok: true };
    }
    case 'BID':
    case 'PASS_BID': {
      if (state.turn.phase !== 'AUCTION') {
        return { ok: false, error: 'No active auction.' };
      }
      if (action.player !== senderPlayerId) {
        return { ok: false, error: 'Cannot bid on behalf of another player.' };
      }
      return { ok: true };
    }
    case 'PROPOSE_TRADE': {
      if (action.offer.from !== senderPlayerId) {
        return { ok: false, error: 'Cannot propose a trade as another player.' };
      }
      return { ok: true };
    }
    case 'RESPOND_TRADE': {
      const trades = state.activeTrades ?? [];
      const targetTrade = action.tradeId
        ? trades.find((t) => t.id === action.tradeId && t.status === 'pending')
        : trades.find((t) => t.to === senderPlayerId && t.status === 'pending');
      if (!targetTrade || targetTrade.to !== senderPlayerId) {
        return { ok: false, error: 'Only the trade recipient can respond to this offer.' };
      }
      if (action.actorId && action.actorId !== senderPlayerId) {
        return { ok: false, error: 'Actor ID must match your player seat.' };
      }
      if (action.counter && action.counter.from !== senderPlayerId) {
        return { ok: false, error: 'Counter-offer sender must match your player ID.' };
      }
      return { ok: true };
    }
    case 'CANCEL_TRADE': {
      const trades = state.activeTrades ?? [];
      const targetTrade = action.tradeId
        ? trades.find((t) => t.id === action.tradeId && t.status === 'pending')
        : trades.find((t) => t.from === senderPlayerId && t.status === 'pending');
      if (!targetTrade || targetTrade.from !== senderPlayerId) {
        return { ok: false, error: 'Only the trade proposer can cancel this offer.' };
      }
      return { ok: true };
    }
    case 'TAKE_BACK_CONTROL': {
      if (action.playerId !== senderPlayerId) {
        return { ok: false, error: 'Cannot reclaim another player’s seat.' };
      }
      return { ok: true };
    }
    case 'LEAVE_GAME': {
      if (action.playerId !== senderPlayerId) {
        return { ok: false, error: 'Cannot forfeit on behalf of another player.' };
      }
      return { ok: true };
    }
    case 'TIMEOUT':
    case 'RESOLVE_AUCTION':
      return { ok: false, error: 'Timers and timeouts are controlled authoritatively by the server.' };
    default:
      return { ok: false, error: 'Unknown action.' };
  }
}
