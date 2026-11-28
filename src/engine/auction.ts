import { addLog, payToBank } from './ledger';
import { getMapMechanics } from './mechanics';
import { getActivePlayers, getMap, getPlayer } from './selectors';
import type { GameEvent, GameState, Phase } from './types';

export function startAuction(
  state: GameState,
  tileIndex: number,
  returnPhase: Phase,
  events: GameEvent[],
  remainingQueue?: number[]
): void {
  const active = getActivePlayers(state).map((p) => p.id);
  if (active.length === 0) {
    state.turn.phase = returnPhase;
    return;
  }
  state.pending.auction = {
    tileIndex,
    highestBid: 0,
    highestBidder: null,
    passedPlayers: [],
    activeBidders: active,
    minIncrement: 10,
    returnPhase,
    remainingQueue,
  };
  state.turn.phase = 'AUCTION';
  const map = getMap(state);
  const tile = map.tiles[tileIndex];
  events.push({ type: 'AuctionStarted', tileIndex });
  addLog(state, 'BANK', 'ALL', 0, 'auction', `Auction started for ${tile.name}!`);
}

export function placeBid(
  state: GameState,
  playerId: string,
  amount: number,
  events: GameEvent[]
): { ok: boolean; error?: string } {
  const auction = state.pending.auction;
  if (!auction || state.turn.phase !== 'AUCTION') {
    return { ok: false, error: 'No active auction.' };
  }
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return { ok: false, error: 'Inactive player.' };
  if (!auction.activeBidders.includes(playerId)) {
    return { ok: false, error: 'Player is not in this auction.' };
  }
  if (auction.passedPlayers.includes(playerId)) {
    return { ok: false, error: 'You already passed in this auction.' };
  }
  const minRequired = auction.highestBidder ? auction.highestBid + 1 : 10;
  if (!Number.isInteger(amount) || amount < minRequired) {
    return { ok: false, error: `Bid must be at least ${minRequired}.` };
  }
  if (amount > player.cash) {
    return { ok: false, error: 'Bid cannot exceed your available cash.' };
  }
  if (auction.highestBidder === playerId) {
    return { ok: false, error: 'You are already the highest bidder.' };
  }

  auction.highestBid = amount;
  auction.highestBidder = playerId;
  const map = getMap(state);
  events.push({ type: 'AuctionBid', playerId, amount });
  addLog(state, playerId, 'BANK', 0, 'auction', `${player.name} bid ${map.currency}${amount}.`);

  // If all other players already passed, resolve immediately
  const remaining = auction.activeBidders.filter((id) => !auction.passedPlayers.includes(id));
  if (remaining.length <= 1) {
    resolveAuction(state, events);
  }
  return { ok: true };
}

export function passBid(
  state: GameState,
  playerId: string,
  events: GameEvent[]
): { ok: boolean; error?: string } {
  const auction = state.pending.auction;
  if (!auction || state.turn.phase !== 'AUCTION') {
    return { ok: false, error: 'No active auction.' };
  }
  if (!auction.activeBidders.includes(playerId)) {
    return { ok: false, error: 'Player is not in this auction.' };
  }
  if (auction.passedPlayers.includes(playerId)) {
    return { ok: false, error: 'Player already passed.' };
  }
  if (auction.highestBidder === playerId) {
    return { ok: false, error: 'Highest bidder cannot pass.' };
  }
  auction.passedPlayers.push(playerId);

  const remaining = auction.activeBidders.filter((id) => !auction.passedPlayers.includes(id));
  if (remaining.length === 0 || (remaining.length === 1 && auction.highestBidder === remaining[0])) {
    resolveAuction(state, events);
  }
  return { ok: true };
}

export function resolveAuction(state: GameState, events: GameEvent[]): void {
  const auction = state.pending.auction;
  if (!auction) return;
  const map = getMap(state);
  const tile = map.tiles[auction.tileIndex];

  if (auction.highestBidder && auction.highestBid > 0) {
    const winner = getPlayer(state, auction.highestBidder);
    if (winner && !winner.bankrupt && winner.cash >= auction.highestBid) {
      payToBank(state, winner.id, auction.highestBid, `Won auction for ${tile.name}`, 'auction', events, false);
      state.tiles[auction.tileIndex] = { owner: winner.id, level: 0, mortgaged: false };
      state.lastOwnershipChangeRound = state.turn.round;
      events.push({ type: 'TileBought', playerId: winner.id, tileIndex: auction.tileIndex, price: auction.highestBid });
      events.push({
        type: 'AuctionEnded',
        tileIndex: auction.tileIndex,
        winnerId: winner.id,
        price: auction.highestBid,
      });
      const mechanics = getMapMechanics(map.mechanics);
      mechanics.onBuy?.({ state, playerId: winner.id, tile, events });
    } else {
      events.push({ type: 'AuctionEnded', tileIndex: auction.tileIndex, winnerId: null, price: 0 });
    }
  } else {
    events.push({ type: 'AuctionEnded', tileIndex: auction.tileIndex, winnerId: null, price: 0 });
    addLog(state, 'BANK', 'ALL', 0, 'auction', `No bids for ${tile.name}; it remains unowned.`);
  }

  const nextQueue = auction.remainingQueue ? [...auction.remainingQueue] : [];
  const returnPhase = auction.returnPhase;
  delete state.pending.auction;

  if (nextQueue.length > 0) {
    const nextTile = nextQueue.shift()!;
    startAuction(state, nextTile, returnPhase, events, nextQueue);
  } else {
    state.turn.phase = returnPhase;
  }
}
