import { JAIL_FINE } from '../data/constants';
import { addLog, chargeOrEnterDebt, payToBank } from './ledger';
import { getJailTileIndex, getMap, getPlayer } from './selectors';
import type { GameEvent, GameState } from './types';

export function sendToJail(
  state: GameState,
  playerId: string,
  reason: string,
  events: GameEvent[]
): void {
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return;
  const map = getMap(state);
  const jailIndex = getJailTileIndex(map);
  const from = player.position;
  player.position = jailIndex;
  player.jail = { in: true, tries: 0 };
  state.turn.doubles = 0;
  state.turn.extraRollPending = false;
  state.turn.rolledThisTurn = true;
  state.turn.phase = 'POST_ACTION';

  events.push({
    type: 'TokenMoved',
    playerId,
    from,
    to: jailIndex,
    path: [jailIndex],
    teleport: true,
    passedStart: false,
  });
  events.push({
    type: 'JailChanged',
    playerId,
    inJail: true,
    reason,
  });
  addLog(state, playerId, 'BANK', 0, 'jail', `${player.name} was sent to ${map.jailName} (${reason}).`);
}

export function payJailFineAction(
  state: GameState,
  playerId: string,
  events: GameEvent[]
): { ok: boolean; error?: string } {
  const player = getPlayer(state, playerId);
  if (!player || !player.jail.in) return { ok: false, error: 'Player is not in detention.' };
  if (state.turn.player !== playerId || state.turn.phase !== 'AWAIT_ROLL') {
    return { ok: false, error: 'Can only pay detention fine before rolling.' };
  }
  if (player.cash < JAIL_FINE) {
    return { ok: false, error: `Insufficient funds to pay ${JAIL_FINE} fine.` };
  }
  payToBank(state, playerId, JAIL_FINE, 'Detention release fine', 'jail', events, true);
  player.jail = { in: false, tries: 0 };
  events.push({ type: 'JailChanged', playerId, inJail: false, reason: 'Paid fine' });
  return { ok: true };
}

export function useGoojCardAction(
  state: GameState,
  playerId: string,
  cardId: string,
  events: GameEvent[]
): { ok: boolean; error?: string } {
  const player = getPlayer(state, playerId);
  if (!player || !player.jail.in) return { ok: false, error: 'Player is not in detention.' };
  if (state.turn.player !== playerId || state.turn.phase !== 'AWAIT_ROLL') {
    return { ok: false, error: 'Can only use Get Out of Jail Free card before rolling.' };
  }
  const idx = player.cards.findIndex((c) => c.id === cardId && c.kind === 'gooj');
  if (idx === -1) return { ok: false, error: 'Get Out of Jail Free card not found.' };

  const [card] = player.cards.splice(idx, 1);
  if (card.deck === 'chance') state.decks.chanceDiscard.push(card.id);
  else state.decks.chestDiscard.push(card.id);

  player.jail = { in: false, tries: 0 };
  events.push({ type: 'JailChanged', playerId, inJail: false, reason: 'Used Get Out of Jail Free card' });
  addLog(state, playerId, 'BANK', 0, 'jail', `${player.name} used Get Out of Jail Free card.`);
  return { ok: true };
}

export function handleJailedRoll(
  state: GameState,
  playerId: string,
  dice: [number, number],
  events: GameEvent[]
): { released: boolean; mustMove: boolean; enteredDebt: boolean } {
  const player = getPlayer(state, playerId)!;
  const isDoubles = dice[0] === dice[1];
  const map = getMap(state);

  if (isDoubles) {
    player.jail = { in: false, tries: 0 };
    // Leaving jail on doubles does NOT grant an extra roll
    state.turn.extraRollPending = false;
    state.turn.doubles = 0;
    events.push({ type: 'JailChanged', playerId, inJail: false, reason: 'Rolled doubles' });
    addLog(state, playerId, 'BANK', 0, 'jail', `${player.name} rolled doubles and left ${map.jailName}.`);
    return { released: true, mustMove: true, enteredDebt: false };
  }

  player.jail.tries += 1;
  if (player.jail.tries >= 3) {
    player.jail = { in: false, tries: 0 };
    events.push({ type: 'JailChanged', playerId, inJail: false, reason: '3rd failed roll — paid fine' });
    const paid = chargeOrEnterDebt(
      state,
      playerId,
      'BANK',
      JAIL_FINE,
      'Mandatory detention fine (3rd roll)',
      'jail',
      'POST_ACTION',
      events,
      true
    );
    if (!paid) {
      if (state.pending.debt) {
        state.pending.debt.pendingMoveSteps = dice[0] + dice[1];
      }
      return { released: true, mustMove: false, enteredDebt: true };
    }
    return { released: true, mustMove: true, enteredDebt: false };
  }

  state.turn.rolledThisTurn = true;
  state.turn.extraRollPending = false;
  state.turn.phase = 'POST_ACTION';
  addLog(
    state,
    playerId,
    'BANK',
    0,
    'jail',
    `${player.name} stayed in ${map.jailName} (attempt ${player.jail.tries}/3).`
  );
  return { released: false, mustMove: false, enteredDebt: false };
}
