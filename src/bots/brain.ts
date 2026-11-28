import { JAIL_FINE } from '../data/constants';
import { chooseAutoLiquidationAction } from '../engine/debt';
import { nextFloat } from '../engine/rng';
import {
  canFastTravel,
  canUnmortgage,
  getActivePlayers,
  getMap,
  getPlayer,
  getPlayerOwnedTiles,
  getUnmortgageCost,
  ownsFullGroup,
} from '../engine/selectors';
import type { Action, Difficulty, GameState } from '../engine/types';
import { decideBotAuction } from './auction';
import { getBotProfile } from './profiles';
import { buildHardBotTradeProposal, decideBotTradeResponse } from './trading';
import { chooseBestBuildTile, computeCashReserve, evaluatePropertyValue } from './valuation';

export interface BotDecision {
  action: Action;
  reason: string;
}

function decideBotHack(state: GameState, playerId: string, difficulty: Difficulty): BotDecision {
  const choice = state.pending.hackChoice;
  const player = getPlayer(state, playerId);
  if (!choice || !player) return { action: { type: 'DECLINE_HACK' }, reason: 'No hack available' };

  const reserve = computeCashReserve(state, playerId, difficulty);
  if (choice.fee > 0 && player.cash - choice.fee < reserve) {
    return { action: { type: 'DECLINE_HACK' }, reason: 'Skipping hack to preserve cash reserve' };
  }

  const map = getMap(state);
  const rivals = getActivePlayers(state).filter(
    (p) => p.id !== playerId && getPlayerOwnedTiles(state, p.id).length > 0
  );
  if (rivals.length === 0) {
    return { action: { type: 'DECLINE_HACK' }, reason: 'No rivals own properties to hack' };
  }

  // Easy picks random rival and mode (FR-MAP-11)
  if (difficulty === 'easy') {
    const r1 = nextFloat(state.rng ^ 71);
    const r2 = nextFloat(r1.nextSeed);
    const target = rivals[Math.floor(r1.value * rivals.length)];
    const mode: 'freeze' | 'siphon' = r2.value < 0.5 ? 'freeze' : 'siphon';
    const owned = getPlayerOwnedTiles(state, target.id);
    const firstTile = map.tiles[owned[0]];
    const scope = firstTile?.group ?? owned[0];
    return {
      action: { type: 'HACK', target: target.id, mode, scope },
      reason: `Hacking ${target.name} with ${mode}`,
    };
  }

  // Medium & Hard pick rival with highest expected rent; Freeze developed group, Siphon otherwise
  let bestTarget = rivals[0];
  let bestScore = -1;
  let bestFreezeGroup: string | null = null;

  for (const r of rivals) {
    let score = 0;
    let topGroup: string | null = null;
    let topGroupLevels = 0;

    for (const grp of map.groups) {
      if (ownsFullGroup(state, r.id, grp.id)) {
        const levels = grp.tileIndices.reduce((s, i) => {
          const lv = state.tiles[i]?.level ?? 0;
          return s + (lv === 5 ? 0 : lv); // Skyscrapers immune to Freeze
        }, 0);
        if (levels > topGroupLevels) {
          topGroupLevels = levels;
          topGroup = grp.id;
        }
      }
    }

    for (const idx of getPlayerOwnedTiles(state, r.id)) {
      const lv = state.tiles[idx]?.level ?? 0;
      score += (map.tiles[idx]?.price ?? 0) * (1 + lv * 1.2);
    }

    if (score > bestScore) {
      bestScore = score;
      bestTarget = r;
      bestFreezeGroup = topGroupLevels > 0 ? topGroup : null;
    }
  }

  if (bestFreezeGroup) {
    return {
      action: { type: 'HACK', target: bestTarget.id, mode: 'freeze', scope: bestFreezeGroup },
      reason: `Freezing ${bestTarget.name}'s developed group ${bestFreezeGroup}`,
    };
  }

  return {
    action: { type: 'HACK', target: bestTarget.id, mode: 'siphon', scope: bestTarget.id },
    reason: `Siphoning 30% of ${bestTarget.name}'s next rent`,
  };
}

