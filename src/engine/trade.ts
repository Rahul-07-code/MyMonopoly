import { addLog, payToBank, transferCash } from './ledger';
import {
  getMap,
  getMortgageTransferFee,
  getPlayer,
  getUnmortgageCost,
  groupHasAnyStructures,
} from './selectors';
import type { GameEvent, GameState, TradeOffer, TradeOfferInput } from './types';

function ensureTradeArrays(state: GameState): void {
  if (!Array.isArray(state.activeTrades)) state.activeTrades = [];
  if (!Array.isArray(state.tradeHistory)) state.tradeHistory = [];
  if (typeof state.tradeSeq !== 'number') state.tradeSeq = 0;
}

export function validateTradeOffer(
  state: GameState,
  offer: TradeOfferInput
): { ok: boolean; error?: string } {
  const from = getPlayer(state, offer.from);
  const to = getPlayer(state, offer.to);
  if (!from || !to || from.bankrupt || to.bankrupt) {
    return { ok: false, error: 'Both trade participants must be active.' };
  }
  if (
    state.turn.phase === 'DEBT' &&
    state.pending.debt &&
    (state.pending.debt.debtor === offer.from || state.pending.debt.debtor === offer.to)
  ) {
    return { ok: false, error: 'Asset transfers are locked while resolving an active debt.' };
  }
  if (offer.from === offer.to) {
    return { ok: false, error: 'Cannot trade with yourself.' };
  }

  const hasOfferSide =
    offer.offerTiles.length > 0 || offer.offerCash > 0 || offer.offerCards.length > 0;
  const hasRequestSide =
    offer.requestTiles.length > 0 || offer.requestCash > 0 || offer.requestCards.length > 0;
  if (!hasOfferSide && !hasRequestSide) {
    return { ok: false, error: 'Empty-for-empty trades are not allowed.' };
  }

  if (
    offer.offerCash < 0 ||
    offer.requestCash < 0 ||
    !Number.isInteger(offer.offerCash) ||
    !Number.isInteger(offer.requestCash)
  ) {
    return { ok: false, error: 'Trade cash must be a non-negative integer.' };
  }
  if (offer.offerCash > from.cash) {
    return { ok: false, error: `${from.name} does not have enough cash.` };
  }
  if (offer.requestCash > to.cash) {
    return { ok: false, error: `${to.name} does not have enough cash.` };
  }

  const map = getMap(state);
  const checkTiles = (tiles: number[], ownerId: string, label: string): string | null => {
    const seen = new Set<number>();
    for (const idx of tiles) {
      if (seen.has(idx)) return `Duplicate tile in ${label}.`;
      seen.add(idx);
      const owned = state.tiles[idx];
      const tile = map.tiles[idx];
      if (!tile || !owned || owned.owner !== ownerId) {
        return `${label} contains an unowned tile.`;
      }
      if (tile.group && groupHasAnyStructures(state, tile.group)) {
        return `${tile.name} cannot be traded until all structures in its color set are sold.`;
      }
    }
    return null;
  };

  const err1 = checkTiles(offer.offerTiles, offer.from, 'offer');
  if (err1) return { ok: false, error: err1 };
  const err2 = checkTiles(offer.requestTiles, offer.to, 'request');
  if (err2) return { ok: false, error: err2 };

  for (const cardId of offer.offerCards) {
    if (!from.cards.some((c) => c.id === cardId && c.kind === 'gooj')) {
      return { ok: false, error: 'Offered card is not a tradable Get Out of Jail Free card.' };
    }
  }
  for (const cardId of offer.requestCards) {
    if (!to.cards.some((c) => c.id === cardId && c.kind === 'gooj')) {
      return { ok: false, error: 'Requested card is not a tradable Get Out of Jail Free card.' };
    }
  }

  return { ok: true };
}

/**
 * Proposes a turn-independent trade offer immediately into `state.activeTrades`
 * without altering `state.turn.player` or `state.turn.phase`.
 */
