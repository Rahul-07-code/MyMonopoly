import { STALEMATE_ROUND_LIMIT } from '../data/constants';
import { resolveAuction, startAuction } from './auction';
import { drawAndResolveCard } from './cards';
import { resolveWinnerByNetWorth } from './debt';
import { handleJailedRoll, sendToJail } from './jail';
import { addLog, chargeOrEnterDebt, payFromBank, payToBank, transferCash } from './ledger';
import { getMapMechanics } from './mechanics';
import { calculateRent, type RentOptions } from './rent';
import { nextFloat, rollTwoDice } from './rng';
import { triggerKmitChaosEvent } from '../kmit/kmitChaosEngine';
import { KMIT_MAP_ID } from '../kmit/kmitTheme';
import { IPL_MAP_ID } from '../ipl/iplTheme';
import { triggerIplEvent } from '../ipl/iplEventEngine';
import {
  canBuild,
  canFastTravel,
  canMortgage,
  canSell,
  canUnmortgage,
  getActivePlayers,
  getMap,
  getPlayer,
  getPlayerOwnedTiles,
} from './selectors';
import { expireInvalidActiveTrades, expireTradesForPlayer } from './trade';
import type { GameEvent, GameState } from './types';

export function movePlayerAndResolve(
  state: GameState,
  playerId: string,
  targetIndex: number,
  options: {
    collectSalary: boolean;
    teleport?: boolean;
    backward?: boolean;
    rentOptions?: RentOptions;
  },
  events: GameEvent[]
): void {
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return;
  const map = getMap(state);
  const from = player.position;
  const path: number[] = [];
  let passedStart = false;

  if (options.teleport) {
    path.push(targetIndex);
  } else if (options.backward) {
    let cur = from;
    while (cur !== targetIndex) {
      cur = (cur - 1 + map.tileCount) % map.tileCount;
      path.push(cur);
    }
  } else {
    let cur = from;
    if (cur === targetIndex && options.collectSalary) {
      // Full lap onto same tile
      for (let i = 0; i < map.tileCount; i++) {
        cur = (cur + 1) % map.tileCount;
        path.push(cur);
        if (cur === 0) passedStart = true;
      }
    } else {
      while (cur !== targetIndex) {
        cur = (cur + 1) % map.tileCount;
        path.push(cur);
        if (cur === 0) passedStart = true;
      }
    }
  }

  player.position = targetIndex;
  const salaryEarned = options.collectSalary && passedStart;

  events.push({
    type: 'TokenMoved',
    playerId,
    from,
    to: targetIndex,
    path: path.length > 0 ? path : [targetIndex],
    teleport: Boolean(options.teleport),
    passedStart: salaryEarned,
  });

  if (salaryEarned) {
    payFromBank(state, playerId, state.config.houseRules.salary, 'Passed START salary', 'salary', events);
    if (state.map === IPL_MAP_ID) {
      const goBonus = state.iplState?.passGoBonus?.[playerId] ?? 0;
      if (goBonus > 0 && state.iplState) {
        delete state.iplState.passGoBonus[playerId];
        payFromBank(state, playerId, goBonus, 'Season Opener Gate Bonus', 'event', events);
      }
      if (!options.teleport) {
        const r = nextFloat(state.rng);
        state.rng = r.nextSeed;
        if (r.value < 0.25) {
          triggerIplEvent(
            state,
            playerId,
            {
              categories: ['matchday'],
              dedupeKey: `ipl_go_${state.turn.turnNumber}`,
              returnPhase: 'POST_ACTION',
            },
            events
          );
        }
      }
    }
    if (state.map === KMIT_MAP_ID && !options.teleport) {
      const r = nextFloat(state.rng);
      state.rng = r.nextSeed;
      if (r.value < 0.35) {
        triggerKmitChaosEvent(
          state,
          playerId,
          {
            categories: ['academic', 'campus', 'admin'],
            allowMovement: false,
            dedupeKey: `pass_go_${state.turn.turnNumber}`,
            returnPhase: 'POST_ACTION',
          },
          events
        );
      }
    }
  }

  resolveLandedTile(state, playerId, options.rentOptions ?? {}, events);
}

