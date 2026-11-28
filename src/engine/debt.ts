import { getTierBuildCost } from '../data/tiers';
import { startAuction } from './auction';
import { addLog, payFromBank, payToBank, transferCash } from './ledger';
import { expireTradesForPlayer } from './trade';
import {
  canMortgage,
  canSell,
  getActivePlayers,
  getMap,
  getMortgageTransferFee,
  getNetWorth,
  getPlayer,
  getPlayerOwnedTiles,
  getSuggestedLiquidation,
  getUnmortgageCost,
} from './selectors';
import type { GameEvent, GameState } from './types';

export function payDebtAction(
  state: GameState,
  events: GameEvent[]
): { ok: boolean; error?: string; pendingMoveSteps?: number; debtorId?: string } {
  const debt = state.pending.debt;
  if (!debt || state.turn.phase !== 'DEBT') {
    return { ok: false, error: 'No active debt to settle.' };
  }
  const debtor = getPlayer(state, debt.debtor);
  if (!debtor || debtor.bankrupt) return { ok: false, error: 'Debtor is inactive.' };
  if (debtor.cash < debt.amount) {
    return { ok: false, error: `Need ${debt.amount - debtor.cash} more to settle this debt.` };
  }

  if (debt.multiCreditors && debt.multiCreditors.length > 0) {
    for (const c of debt.multiCreditors) {
      const target = getPlayer(state, c.playerId);
      if (target && !target.bankrupt) {
        transferCash(state, debtor.id, c.playerId, c.amount, debt.reason, 'card', events);
      }
    }
  } else if (debt.creditor === 'BANK') {
    payToBank(state, debtor.id, debt.amount, debt.reason, 'tax', events, true);
  } else {
    transferCash(state, debtor.id, debt.creditor, debt.amount, debt.reason, 'rent', events);
  }

  const returnPhase = debt.returnPhase;
  const pendingMoveSteps = debt.pendingMoveSteps;
  delete state.pending.debt;
  state.turn.phase = returnPhase;
  return { ok: true, pendingMoveSteps, debtorId: debtor.id };
}