export function proposeTrade(
  state: GameState,
  rawOffer: TradeOfferInput,
  events: GameEvent[]
): { ok: boolean; error?: string; tradeId?: string } {
  ensureTradeArrays(state);
  if (state.turn.phase === 'GAME_OVER') {
    return { ok: false, error: 'Cannot propose a trade after the match has ended.' };
  }

  const valid = validateTradeOffer(state, rawOffer);
  if (!valid.ok) return valid;

  state.tradeSeq += 1;
  const offer: TradeOffer = {
    ...rawOffer,
    id: `trade_${state.turn.turnNumber}_${state.tradeSeq}`,
    version: 1,
    counterCount: 0,
    status: 'pending',
    createdSeq: state.tradeSeq,
    createdRound: state.turn.round,
    createdTurn: state.turn.turnNumber,
  };

  state.activeTrades.push(offer);
  const from = getPlayer(state, offer.from)!;
  const to = getPlayer(state, offer.to)!;

  events.push({ type: 'TradeProposed', tradeId: offer.id, from: offer.from, to: offer.to });
  addLog(state, offer.from, offer.to, 0, 'trade', `${from.name} sent a trade offer to ${to.name}.`);
  return { ok: true, tradeId: offer.id };
}

function findPendingTrade(
  state: GameState,
  tradeId?: string,
  expectedRecipient?: string
): TradeOffer | undefined {
  ensureTradeArrays(state);
  if (tradeId) {
    return state.activeTrades.find((t) => t.id === tradeId && t.status === 'pending');
  }
  if (expectedRecipient) {
    return state.activeTrades.find((t) => t.to === expectedRecipient && t.status === 'pending');
  }
  return state.activeTrades.find((t) => t.status === 'pending');
}

function moveTradeToHistory(
  state: GameState,
  trade: TradeOffer,
  status: 'accepted' | 'rejected' | 'cancelled' | 'expired',
  reason?: string
): void {
  ensureTradeArrays(state);
  state.activeTrades = state.activeTrades.filter((t) => t.id !== trade.id);
  state.tradeSeq += 1;
  state.tradeHistory = [
    {
      ...trade,
      status,
      resolvedSeq: state.tradeSeq,
      reason,
    },
    ...state.tradeHistory,
  ].slice(0, 60);
}

/**
 * Automatically expires any pending trades whose participants lost ownership,
 * built structures, went bankrupt, or dropped below offered/requested cash.
 */
export function expireInvalidActiveTrades(state: GameState, events: GameEvent[]): void {
  ensureTradeArrays(state);
  const stillValid: TradeOffer[] = [];
  for (const tr of state.activeTrades) {
    const check = validateTradeOffer(state, tr);
    if (check.ok) {
      stillValid.push(tr);
    } else {
      state.tradeSeq += 1;
      const expired: TradeOffer = {
        ...tr,
        status: 'expired',
        resolvedSeq: state.tradeSeq,
        reason: check.error ?? 'Conditions changed',
      };
      state.tradeHistory = [expired, ...state.tradeHistory].slice(0, 60);
      events.push({
        type: 'TradeCancelled',
        tradeId: tr.id,
        from: tr.from,
        to: tr.to,
        reason: expired.reason,
      });
    }
  }
  state.activeTrades = stillValid;
}

export function expireTradesForPlayer(
  state: GameState,
  playerId: string,
  reason: string,
  events: GameEvent[]
): void {
  ensureTradeArrays(state);
  const remaining: TradeOffer[] = [];
  for (const tr of state.activeTrades) {
    if (tr.from === playerId || tr.to === playerId) {
      state.tradeSeq += 1;
      const ended: TradeOffer = {
        ...tr,
        status: 'expired',
        resolvedSeq: state.tradeSeq,
        reason,
      };
      state.tradeHistory = [ended, ...state.tradeHistory].slice(0, 60);
      events.push({ type: 'TradeCancelled', tradeId: tr.id, from: tr.from, to: tr.to, reason });
    } else {
      remaining.push(tr);
    }
  }
  state.activeTrades = remaining;
  state.queuedTrades = state.queuedTrades.filter((tr) => tr.from !== playerId && tr.to !== playerId);
}