export function resolveLandedTile(
  state: GameState,
  playerId: string,
  rentOptions: RentOptions,
  events: GameEvent[]
): void {
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return;
  const map = getMap(state);
  const tile = map.tiles[player.position];
  const mechanics = getMapMechanics(map.mechanics);

  // Map-specific onLand hook (e.g. Map 3 Hack Node, Map 4 Peak Season tracking)
  const landHook = mechanics.onLand({ state, playerId, tile, events });
  if (landHook.interceptPhase) {
    return;
  }

  switch (tile.kind) {
    case 'start':
    case 'jail':
    case 'hack': {
      state.turn.phase = 'POST_ACTION';
      return;
    }
    case 'freeParking': {
      if (state.config.houseRules.freeParkingJackpot && state.pool > 0) {
        const jackpot = state.pool;
        state.pool = 0;
        payFromBank(state, playerId, jackpot, 'Free Parking jackpot', 'event', events);
      }
      state.turn.phase = 'POST_ACTION';
      return;
    }
    case 'goToJail': {
      sendToJail(state, playerId, `Landed on ${tile.name}`, events);
      return;
    }
    case 'tax': {
      const amount = tile.amount ?? 100;
      if (state.map === IPL_MAP_ID && state.iplState && (state.iplState.penaltyShield[playerId] ?? 0) > 0) {
        state.iplState.penaltyShield[playerId] -= 1;
        addLog(state, playerId, 'BANK', 0, 'event', `${player.name} used a Free Hit shield to waive ${tile.name} (₹${amount}).`);
        state.turn.phase = 'POST_ACTION';
        return;
      }
      const ok = chargeOrEnterDebt(state, playerId, 'BANK', amount, tile.name, 'tax', 'POST_ACTION', events, true);
      if (ok) state.turn.phase = 'POST_ACTION';
      return;
    }
    case 'card': {
      drawAndResolveCard(state, playerId, tile.deck ?? 'chance', movePlayerAndResolve, events);
      return;
    }
    case 'property':
    case 'transport':
    case 'utility': {
      const owned = state.tiles[tile.index];
      if (!owned || owned.owner === null) {
        state.turn.phase = 'AWAIT_BUY_DECISION';
        return;
      }
      if (owned.owner === playerId || owned.mortgaged) {
        state.turn.phase = 'POST_ACTION';
        return;
      }

      const calc = calculateRent(state, tile.index, playerId, rentOptions);
      if (calc.total <= 0) {
        if (calc.note) {
          addLog(state, playerId, owned.owner, 0, 'rent', `${player.name} paid 0 rent on ${tile.name} (${calc.note}).`);
        }
        state.turn.phase = 'POST_ACTION';
        return;
      }

      const reason = `Rent on ${tile.name}${calc.note ? ` (${calc.note})` : ''}`;

      // Handle Siphon split (FR-MAP-08): payer pays 100%, owner gets 70%, hacker gets 30%
      if (calc.siphonTo && calc.siphonAmount > 0 && player.cash >= calc.total) {
        transferCash(state, playerId, owned.owner, calc.ownerAmount, reason, 'rent', events);
        transferCash(state, playerId, calc.siphonTo, calc.siphonAmount, `Siphoned rent from ${tile.name}`, 'hack', events);
        if (calc.consumeSiphonId) {
          state.modifiers = state.modifiers.filter((m) => m.id !== calc.consumeSiphonId);
        }
        state.turn.phase = 'POST_ACTION';
        return;
      }

      const ok = chargeOrEnterDebt(state, playerId, owned.owner, calc.total, reason, 'rent', 'POST_ACTION', events, false);
      if (ok) state.turn.phase = 'POST_ACTION';
      return;
    }
  }
}

