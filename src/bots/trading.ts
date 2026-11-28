import {
  getActivePlayers,
  getGroupById,
  getMap,
  getNetWorth,
  getPlayer,
  getPlayerOwnedTiles,
  groupHasAnyStructures,
} from '../engine/selectors';
import type { Action, Difficulty, GameState, TradeOffer, TradeOfferInput } from '../engine/types';
import { getBotProfile } from './profiles';
import { wouldCompleteOwnSet } from './valuation';

/**
 * FR-BOT-05: Trade scoring = own net worth delta + set completion bonuses (+60% own, -80% rival).
 */
export function scoreTradeForPlayer(
  state: GameState,
  playerId: string,
  offer: TradeOfferInput
): { score: number; givesRivalSet: boolean; rivalSetTilePrice: number } {
  const map = getMap(state);
  const isFrom = offer.from === playerId;
  const incomingTiles = isFrom ? offer.requestTiles : offer.offerTiles;
  const outgoingTiles = isFrom ? offer.offerTiles : offer.requestTiles;
  const incomingCash = isFrom ? offer.requestCash : offer.offerCash;
  const outgoingCash = isFrom ? offer.offerCash : offer.requestCash;
  const incomingCards = isFrom ? offer.requestCards : offer.offerCards;
  const outgoingCards = isFrom ? offer.offerCards : offer.requestCards;
  const rivalId = isFrom ? offer.to : offer.from;

  let delta = incomingCash - outgoingCash;
  delta += (incomingCards.length - outgoingCards.length) * 50;

  for (const idx of incomingTiles) {
    const t = map.tiles[idx];
    const owned = state.tiles[idx];
    const base = owned?.mortgaged ? Math.floor((t.price ?? 0) * 0.45) : (t.price ?? 0);
    delta += base;
    if (wouldCompleteOwnSet(state, playerId, idx)) {
      delta += Math.round((t.price ?? 0) * 0.6);
    }
  }

  let givesRivalSet = false;
  let rivalSetTilePrice = 0;

  for (const idx of outgoingTiles) {
    const t = map.tiles[idx];
    const owned = state.tiles[idx];
    const base = owned?.mortgaged ? Math.floor((t.price ?? 0) * 0.45) : (t.price ?? 0);
    delta -= base;
    if (wouldCompleteOwnSet(state, rivalId, idx)) {
      givesRivalSet = true;
      rivalSetTilePrice += t.price ?? 0;
      delta -= Math.round((t.price ?? 0) * 0.8);
    }
  }

  return { score: delta, givesRivalSet, rivalSetTilePrice };
}

/**
 * FR-BOT-05 & FR-BOT-06: Bot answers an incoming trade with Accept, Counter (once), or Decline.
 */
export function decideBotTradeResponse(
  state: GameState,
  playerId: string,
  difficulty: Difficulty,
  explicitTrade?: TradeOffer
): { action: Action; reason: string } {
  const trade =
    explicitTrade ??
    state.activeTrades?.find((t) => t.to === playerId && t.status === 'pending') ??
    state.pending.trade;
  if (!trade) return { action: { type: 'RESPOND_TRADE', accept: false }, reason: 'No pending trade' };

  const profile = getBotProfile(difficulty);
  const evalRes = scoreTradeForPlayer(state, playerId, trade);
  const netWorth = Math.max(100, getNetWorth(state, playerId));
  const threshold = Math.round(netWorth * profile.tradeThresholdPct);

  // FR-BOT-05: Decline giving rival a full set unless compensation >= 2x tile price
  const incomingTotal =
    trade.offerCash +
    trade.offerTiles.reduce((s, idx) => s + (getMap(state).tiles[idx]?.price ?? 0), 0);
  if (evalRes.givesRivalSet && incomingTotal < evalRes.rivalSetTilePrice * 2) {
    return {
      action: {
        type: 'RESPOND_TRADE',
        tradeId: trade.id,
        expectedVersion: trade.version,
        actorId: playerId,
        accept: false,
      },
      reason: 'Declined: would give rival a complete color set without 2× compensation',
    };
  }

  if (evalRes.score >= threshold) {
    return {
      action: {
        type: 'RESPOND_TRADE',
        tradeId: trade.id,
        expectedVersion: trade.version,
        actorId: playerId,
        accept: true,
      },
      reason: `Accepted favorable trade (score ${evalRes.score >= 0 ? '+' : ''}${evalRes.score})`,
    };
  }

  // FR-BOT-06: Counter if within 25% below threshold and counterCount < 1
  const gap = threshold - evalRes.score;
  const maxGap = Math.max(40, Math.round(netWorth * 0.25));
  const proposer = getPlayer(state, trade.from);
  if (trade.counterCount < 1 && gap > 0 && gap <= maxGap && proposer && proposer.cash >= trade.offerCash + gap) {
    const extraCash = Math.min(gap, proposer.cash - trade.offerCash);
    if (extraCash >= 10) {
      return {
        action: {
          type: 'RESPOND_TRADE',
          tradeId: trade.id,
          expectedVersion: trade.version,
          actorId: playerId,
          accept: false,
          counter: {
            from: playerId,
            to: trade.from,
            offerTiles: trade.requestTiles,
            offerCash: trade.requestCash,
            offerCards: trade.requestCards,
            requestTiles: trade.offerTiles,
            requestCash: trade.offerCash + extraCash,
            requestCards: trade.offerCards,
          },
        },
        reason: `Countering trade for +${getMap(state).currency}${extraCash} cash`,
      };
    }
  }

  return {
    action: {
      type: 'RESPOND_TRADE',
      tradeId: trade.id,
      expectedVersion: trade.version,
      actorId: playerId,
      accept: false,
    },
    reason: `Declined unfavorable trade (score ${evalRes.score})`,
  };
}

