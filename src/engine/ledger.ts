import { getMap, getPlayer } from './selectors';
import type { GameEvent, GameState, LogCategory, Phase } from './types';

const MAX_LOG_ENTRIES = 500;

export function addLog(
  state: GameState,
  from: string,
  to: string,
  amount: number,
  category: LogCategory,
  message: string
): void {
  state.log.push({
    id: state.nextLogId++,
    round: state.turn.round,
    turn: state.turn.turnNumber,
    from,
    to,
    amount,
    category,
    message,
  });
  if (state.log.length > MAX_LOG_ENTRIES) {
    state.log.splice(0, state.log.length - MAX_LOG_ENTRIES);
  }
}

export function payFromBank(
  state: GameState,
  playerId: string,
  amount: number,
  reason: string,
  category: LogCategory,
  events: GameEvent[]
): void {
  if (amount <= 0) return;
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return;
  const map = getMap(state);
  player.cash += amount;
  events.push({ type: 'MoneyMoved', from: 'BANK', to: playerId, amount, reason, category });
  addLog(state, 'BANK', playerId, amount, category, `${player.name} received ${map.currency}${amount} (${reason}).`);
}

export function payToBank(
  state: GameState,
  playerId: string,
  amount: number,
  reason: string,
  category: LogCategory,
  events: GameEvent[],
  goesToPool = false
): boolean {
  if (amount <= 0) return true;
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return false;
  if (player.cash < amount) return false;
  const map = getMap(state);
  player.cash -= amount;
  if (goesToPool && state.config.houseRules.freeParkingJackpot) {
    state.pool += amount;
  }
  events.push({ type: 'MoneyMoved', from: playerId, to: 'BANK', amount, reason, category });
  addLog(state, playerId, 'BANK', amount, category, `${player.name} paid ${map.currency}${amount} (${reason}).`);
  return true;
}

export function transferCash(
  state: GameState,
  fromId: string,
  toId: string,
  amount: number,
  reason: string,
  category: LogCategory,
  events: GameEvent[]
): boolean {
  if (amount <= 0) return true;
  const from = getPlayer(state, fromId);
  const to = getPlayer(state, toId);
  if (!from || !to || from.bankrupt || to.bankrupt) return false;
  if (from.cash < amount) return false;
  const map = getMap(state);
  from.cash -= amount;
  to.cash += amount;
  if (category === 'rent') {
    from.stats.rentPaid += amount;
    to.stats.rentCollected += amount;
  }
  events.push({ type: 'MoneyMoved', from: fromId, to: toId, amount, reason, category });
  addLog(state, fromId, toId, amount, category, `${from.name} paid ${to.name} ${map.currency}${amount} (${reason}).`);
  return true;
}

export function chargeOrEnterDebt(
  state: GameState,
  debtorId: string,
  creditor: string | 'BANK',
  amount: number,
  reason: string,
  category: LogCategory,
  returnPhase: Phase,
  events: GameEvent[],
  goesToPool = false
): boolean {
  if (amount <= 0) return true;
  const debtor = getPlayer(state, debtorId);
  if (!debtor || debtor.bankrupt) return true;

  if (debtor.cash >= amount) {
    if (creditor === 'BANK') {
      payToBank(state, debtorId, amount, reason, category, events, goesToPool);
    } else {
      transferCash(state, debtorId, creditor, amount, reason, category, events);
    }
    return true;
  }

  // Enter DEBT state (FR-DBT-01)
  state.pending.debt = {
    debtor: debtorId,
    creditor,
    amount,
    reason,
    returnPhase,
  };
  state.turn.phase = 'DEBT';
  events.push({ type: 'DebtEntered', debtor: debtorId, creditor, amount, reason });
  const map = getMap(state);
  addLog(
    state,
    debtorId,
    creditor,
    0,
    category,
    `${debtor.name} owes ${map.currency}${amount} (${reason}) — shortfall ${map.currency}${amount - debtor.cash}.`
  );
  return false;
}