export function rollAction(state: GameState, events: GameEvent[]): { ok: boolean; error?: string } {
  if (state.turn.phase !== 'AWAIT_ROLL') {
    return { ok: false, error: 'Cannot roll in the current phase.' };
  }
  const player = getPlayer(state, state.turn.player);
  if (!player || player.bankrupt) return { ok: false, error: 'Active player is invalid.' };

  const rolled = rollTwoDice(state.rng);
  state.rng = rolled.nextSeed;
  const [d1, d2] = rolled.dice;
  const isDoubles = d1 === d2;
  state.turn.lastRoll = [d1, d2];
  state.turn.rolledThisTurn = true;
  player.stats.turnsTaken += 1;

  events.push({ type: 'DiceRolled', playerId: player.id, dice: [d1, d2], isDoubles });
  addLog(state, player.id, 'BANK', 0, 'system', `${player.name} rolled ${d1} + ${d2} = ${d1 + d2}${isDoubles ? ' (Doubles!)' : ''}.`);

  if (player.jail.in) {
    const res = handleJailedRoll(state, player.id, [d1, d2], events);
    if (res.mustMove) {
      const map = getMap(state);
      const target = (player.position + d1 + d2) % map.tileCount;
      movePlayerAndResolve(state, player.id, target, { collectSalary: true }, events);
    }
    return { ok: true };
  }

  if (isDoubles) {
    state.turn.doubles += 1;
    if (state.turn.doubles >= 3) {
      sendToJail(state, player.id, 'Three consecutive doubles', events);
      return { ok: true };
    }
    state.turn.extraRollPending = true;
  } else {
    state.turn.doubles = 0;
    state.turn.extraRollPending = false;
  }

  const map = getMap(state);
  const target = (player.position + d1 + d2) % map.tileCount;
  movePlayerAndResolve(state, player.id, target, { collectSalary: true }, events);
  return { ok: true };
}

export function buyTileAction(state: GameState, events: GameEvent[]): { ok: boolean; error?: string } {
  if (state.turn.phase !== 'AWAIT_BUY_DECISION') {
    return { ok: false, error: 'No property available to buy.' };
  }
  const player = getPlayer(state, state.turn.player);
  if (!player || player.bankrupt) return { ok: false, error: 'Invalid player.' };
  const map = getMap(state);
  const tile = map.tiles[player.position];
  const owned = state.tiles[tile.index];
  if (!tile.price || (owned && owned.owner !== null)) {
    return { ok: false, error: 'Tile is not for sale.' };
  }

  let finalPrice = tile.price;
  let usedDiscountPct = 0;
  if (state.map === IPL_MAP_ID && state.iplState?.buyDiscount[player.id]?.usesLeft) {
    usedDiscountPct = state.iplState.buyDiscount[player.id].discountPct;
    finalPrice = Math.max(1, Math.round(tile.price * (1 - usedDiscountPct / 100)));
  }

  if (player.cash < finalPrice) {
    return { ok: false, error: `Insufficient funds (need ${map.currency}${finalPrice}).` };
  }

  if (usedDiscountPct > 0 && state.iplState) {
    delete state.iplState.buyDiscount[player.id];
  }

  payToBank(
    state,
    player.id,
    finalPrice,
    usedDiscountPct > 0 ? `Bought ${tile.name} (${usedDiscountPct}% Powerplay discount)` : `Bought ${tile.name}`,
    'auction',
    events,
    false
  );
  state.tiles[tile.index] = { owner: player.id, level: 0, mortgaged: false };
  state.lastOwnershipChangeRound = state.turn.round;
  events.push({ type: 'TileBought', playerId: player.id, tileIndex: tile.index, price: finalPrice });

  const mechanics = getMapMechanics(map.mechanics);
  mechanics.onBuy?.({ state, playerId: player.id, tile, events });

  state.turn.phase = 'POST_ACTION';
  return { ok: true };
}

export function declineTileAction(state: GameState, events: GameEvent[]): { ok: boolean; error?: string } {
  if (state.turn.phase !== 'AWAIT_BUY_DECISION') {
    return { ok: false, error: 'No purchase decision pending.' };
  }
  const player = getPlayer(state, state.turn.player);
  if (!player) return { ok: false, error: 'Invalid player.' };
  const tileIndex = player.position;
  if (state.config.houseRules.auctions) {
    startAuction(state, tileIndex, 'POST_ACTION', events);
  } else {
    state.turn.phase = 'POST_ACTION';
  }
  return { ok: true };
}