export function declareBankruptcyAction(
  state: GameState,
  unmortgageTiles: number[] | undefined,
  events: GameEvent[]
): { ok: boolean; error?: string } {
  const debt = state.pending.debt;
  if (!debt || state.turn.phase !== 'DEBT') {
    return { ok: false, error: 'Bankruptcy can only be declared while in debt.' };
  }
  const debtor = getPlayer(state, debt.debtor);
  if (!debtor || debtor.bankrupt) return { ok: false, error: 'Debtor is already bankrupt.' };

  const map = getMap(state);
  const ownedIndices = getPlayerOwnedTiles(state, debtor.id);

  // First liquidate all structures back to Bank so supply stays conserved
  for (const idx of ownedIndices) {
    const owned = state.tiles[idx];
    const tile = map.tiles[idx];
    if (owned && owned.level > 0 && tile?.tier) {
      const levels = owned.level;
      if (levels === 5) {
        state.supply.hotels += 1;
      } else {
        state.supply.houses += levels;
      }
      const refund = levels * Math.floor(getTierBuildCost(tile.tier) / 2);
      owned.level = 0;
      events.push({ type: 'StructureChanged', playerId: debtor.id, tileIndex: idx, oldLevel: levels, newLevel: 0 });
      if (debt.creditor !== 'BANK') {
        payFromBank(state, debtor.id, refund, `Liquidated structures on ${tile.name}`, 'build', events);
      }
    }
  }

  const unmortgageSet = new Set(unmortgageTiles ?? []);
  const tilesToAuction: number[] = [];

  if (debt.creditor === 'BANK') {
    // Bank takes remaining cash, returns cards to discard, clears properties for sequential auction
    if (debtor.cash > 0) {
      payToBank(state, debtor.id, debtor.cash, 'Bankruptcy estate to Bank', 'system', events, false);
    }
    for (const card of debtor.cards) {
      if (card.deck === 'chance') state.decks.chanceDiscard.push(card.id);
      else state.decks.chestDiscard.push(card.id);
    }
    debtor.cards = [];

    for (const idx of ownedIndices) {
      state.tiles[idx] = { owner: null, level: 0, mortgaged: false };
      tilesToAuction.push(idx);
    }
  } else {
    const creditor = getPlayer(state, debt.creditor);
    if (creditor && !creditor.bankrupt) {
      creditor.stats.bankruptciesCaused += 1;
      if (debtor.cash > 0) {
        transferCash(state, debtor.id, creditor.id, debtor.cash, 'Bankruptcy cash transfer', 'rent', events);
      }
      // Transfer cards
      for (const card of debtor.cards) {
        creditor.cards.push(card);
      }
      debtor.cards = [];

      // Transfer properties; mortgaged properties charge creditor 10% fee or full unmortgage (FR-DBT-03)
      let totalMortgageFees = 0;
      for (const idx of ownedIndices) {
        const owned = state.tiles[idx]!;
        const tile = map.tiles[idx];
        owned.owner = creditor.id;
        if (owned.mortgaged) {
          if (unmortgageSet.has(idx) && creditor.cash >= totalMortgageFees + getUnmortgageCost(tile)) {
            totalMortgageFees += getUnmortgageCost(tile);
            owned.mortgaged = false;
            events.push({ type: 'MortgageChanged', playerId: creditor.id, tileIndex: idx, mortgaged: false });
          } else {
            totalMortgageFees += getMortgageTransferFee(tile);
          }
        }
      }
      if (totalMortgageFees > 0) {
        const payable = Math.min(creditor.cash, totalMortgageFees);
        if (payable > 0) {
          payToBank(state, creditor.id, payable, 'Inherited mortgaged property transfer fees', 'mortgage', events, false);
        }
      }
    }
  }

  debtor.cash = 0;
  debtor.bankrupt = true;
  debtor.jail = { in: false, tries: 0 };
  state.lastOwnershipChangeRound = state.turn.round;
  delete state.pending.debt;

  // Remove modifiers created by or targeting the bankrupt player
  state.modifiers = state.modifiers.filter((m) => {
    if (m.kind === 'hack_freeze' || m.kind === 'hack_siphon') {
      return m.hackerId !== debtor.id && m.targetId !== debtor.id;
    }
    return true;
  });

  events.push({ type: 'PlayerBankrupt', playerId: debtor.id, creditor: debt.creditor });
  addLog(state, debtor.id, debt.creditor, 0, 'system', `${debtor.name} declared bankruptcy!`);
  expireTradesForPlayer(state, debtor.id, `${debtor.name} declared bankruptcy`, events);

  // Check if only 1 player remains -> GAME_OVER
  const remaining = getActivePlayers(state);
  if (remaining.length <= 1) {
    const winner = remaining[0];
    state.winnerId = winner ? winner.id : null;
    state.winReason = 'last_standing';
    state.turn.phase = 'GAME_OVER';
    if (winner) {
      events.push({ type: 'GameWon', winnerId: winner.id, reason: 'Last tycoon standing' });
      addLog(state, 'BANK', winner.id, 0, 'system', `${winner.name} wins the match!`);
    }
    return { ok: true };
  }

  // If bankrupt to Bank and auctions are enabled, auction cleared properties sequentially
  if (debt.creditor === 'BANK' && tilesToAuction.length > 0 && state.config.houseRules.auctions) {
    const [first, ...rest] = tilesToAuction;
    startAuction(state, first, 'POST_ACTION', events, rest);
    return { ok: true };
  }

  state.turn.phase = 'POST_ACTION';
  state.turn.extraRollPending = false;
  return { ok: true };
}

/**
 * Automatic debt liquidation step used by Bots (FR-DBT-04) and Timeout expiry (FR-UI-08).
 * Returns next action to execute: sell, mortgage, payDebt, or bankrupt.
 */
export function chooseAutoLiquidationAction(
  state: GameState,
  playerId: string
): { type: 'SELL'; tile: number } | { type: 'MORTGAGE'; tile: number } | { type: 'PAY_DEBT' } | { type: 'BANKRUPT' } {
  const debt = state.pending.debt;
  const player = getPlayer(state, playerId);
  if (!debt || !player || debt.debtor !== playerId) return { type: 'BANKRUPT' };
  if (player.cash >= debt.amount) return { type: 'PAY_DEBT' };

  const suggestions = getSuggestedLiquidation(state, playerId);
  for (const s of suggestions) {
    if (s.kind === 'sell' && canSell(state, playerId, s.tileIndex).ok) {
      return { type: 'SELL', tile: s.tileIndex };
    }
    if (s.kind === 'mortgage' && canMortgage(state, playerId, s.tileIndex).ok) {
      return { type: 'MORTGAGE', tile: s.tileIndex };
    }
  }
  return { type: 'BANKRUPT' };
}

export function resolveWinnerByNetWorth(
  state: GameState,
  reason: 'round_limit' | 'stalemate',
  events: GameEvent[]
): void {
  const active = getActivePlayers(state);
  active.sort((a, b) => getNetWorth(state, b.id) - getNetWorth(state, a.id));
  const winner = active[0];
  state.winnerId = winner ? winner.id : null;
  state.winReason = reason;
  state.turn.phase = 'GAME_OVER';
  if (winner) {
    const label = reason === 'round_limit' ? 'Round limit reached — highest net worth' : 'Stalemate guard — highest net worth';
    events.push({ type: 'GameWon', winnerId: winner.id, reason: label });
    addLog(state, 'BANK', winner.id, 0, 'system', `${winner.name} wins (${label})!`);
  }
}