/**
 * Answers a pending trade offer (Accept, Reject, or Counter) at ANY point in time
 * completely independent of whose turn it is.
 */
export function respondTrade(
  state: GameState,
  opts: {
    tradeId?: string;
    expectedVersion?: number;
    actorId?: string;
    accept: boolean;
    unmortgageTiles?: number[];
    counter?: TradeOfferInput;
  },
  events: GameEvent[]
): { ok: boolean; error?: string } {
  ensureTradeArrays(state);
  const trade = findPendingTrade(state, opts.tradeId, opts.actorId);
  if (!trade) {
    return { ok: false, error: 'This trade offer is no longer pending (it may have expired, been cancelled, or already resolved).' };
  }
  if (opts.expectedVersion !== undefined && trade.version !== opts.expectedVersion) {
    return { ok: false, error: 'Trade offer changed before your response arrived. Review the latest terms.' };
  }
  if (opts.actorId && trade.to !== opts.actorId) {
    return { ok: false, error: 'Only the trade recipient can respond to this offer.' };
  }

  // 1. Counter-offer (updates terms & swaps from/to without interrupting turn)
  if (opts.counter) {
    if (trade.counterCount >= 2) {
      return { ok: false, error: 'Maximum counter-offers reached (2).' };
    }
    const valid = validateTradeOffer(state, opts.counter);
    if (!valid.ok) return valid;

    const idx = state.activeTrades.findIndex((t) => t.id === trade.id);
    if (idx === -1) return { ok: false, error: 'Trade offer no longer active.' };

    state.activeTrades[idx] = {
      ...trade,
      ...opts.counter,
      id: trade.id,
      version: trade.version + 1,
      counterCount: trade.counterCount + 1,
      status: 'pending',
    };

    const from = getPlayer(state, opts.counter.from)!;
    const to = getPlayer(state, opts.counter.to)!;
    events.push({ type: 'TradeCountered', tradeId: trade.id, from: opts.counter.from, to: opts.counter.to });
    addLog(state, opts.counter.from, opts.counter.to, 0, 'trade', `${from.name} sent a counter-offer to ${to.name}.`);
    return { ok: true };
  }

  // 2. Reject offer
  if (!opts.accept) {
    const to = getPlayer(state, trade.to);
    const from = getPlayer(state, trade.from);
    moveTradeToHistory(state, trade, 'rejected', 'Declined by recipient');
    events.push({ type: 'TradeDeclined', tradeId: trade.id, from: trade.from, to: trade.to });
    addLog(state, trade.to, trade.from, 0, 'trade', `${to?.name ?? trade.to} declined ${from?.name ?? trade.from}'s trade.`);
    return { ok: true };
  }

  // 3. Atomic re-validation at acceptance time
  const valid = validateTradeOffer(state, trade);
  if (!valid.ok) {
    return { ok: false, error: `Trade cannot be completed: ${valid.error}` };
  }

  const from = getPlayer(state, trade.from)!;
  const to = getPlayer(state, trade.to)!;
  const map = getMap(state);
  const unmortgageSet = new Set(opts.unmortgageTiles ?? []);

  let feeForTo = 0;
  for (const idx of trade.offerTiles) {
    if (state.tiles[idx]?.mortgaged) {
      const tile = map.tiles[idx];
      feeForTo += unmortgageSet.has(idx) ? getUnmortgageCost(tile) : getMortgageTransferFee(tile);
    }
  }
  let feeForFrom = 0;
  for (const idx of trade.requestTiles) {
    if (state.tiles[idx]?.mortgaged) {
      const tile = map.tiles[idx];
      feeForFrom += unmortgageSet.has(idx) ? getUnmortgageCost(tile) : getMortgageTransferFee(tile);
    }
  }

  const fromCashAfter = from.cash - trade.offerCash + trade.requestCash - feeForFrom;
  const toCashAfter = to.cash - trade.requestCash + trade.offerCash - feeForTo;

  if (fromCashAfter < 0) {
    return { ok: false, error: `${from.name} cannot afford the mortgaged property transfer fee (${map.currency}${feeForFrom}).` };
  }
  if (toCashAfter < 0) {
    return { ok: false, error: `${to.name} cannot afford the mortgaged property transfer fee (${map.currency}${feeForTo}).` };
  }

  // Atomic transfers (cash, fees, properties, cards)
  if (trade.offerCash > 0) {
    transferCash(state, from.id, to.id, trade.offerCash, 'Trade cash', 'trade', events);
  }
  if (trade.requestCash > 0) {
    transferCash(state, to.id, from.id, trade.requestCash, 'Trade cash', 'trade', events);
  }
  if (feeForTo > 0) {
    payToBank(state, to.id, feeForTo, 'Mortgaged property trade fee', 'mortgage', events, false);
  }
  if (feeForFrom > 0) {
    payToBank(state, from.id, feeForFrom, 'Mortgaged property trade fee', 'mortgage', events, false);
  }

  for (const idx of trade.offerTiles) {
    const owned = state.tiles[idx]!;
    owned.owner = to.id;
    if (owned.mortgaged && unmortgageSet.has(idx)) {
      owned.mortgaged = false;
      events.push({ type: 'MortgageChanged', playerId: to.id, tileIndex: idx, mortgaged: false });
    }
  }
  for (const idx of trade.requestTiles) {
    const owned = state.tiles[idx]!;
    owned.owner = from.id;
    if (owned.mortgaged && unmortgageSet.has(idx)) {
      owned.mortgaged = false;
      events.push({ type: 'MortgageChanged', playerId: from.id, tileIndex: idx, mortgaged: false });
    }
  }

  for (const cardId of trade.offerCards) {
    const i = from.cards.findIndex((c) => c.id === cardId);
    if (i !== -1) {
      const [card] = from.cards.splice(i, 1);
      to.cards.push(card);
    }
  }
  for (const cardId of trade.requestCards) {
    const i = to.cards.findIndex((c) => c.id === cardId);
    if (i !== -1) {
      const [card] = to.cards.splice(i, 1);
      from.cards.push(card);
    }
  }

  if (trade.offerTiles.length > 0 || trade.requestTiles.length > 0) {
    state.lastOwnershipChangeRound = state.turn.round;
  }

  moveTradeToHistory(state, trade, 'accepted');
  events.push({ type: 'TradeCompleted', tradeId: trade.id, from: from.id, to: to.id });
  addLog(state, from.id, to.id, 0, 'trade', `${from.name} and ${to.name} completed a trade.`);

  // Automatically expire any other pending offers invalidated by this trade
  expireInvalidActiveTrades(state, events);
  return { ok: true };
}

export function cancelTrade(
  state: GameState,
  opts: { tradeId?: string; actorId?: string },
  events: GameEvent[]
): { ok: boolean; error?: string } {
  ensureTradeArrays(state);
  const trade = opts.tradeId
    ? state.activeTrades.find((t) => t.id === opts.tradeId && t.status === 'pending')
    : opts.actorId
      ? state.activeTrades.find((t) => t.from === opts.actorId && t.status === 'pending')
      : state.activeTrades.find((t) => t.status === 'pending');

  if (!trade) {
    return { ok: false, error: 'No matching pending trade to cancel.' };
  }
  if (opts.actorId && trade.from !== opts.actorId) {
    return { ok: false, error: 'Only the sender can cancel this trade offer.' };
  }

  const from = getPlayer(state, trade.from);
  moveTradeToHistory(state, trade, 'cancelled', 'Cancelled by sender');
  events.push({ type: 'TradeCancelled', tradeId: trade.id, from: trade.from, to: trade.to, reason: 'Cancelled by sender' });
  addLog(state, trade.from, trade.to, 0, 'trade', `${from?.name ?? trade.from} cancelled a pending trade offer.`);
  return { ok: true };
}