export function buildStructureAction(
  state: GameState,
  playerId: string,
  tileIndex: number,
  free: boolean,
  events: GameEvent[]
): { ok: boolean; error?: string } {
  const map = getMap(state);
  const check = canBuild(state, playerId, tileIndex);
  if (!free && !check.ok) {
    return { ok: false, error: check.reason ?? 'Cannot build.' };
  }
  const tile = map.tiles[tileIndex];
  const owned = state.tiles[tileIndex];
  if (!tile || !owned || owned.owner !== playerId || owned.level >= 5) {
    return { ok: false, error: 'Cannot build on this tile.' };
  }

  const oldLevel = owned.level;
  if (!free && check.cost) {
    payToBank(state, playerId, check.cost, `Built on ${tile.name}`, 'build', events, false);
  }

  if (oldLevel === 4) {
    state.supply.hotels -= 1;
    state.supply.houses += 4;
  } else {
    state.supply.houses -= 1;
  }

  owned.level = (oldLevel + 1) as 0 | 1 | 2 | 3 | 4 | 5;
  events.push({ type: 'StructureChanged', playerId, tileIndex, oldLevel, newLevel: owned.level });
  if (free) {
    const p = getPlayer(state, playerId)!;
    addLog(state, 'BANK', playerId, 0, 'build', `${p.name} received a free upgrade on ${tile.name} (Level ${owned.level}).`);
  }
  return { ok: true };
}

export function sellStructureAction(
  state: GameState,
  playerId: string,
  tileIndex: number,
  events: GameEvent[]
): { ok: boolean; error?: string } {
  const check = canSell(state, playerId, tileIndex);
  if (!check.ok || !check.refund || check.targetLevel === undefined) {
    return { ok: false, error: check.reason ?? 'Cannot sell structure.' };
  }
  const map = getMap(state);
  const tile = map.tiles[tileIndex];
  const owned = state.tiles[tileIndex]!;
  const oldLevel = owned.level;
  const newLevel = check.targetLevel;

  if (oldLevel === 5) {
    state.supply.hotels += 1;
    state.supply.houses -= newLevel;
  } else {
    state.supply.houses += oldLevel - newLevel;
  }

  owned.level = newLevel;
  payFromBank(state, playerId, check.refund, `Sold structure on ${tile.name}`, 'build', events);
  events.push({ type: 'StructureChanged', playerId, tileIndex, oldLevel, newLevel: owned.level });
  return { ok: true };
}

export function mortgageTileAction(
  state: GameState,
  playerId: string,
  tileIndex: number,
  events: GameEvent[]
): { ok: boolean; error?: string } {
  const check = canMortgage(state, playerId, tileIndex);
  if (!check.ok || !check.payout) return { ok: false, error: check.reason ?? 'Cannot mortgage.' };
  const map = getMap(state);
  const tile = map.tiles[tileIndex];
  state.tiles[tileIndex]!.mortgaged = true;
  payFromBank(state, playerId, check.payout, `Mortgaged ${tile.name}`, 'mortgage', events);
  events.push({ type: 'MortgageChanged', playerId, tileIndex, mortgaged: true });
  return { ok: true };
}

export function unmortgageTileAction(
  state: GameState,
  playerId: string,
  tileIndex: number,
  events: GameEvent[]
): { ok: boolean; error?: string } {
  const check = canUnmortgage(state, playerId, tileIndex);
  if (!check.ok || !check.cost) return { ok: false, error: check.reason ?? 'Cannot unmortgage.' };
  const map = getMap(state);
  const tile = map.tiles[tileIndex];
  payToBank(state, playerId, check.cost, `Unmortgaged ${tile.name}`, 'mortgage', events, false);
  state.tiles[tileIndex]!.mortgaged = false;
  events.push({ type: 'MortgageChanged', playerId, tileIndex, mortgaged: false });
  return { ok: true };
}

export function fastTravelAction(
  state: GameState,
  toIndex: number,
  events: GameEvent[]
): { ok: boolean; error?: string } {
  const playerId = state.turn.player;
  const check = canFastTravel(state, playerId);
  if (!check.ok) return { ok: false, error: check.reason ?? 'Fast-Travel unavailable.' };
  if (!check.destinations.includes(toIndex)) {
    return { ok: false, error: 'Destination is not a valid Transit Hub.' };
  }
  const player = getPlayer(state, playerId)!;
  payToBank(state, playerId, 50, 'Hub Fast-Travel fare', 'system', events, false);
  player.usedFastTravelThisTurn = true;
  state.turn.rolledThisTurn = true;
  state.turn.extraRollPending = false;
  // Fast-Travel does NOT pay START salary (FR-MAP-06)
  movePlayerAndResolve(state, playerId, toIndex, { collectSalary: false, teleport: true }, events);
  return { ok: true };
}