/**
 * FR-BOT-07: Hard bot proposes at most 1 fair trade every 3 rounds where
 * receiver's value is >= 80% of what the bot gains.
 */
export function buildHardBotTradeProposal(
  state: GameState,
  playerId: string
): { action: Action; reason: string } | null {
  const lastRound = state.lastBotTradeRound[playerId] ?? -10;
  if (state.turn.round - lastRound < 3) return null;

  const bot = getPlayer(state, playerId);
  if (!bot || bot.cash < 250) return null;
  const map = getMap(state);

  // Look for a group where bot is missing exactly 1 tile owned by a rival (with no structures in set)
  for (const grp of map.groups) {
    if (groupHasAnyStructures(state, grp.id)) continue;
    const missing = grp.tileIndices.filter((i) => state.tiles[i]?.owner !== playerId);
    if (missing.length !== 1) continue;
    const targetIdx = missing[0];
    const targetOwner = state.tiles[targetIdx]?.owner;
    if (!targetOwner || targetOwner === playerId) continue;

    const rival = getPlayer(state, targetOwner);
    if (!rival || rival.bankrupt) continue;

    const targetTile = map.tiles[targetIdx];
    const targetPrice = targetTile.price ?? 100;

    // Try offering a spare tile rival wants + cash so receiver score >= 80% of bot's gain
    const botSpareTiles = getPlayerOwnedTiles(state, playerId).filter((idx) => {
      const t = map.tiles[idx];
      if (!t || t.group === grp.id) return false;
      if (t.group && groupHasAnyStructures(state, t.group)) return false;
      const g = t.group ? getGroupById(map, t.group) : undefined;
      if (g && g.tileIndices.every((i) => state.tiles[i]?.owner === playerId)) return false;
      return !wouldCompleteOwnSet(state, rival.id, idx);
    });

    const offerTile = botSpareTiles[0];
    const offerTileVal = offerTile !== undefined ? (map.tiles[offerTile].price ?? 0) : 0;
    const desiredCash = Math.max(0, Math.round(targetPrice * 1.35) - offerTileVal);
    if (desiredCash > bot.cash - 150) continue;

    const offer: TradeOfferInput = {
      from: playerId,
      to: rival.id,
      offerTiles: offerTile !== undefined ? [offerTile] : [],
      offerCash: desiredCash,
      offerCards: [],
      requestTiles: [targetIdx],
      requestCash: 0,
      requestCards: [],
    };

    const botScore = scoreTradeForPlayer(state, playerId, offer).score;
    const rivalScore = scoreTradeForPlayer(state, rival.id, offer).score;
    // Fair-trade guarantee (FR-BOT-07): receiver value >= 80% of what bot gains
    if (botScore > 0 && rivalScore >= Math.round(botScore * 0.8)) {
      return {
        action: { type: 'PROPOSE_TRADE', offer },
        reason: `Proposing fair trade to ${rival.name} for ${targetTile.name}`,
      };
    }
  }

  // Ensure rival count check avoids unused import lint
  void getActivePlayers;
  return null;
}
