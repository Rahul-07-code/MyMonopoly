import { getMap, getPlayer } from '../engine/selectors';
import type { Action, Difficulty, GameState } from '../engine/types';
import { getBotProfile } from './profiles';
import { computeCashReserve, evaluatePropertyValue } from './valuation';

/**
 * FR-BOT-04: Bot auction bidding up to cap = value * auctionShare and <= cash - reserve.
 */
export function decideBotAuction(
  state: GameState,
  playerId: string,
  difficulty: Difficulty
): { action: Action; reason: string } | null {
  const auction = state.pending.auction;
  if (!auction || state.turn.phase !== 'AUCTION') return null;
  if (auction.passedPlayers.includes(playerId)) return null;
  if (auction.highestBidder === playerId) return null;

  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return null;

  const profile = getBotProfile(difficulty);
  const evalRes = evaluatePropertyValue(state, playerId, auction.tileIndex, difficulty);
  const reserve = computeCashReserve(state, playerId, difficulty);
  const share = evalRes.completesSet ? profile.auctionSetCompletionShare : profile.auctionShare;
  const valuationCap = Math.floor(evalRes.value * share);

  // FR-BOT-02: Never spend below reserve except to complete a set valued >= 1.5x
  const canBreakReserve = evalRes.completesSet && evalRes.weight >= 1.5;
  const cashLimit = canBreakReserve ? player.cash : Math.max(0, player.cash - reserve);
  const maxBid = Math.min(valuationCap, cashLimit);

  const nextBid = auction.highestBidder ? auction.highestBid + auction.minIncrement : 10;
  const map = getMap(state);
  const tile = map.tiles[auction.tileIndex];

  if (nextBid <= maxBid && nextBid <= player.cash) {
    return {
      action: { type: 'BID', player: playerId, amount: nextBid },
      reason: `Bidding ${map.currency}${nextBid} for ${tile.name} (cap ${map.currency}${maxBid})`,
    };
  }

  return {
    action: { type: 'PASS_BID', player: playerId },
    reason: `Passing on ${tile.name} (exceeds cap ${map.currency}${maxBid})`,
  };
}