export function executeHackAction(
  state: GameState,
  targetId: string,
  mode: 'freeze' | 'siphon',
  scope: number | string,
  events: GameEvent[]
): { ok: boolean; error?: string } {
  const choice = state.pending.hackChoice;
  if (!choice || state.turn.phase !== 'HACK_CHOICE') {
    return { ok: false, error: 'No hack prompt active.' };
  }
  const hacker = getPlayer(state, choice.playerId);
  const target = getPlayer(state, targetId);
  if (!hacker || !target || target.bankrupt || target.id === hacker.id) {
    return { ok: false, error: 'Invalid hack target.' };
  }
  if (getPlayerOwnedTiles(state, target.id).length === 0) {
    return { ok: false, error: 'Target owns no tiles.' };
  }
  if (choice.fee > 0 && hacker.cash < choice.fee) {
    return { ok: false, error: `Insufficient funds for ¥${choice.fee} hack fee.` };
  }

  if (choice.fee > 0) {
    payToBank(state, hacker.id, choice.fee, 'Hack Node execution fee', 'hack', events, false);
  }

  // Check Firewall defense (FR-MAP-09)
  const fwIdx = target.cards.findIndex((c) => c.kind === 'firewall');
  if (fwIdx !== -1) {
    const [fw] = target.cards.splice(fwIdx, 1);
    state.decks.chanceDiscard.push(fw.id);
    events.push({
      type: 'HackApplied',
      hackerId: hacker.id,
      targetId: target.id,
      mode,
      scope,
      blockedByFirewall: true,
    });
    addLog(state, hacker.id, target.id, 0, 'hack', `${target.name}'s Firewall blocked ${hacker.name}'s ${mode} hack!`);
    const ret = choice.returnPhase;
    delete state.pending.hackChoice;
    state.turn.phase = ret;
    return { ok: true };
  }

  if (mode === 'freeze') {
    state.modifiers.push({
      id: `hack_${state.turn.turnNumber}_${state.nextLogId}`,
      kind: 'hack_freeze',
      hackerId: hacker.id,
      targetId: target.id,
      scope,
      roundsLeft: 2,
    });
  } else {
    state.modifiers.push({
      id: `hack_${state.turn.turnNumber}_${state.nextLogId}`,
      kind: 'hack_siphon',
      hackerId: hacker.id,
      targetId: target.id,
      roundsLeft: 3,
    });
  }

  events.push({
    type: 'HackApplied',
    hackerId: hacker.id,
    targetId: target.id,
    mode,
    scope,
    blockedByFirewall: false,
  });
  addLog(
    state,
    hacker.id,
    target.id,
    0,
    'hack',
    `${hacker.name} launched a ${mode.toUpperCase()} hack against ${target.name}!`
  );

  const ret = choice.returnPhase;
  delete state.pending.hackChoice;
  state.turn.phase = ret;
  return { ok: true };
}