export function decideBotAction(
  state: GameState,
  playerId: string,
  difficulty: Difficulty
): BotDecision | null {
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return null;
  if (state.turn.phase === 'GAME_OVER') return null;

  // 1. Debt liquidation (FR-DBT-04)
  if (state.turn.phase === 'DEBT' && state.pending.debt?.debtor === playerId) {
    const act = chooseAutoLiquidationAction(state, playerId);
    return { action: act, reason: `Liquidating debt (${act.type})` };
  }

  // 2. Auction bidding (FR-AUC-04)
  if (state.turn.phase === 'AUCTION') {
    return decideBotAuction(state, playerId, difficulty);
  }

  // 3. Incoming turn-independent trade response (FR-BOT-05/06)
  const pendingBotTrade = state.activeTrades?.find(
    (t) => t.to === playerId && t.status === 'pending'
  );
  if (pendingBotTrade) {
    return decideBotTradeResponse(state, playerId, difficulty, pendingBotTrade);
  }

  // FR-BOT-09: Never act outside own turn except auctions, trade responses, and debt
  if (state.turn.player !== playerId) return null;

  // 4. Card Choice
  if (state.turn.phase === 'CARD_CHOICE' && state.pending.cardChoice?.playerId === playerId) {
    const opts = state.pending.cardChoice.options;
    if (state.pending.cardChoice.kind === 'freeLevel') {
      // Pick highest tier tile
      const sorted = [...opts].sort((a, b) => (getMap(state).tiles[b]?.price ?? 0) - (getMap(state).tiles[a]?.price ?? 0));
      return {
        action: { type: 'CHOOSE_CARD_OPTION', tileIndex: sorted[0] },
        reason: `Free upgrade on ${getMap(state).tiles[sorted[0]]?.name}`,
      };
    }
    // Island hopping: prefer unowned property or safe tile
    const map = getMap(state);
    let bestOpt = opts[0];
    let bestScore = -9999;
    for (const idx of opts) {
      const tile = map.tiles[idx];
      const owned = state.tiles[idx];
      let s = 0;
      if (tile.kind === 'property' && owned && !owned.owner && player.cash >= (tile.price ?? 0)) s = 200;
      else if (tile.kind === 'freeParking' || tile.kind === 'start') s = 120;
      else if (owned && owned.owner && owned.owner !== playerId && !owned.mortgaged) s = -200 - owned.level * 100;
      else if (tile.kind === 'tax' || tile.kind === 'goToJail') s = -300;
      if (s > bestScore) {
        bestScore = s;
        bestOpt = idx;
      }
    }
    return {
      action: { type: 'CHOOSE_CARD_OPTION', tileIndex: bestOpt },
      reason: `Island hopping to ${map.tiles[bestOpt]?.name}`,
    };
  }

  // 5. Map 3 Hack Node choice
  if (state.turn.phase === 'HACK_CHOICE' && state.pending.hackChoice?.playerId === playerId) {
    return decideBotHack(state, playerId, difficulty);
  }

  const profile = getBotProfile(difficulty);
  const reserve = computeCashReserve(state, playerId, difficulty);
  const map = getMap(state);

  // 6. AWAIT_ROLL: Jail strategy (FR-BOT-08) & Map 2 Fast-Travel
  if (state.turn.phase === 'AWAIT_ROLL') {
    if (player.jail.in) {
      const gooj = player.cards.find((c) => c.kind === 'gooj');
      if (difficulty === 'easy') {
        if (player.cash >= JAIL_FINE) {
          return { action: { type: 'PAY_JAIL' }, reason: 'Paying fine to leave detention immediately' };
        }
      } else if (difficulty === 'medium') {
        if (gooj) return { action: { type: 'USE_CARD', cardId: gooj.id }, reason: 'Using Get Out of Jail Free card' };
        if (player.cash >= JAIL_FINE + 100) {
          return { action: { type: 'PAY_JAIL' }, reason: 'Paying fine to resume expansion' };
        }
      } else {
        // Hard: leave early while sets are unowned (first 20 rounds), stay inside when rivals developed sets
        const rivalDeveloped = Object.values(state.tiles).some(
          (t) => t.owner && t.owner !== playerId && t.level >= 2
        );
        if (state.turn.round <= 20 || !rivalDeveloped) {
          if (gooj) return { action: { type: 'USE_CARD', cardId: gooj.id }, reason: 'Exiting detention early with card' };
          if (player.cash >= JAIL_FINE + reserve) {
            return { action: { type: 'PAY_JAIL' }, reason: 'Paying fine to claim unowned properties early' };
          }
        }
      }
      return { action: { type: 'ROLL' }, reason: 'Rolling for doubles in detention' };
    }

    // Map 2 Fast-Travel if standing on hub and another hub is unowned & affordable
    const ft = canFastTravel(state, playerId);
    if (ft.ok && difficulty !== 'easy') {
      const unownedHub = ft.destinations.find(
        (idx) => state.tiles[idx]?.owner === null && player.cash >= 250 + reserve
      );
      if (unownedHub !== undefined) {
        return {
          action: { type: 'FAST_TRAVEL', to: unownedHub },
          reason: `Fast-Traveling to unowned hub ${map.tiles[unownedHub].name}`,
        };
      }
    }

    return { action: { type: 'ROLL' }, reason: 'Rolling dice' };
  }

  // 7. AWAIT_BUY_DECISION
  if (state.turn.phase === 'AWAIT_BUY_DECISION') {
    const tile = map.tiles[player.position];
    const price = tile?.price ?? 0;
    if (player.cash < price) {
      return { action: { type: 'DECLINE' }, reason: `Cannot afford ${tile.name}` };
    }

    const evalRes = evaluatePropertyValue(state, playerId, tile.index, difficulty);
    const minCashAfter =
      profile.buyMinCashAfter === 'dynamic' ? reserve : profile.buyMinCashAfter;
    const canBreakReserve = evalRes.completesSet && evalRes.weight >= 1.5;

    let wantBuy =
      player.cash - price >= minCashAfter || (canBreakReserve && player.cash >= price);

    // Random mistake chance (Easy 15%, Med 5%, Hard 0%)
    if (profile.mistakeChance > 0) {
      const mRoll = nextFloat(state.rng ^ (state.turn.turnNumber * 17)).value;
      if (mRoll < profile.mistakeChance) {
        wantBuy = !wantBuy;
      }
    }

    if (wantBuy) {
      return {
        action: { type: 'BUY' },
        reason: `Buying ${tile.name} (valued at ${map.currency}${evalRes.value})`,
      };
    }
    return {
      action: { type: 'DECLINE' },
      reason: `Declining ${tile.name} to keep cash reserve`,
    };
  }

  // 8. POST_ACTION: Unmortgage, Build, Hard Trade Proposal, then End Turn
  if (state.turn.phase === 'POST_ACTION') {
    // Unmortgage if cash comfortably exceeds reserve
    for (const idx of getPlayerOwnedTiles(state, playerId)) {
      if (state.tiles[idx]?.mortgaged) {
        const cost = getUnmortgageCost(map.tiles[idx]);
        if (player.cash - cost >= reserve + 100 && canUnmortgage(state, playerId, idx).ok) {
          return {
            action: { type: 'UNMORTGAGE', tile: idx },
            reason: `Unmortgaging ${map.tiles[idx].name}`,
          };
        }
      }
    }

    // Build if eligible
    const buildChoice = chooseBestBuildTile(state, playerId, difficulty);
    if (buildChoice) {
      return {
        action: { type: 'BUILD', tile: buildChoice.tileIndex },
        reason: buildChoice.reason,
      };
    }

    // Hard bot fair trade proposal (at most 1 every 3 rounds)
    if (profile.proposesTrades && state.turn.round >= 4) {
      const tradeProposal = buildHardBotTradeProposal(state, playerId);
      if (tradeProposal) {
        return tradeProposal;
      }
    }

    return { action: { type: 'END_TURN' }, reason: 'Ending turn' };
  }

  return null;
}