export function endTurnAction(state: GameState, events: GameEvent[]): { ok: boolean; error?: string } {
  if (state.turn.phase !== 'POST_ACTION') {
    return { ok: false, error: 'Cannot end turn right now.' };
  }

  const currentPlayer = getPlayer(state, state.turn.player);
  if (currentPlayer && !currentPlayer.bankrupt && state.turn.extraRollPending && !currentPlayer.jail.in) {
    state.turn.extraRollPending = false;
    state.turn.phase = 'AWAIT_ROLL';
    return { ok: true };
  }

  // Note: Out-of-turn trades now execute independently via `state.activeTrades` without blocking turn transitions.
  expireInvalidActiveTrades(state, events);

  if (currentPlayer) {
    currentPlayer.usedFastTravelThisTurn = false;
  }

  const active = getActivePlayers(state);
  if (active.length <= 1) {
    const winner = active[0];
    state.winnerId = winner ? winner.id : null;
    state.winReason = 'last_standing';
    state.turn.phase = 'GAME_OVER';
    if (winner) {
      events.push({ type: 'GameWon', winnerId: winner.id, reason: 'Last tycoon standing' });
    }
    return { ok: true };
  }

  // Advance to next non-bankrupt player in order (also honoring KMIT turn skips safely)
  const currentIdx = state.players.findIndex((p) => p.id === state.turn.player);
  let nextIdx = (currentIdx + 1) % state.players.length;
  let wrapped = nextIdx <= currentIdx;
  let skipChecks = 0;
  while (skipChecks < state.players.length * 2) {
    skipChecks += 1;
    if (state.players[nextIdx].bankrupt) {
      const prev = nextIdx;
      nextIdx = (nextIdx + 1) % state.players.length;
      if (nextIdx <= prev) wrapped = true;
      continue;
    }
    const candidate = state.players[nextIdx];
    const skipReason =
      state.map === KMIT_MAP_ID ? state.kmitChaos?.skippedPlayers[candidate.id] : undefined;
    if (skipReason && state.kmitChaos && active.length > 1 && nextIdx !== currentIdx) {
      delete state.kmitChaos.skippedPlayers[candidate.id];
      addLog(
        state,
        candidate.id,
        'BANK',
        0,
        'event',
        `${candidate.name} lost a turn (${skipReason}).`
      );
      const prev = nextIdx;
      nextIdx = (nextIdx + 1) % state.players.length;
      if (nextIdx <= prev) wrapped = true;
      continue;
    }
    break;
  }

  const nextPlayer = state.players[nextIdx];
  state.turn.player = nextPlayer.id;
  state.turn.turnNumber += 1;
  state.turn.doubles = 0;
  state.turn.rolledThisTurn = false;
  state.turn.extraRollPending = false;
  state.turn.phase = 'AWAIT_ROLL';

  if (wrapped) {
    state.turn.round += 1;
    const map = getMap(state);
    const mechanics = getMapMechanics(map.mechanics);
    mechanics.onRoundEnd({ state, events });

    // Check round limit (FR-LOB-06, FR-MAP-12)
    const phaseAfterRoundEnd: string = state.turn.phase;
    if (
      phaseAfterRoundEnd !== 'GAME_OVER' &&
      state.config.houseRules.roundLimit !== null &&
      state.turn.round > state.config.houseRules.roundLimit
    ) {
      resolveWinnerByNetWorth(state, 'round_limit', events);
      return { ok: true };
    }

    // Stalemate guard: 100 rounds with no ownership change (NFR-05)
    if (
      phaseAfterRoundEnd !== 'GAME_OVER' &&
      state.turn.round - state.lastOwnershipChangeRound >= STALEMATE_ROUND_LIMIT
    ) {
      resolveWinnerByNetWorth(state, 'stalemate', events);
      return { ok: true };
    }
  }

  events.push({ type: 'TurnChanged', playerId: nextPlayer.id, round: state.turn.round });
  return { ok: true };
}

export function leaveGameAction(
  state: GameState,
  playerId: string,
  events: GameEvent[]
): { ok: boolean; error?: string } {
  const player = getPlayer(state, playerId);
  if (!player) return { ok: false, error: 'Player not found.' };
  if (player.bankrupt) return { ok: false, error: 'Player has already left or is bankrupt.' };

  const wasActiveTurn = state.turn.player === playerId;
  const map = getMap(state);

  // Return all structures to Bank supply and reset owned tiles to unowned & unmortgaged
  for (const idx of getPlayerOwnedTiles(state, playerId)) {
    const owned = state.tiles[idx];
    if (owned && owned.level > 0) {
      if (owned.level === 5) {
        state.supply.hotels += 1;
      } else {
        state.supply.houses += owned.level;
      }
      events.push({
        type: 'StructureChanged',
        playerId,
        tileIndex: idx,
        oldLevel: owned.level,
        newLevel: 0,
      });
    }
    state.tiles[idx] = { owner: null, level: 0, mortgaged: false };
    const tile = map.tiles[idx];
    void tile;
  }

  // Return held cards to discard piles
  for (const card of player.cards) {
    if (card.deck === 'chance') state.decks.chanceDiscard.push(card.id);
    else state.decks.chestDiscard.push(card.id);
  }
  player.cards = [];

  // Mark player as forfeited/left
  player.cash = 0;
  player.bankrupt = true;
  player.leftGame = true;
  player.jail = { in: false, tries: 0 };
  player.usedFastTravelThisTurn = false;
  state.lastOwnershipChangeRound = state.turn.round;

  // Expire all active/pending trades involving the leaving player
  expireTradesForPlayer(state, playerId, `${player.name} left the game`, events);

  // Cancel pending trade if involving leaving player
  if (
    state.turn.phase === 'TRADE_RESPONSE' &&
    state.pending.trade &&
    (state.pending.trade.from === playerId || state.pending.trade.to === playerId)
  ) {
    const ret = state.pending.trade.returnPhase ?? 'POST_ACTION';
    delete state.pending.trade;
    state.turn.phase = ret;
  }

  // Handle pending debt involving leaving player
  if (state.turn.phase === 'DEBT' && state.pending.debt) {
    if (state.pending.debt.debtor === playerId) {
      delete state.pending.debt;
      state.turn.phase = 'POST_ACTION';
    } else if (state.pending.debt.creditor === playerId) {
      state.pending.debt.creditor = 'BANK';
    }
  }

  // Clear pending card/hack choices if owned by leaving player
  if (state.turn.phase === 'CARD_CHOICE' && state.pending.cardChoice?.playerId === playerId) {
    delete state.pending.cardChoice;
    state.turn.phase = 'POST_ACTION';
  }
  if (state.turn.phase === 'HACK_CHOICE' && state.pending.hackChoice?.playerId === playerId) {
    delete state.pending.hackChoice;
    state.turn.phase = 'POST_ACTION';
  }

  // Handle active auction involving leaving player
  if (state.turn.phase === 'AUCTION' && state.pending.auction) {
    const auc = state.pending.auction;
    auc.activeBidders = auc.activeBidders.filter((id) => id !== playerId);
    auc.passedPlayers = auc.passedPlayers.filter((id) => id !== playerId);
    if (auc.highestBidder === playerId) {
      auc.highestBidder = null;
      auc.highestBid = 0;
    }
    const remainingBidders = auc.activeBidders.filter((id) => !auc.passedPlayers.includes(id));
    if (
      remainingBidders.length === 0 ||
      (remainingBidders.length === 1 && auc.highestBidder === remainingBidders[0])
    ) {
      resolveAuction(state, events);
    }
  }

  // Remove modifiers created by or targeting leaving player
  state.modifiers = state.modifiers.filter((m) => {
    if (m.kind === 'hack_freeze' || m.kind === 'hack_siphon') {
      return m.hackerId !== playerId && m.targetId !== playerId;
    }
    return true;
  });

  events.push({ type: 'PlayerLeft', playerId });
  addLog(
    state,
    playerId,
    'BANK',
    0,
    'system',
    `${player.name} left the game. Their properties were returned to the bank.`
  );

  // Win condition check: if only 1 active player remains, end match immediately
  const active = getActivePlayers(state);
  if (active.length <= 1) {
    const winner = active[0];
    state.winnerId = winner ? winner.id : null;
    state.winReason = 'last_standing';
    state.turn.phase = 'GAME_OVER';
    delete state.pending.auction;
    delete state.pending.debt;
    delete state.pending.trade;
    delete state.pending.cardChoice;
    delete state.pending.hackChoice;
    if (winner) {
      events.push({ type: 'GameWon', winnerId: winner.id, reason: 'Last tycoon standing' });
      addLog(state, 'BANK', winner.id, 0, 'system', `${winner.name} wins the match!`);
    }
    return { ok: true };
  }

  // Advance turn if it was the leaving player's turn (and not paused on another player's auction)
  if (wasActiveTurn && state.turn.phase !== 'AUCTION') {
    state.turn.extraRollPending = false;
    state.turn.phase = 'POST_ACTION';
    endTurnAction(state, events);
  }

  return { ok: true };
}
