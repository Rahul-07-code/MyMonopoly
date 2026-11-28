import { getCardById } from '../data/decks';
import { sendToJail } from './jail';
import { addLog, chargeOrEnterDebt, payFromBank, transferCash } from './ledger';
import { rollTwoDice, shuffleSeeded } from './rng';
import {
  getActivePlayers,
  getCrowdCountForGroup,
  getGroupById,
  getMap,
  getOwnedCountByKind,
  getPlayer,
  getPlayerOwnedTiles,
  groupHasAnyMortgaged,
  ownsFullGroup,
} from './selectors';
import type { DeckId, GameEvent, GameState, Tile } from './types';
import type { RentOptions } from './rent';

export type MoveAndResolveFn = (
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
) => void;

export function drawAndResolveCard(
  state: GameState,
  playerId: string,
  deck: DeckId,
  moveAndResolve: MoveAndResolveFn,
  events: GameEvent[]
): void {
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) return;

  const drawPile = deck === 'chance' ? state.decks.chance : state.decks.chest;
  const discardPile = deck === 'chance' ? state.decks.chanceDiscard : state.decks.chestDiscard;

  if (drawPile.length === 0) {
    if (discardPile.length === 0) {
      state.turn.phase = 'POST_ACTION';
      return;
    }
    const shuffled = shuffleSeeded(discardPile, state.rng);
    state.rng = shuffled.nextSeed;
    drawPile.push(...shuffled.items);
    discardPile.length = 0;
  }

  const cardId = drawPile.shift()!;
  const card = getCardById(cardId);
  if (!card) {
    state.turn.phase = 'POST_ACTION';
    return;
  }

  events.push({
    type: 'CardDrawn',
    playerId,
    deck,
    cardId: card.id,
    title: card.title,
    text: card.text,
  });
  addLog(state, 'BANK', playerId, 0, 'card', `${player.name} drew [${card.id}] ${card.title}: ${card.text}`);

  const effect = card.effect;
  if (effect.type === 'hold') {
    // Held cards stay out of draw/discard pile until used (FR-CRD-02)
    player.cards.push({
      id: card.id,
      kind: effect.kind,
      deck,
      label: card.title,
    });
    state.turn.phase = 'POST_ACTION';
    return;
  }

  // Non-held cards go to discard
  discardPile.push(card.id);

  const map = getMap(state);

  switch (effect.type) {
    case 'gain': {
      let amount = effect.amount;
      if (effect.boomBonus && state.modifiers.some((m) => m.kind === 'startup_boom')) {
        amount += effect.boomBonus;
      }
      payFromBank(state, playerId, amount, card.title, 'card', events);
      state.turn.phase = 'POST_ACTION';
      return;
    }
    case 'pay': {
      const ok = chargeOrEnterDebt(state, playerId, 'BANK', effect.amount, card.title, 'card', 'POST_ACTION', events, true);
      if (ok) state.turn.phase = 'POST_ACTION';
      return;
    }
    case 'payEach': {
      const others = getActivePlayers(state).filter((p) => p.id !== playerId);
      if (others.length === 0) {
        state.turn.phase = 'POST_ACTION';
        return;
      }
      const total = others.length * effect.amount;
      if (player.cash >= total) {
        for (const other of others) {
          transferCash(state, playerId, other.id, effect.amount, card.title, 'card', events);
        }
        state.turn.phase = 'POST_ACTION';
      } else if (others.length === 1) {
        chargeOrEnterDebt(state, playerId, others[0].id, total, card.title, 'card', 'POST_ACTION', events, false);
      } else {
        // Multi-creditor debt so each rival gets their exact share when settled
        state.pending.debt = {
          debtor: playerId,
          creditor: 'BANK',
          amount: total,
          reason: card.title,
          returnPhase: 'POST_ACTION',
          multiCreditors: others.map((o) => ({ playerId: o.id, amount: effect.amount })),
        };
        state.turn.phase = 'DEBT';
        events.push({ type: 'DebtEntered', debtor: playerId, creditor: 'BANK', amount: total, reason: card.title });
        addLog(
          state,
          playerId,
          'ALL',
          0,
          'card',
          `${player.name} owes ${map.currency}${effect.amount} to each rival (${map.currency}${total} total) — shortfall ${map.currency}${total - player.cash}.`
        );
      }
      return;
    }
    case 'collectEach': {
      let others = getActivePlayers(state).filter((p) => p.id !== playerId);
      if (effect.zoneOnly) {
        const curTile = map.tiles[player.position];
        if (curTile?.group) {
          const grp = getGroupById(map, curTile.group);
          const tileSet = new Set(grp?.tileIndices ?? []);
          others = others.filter((p) => tileSet.has(p.position));
        } else {
          others = [];
        }
      }
      for (const other of others) {
        const paid = Math.min(other.cash, effect.amount);
        if (paid > 0) {
          transferCash(state, other.id, playerId, paid, card.title, 'card', events);
        }
      }
      state.turn.phase = 'POST_ACTION';
      return;
    }
    case 'moveTo': {
      moveAndResolve(state, playerId, effect.tileIndex, { collectSalary: effect.collectSalary }, events);
      return;
    }
    case 'moveToHighest': {
      let best: Tile | null = null;
      for (const t of map.tiles) {
        if (t.kind === 'property' && (t.price ?? 0) >= (best?.price ?? -1)) {
          best = t;
        }
      }
      if (best) {
        moveAndResolve(state, playerId, best.index, { collectSalary: effect.collectSalary }, events);
      } else {
        state.turn.phase = 'POST_ACTION';
      }
      return;
    }
    case 'moveToFirstTransport': {
      const firstT = map.tiles.find((t) => t.kind === 'transport');
      if (firstT) {
        moveAndResolve(state, playerId, firstT.index, { collectSalary: effect.collectSalary }, events);
      } else {
        state.turn.phase = 'POST_ACTION';
      }
      return;
    }
    case 'moveToFreeParking': {
      const fp = map.tiles.find((t) => t.kind === 'freeParking');
      if (fp) {
        moveAndResolve(state, playerId, fp.index, { collectSalary: false }, events);
      } else {
        state.turn.phase = 'POST_ACTION';
      }
      return;
    }
    case 'moveBack': {
      const target = (player.position - effect.steps + map.tileCount) % map.tileCount;
      moveAndResolve(state, playerId, target, { collectSalary: false, backward: true }, events);
      return;
    }
    case 'moveNearest': {
      let target = player.position;
      for (let step = 1; step <= map.tileCount; step++) {
        const idx = (player.position + step) % map.tileCount;
        if (map.tiles[idx].kind === effect.kind) {
          target = idx;
          break;
        }
      }
      const rentOptions: RentOptions = {};
      if (effect.freeRent) {
        rentOptions.freeRent = true;
      } else if (effect.kind === 'transport' && effect.multiplier) {
        rentOptions.transportMultiplier = effect.multiplier;
      } else if (effect.kind === 'utility' && effect.multiplier) {
        // Fresh dice roll for utility 10x (FR-RUL-06)
        const fresh = rollTwoDice(state.rng);
        state.rng = fresh.nextSeed;
        rentOptions.diceTotal = fresh.dice[0] + fresh.dice[1];
        rentOptions.utilityMultiplierOverride = effect.multiplier;
      }
      moveAndResolve(state, playerId, target, { collectSalary: true, rentOptions }, events);
      return;
    }
    case 'goToJail': {
      sendToJail(state, playerId, card.title, events);
      return;
    }
    case 'repairs': {
      let cost = 0;
      for (const idx of getPlayerOwnedTiles(state, playerId)) {
        const level = state.tiles[idx]?.level ?? 0;
        if (level === 5) cost += effect.perHotel;
        else if (level > 0) cost += level * effect.perLevel;
      }
      if (cost > 0) {
        const ok = chargeOrEnterDebt(state, playerId, 'BANK', cost, card.title, 'card', 'POST_ACTION', events, true);
        if (ok) state.turn.phase = 'POST_ACTION';
      } else {
        state.turn.phase = 'POST_ACTION';
      }
      return;
    }
    case 'scaled': {
      let amount = 0;
      if (effect.metric === 'cashPctGain' || effect.metric === 'cashPctPay') {
        amount = Math.round(player.cash * effect.factor);
      } else if (effect.metric === 'transportsPay') {
        amount = getOwnedCountByKind(state, playerId, 'transport') * effect.factor;
      } else if (effect.metric === 'largestGroupGain') {
        let bestCount = 0;
        for (const g of map.groups) {
          const count = g.tileIndices.filter((i) => state.tiles[i]?.owner === playerId).length;
          if (count > bestCount) bestCount = count;
        }
        amount = bestCount * effect.factor;
      } else if (effect.metric === 'monsoonGain') {
        const count = getPlayerOwnedTiles(state, playerId).filter((i) => map.tiles[i].flags?.includes('monsoon')).length;
        amount = count * effect.factor;
      } else if (effect.metric === 'ownedPropsGain') {
        amount = getPlayerOwnedTiles(state, playerId).length * effect.factor;
      } else if (effect.metric === 'neonPay' || effect.metric === 'neonGain') {
        const levels = getPlayerOwnedTiles(state, playerId).reduce((acc, i) => acc + (state.tiles[i]?.level ?? 0), 0);
        amount = levels * effect.factor;
      } else if (effect.metric === 'zoneCrowdGain') {
        const curTile = map.tiles[player.position];
        const crowd = curTile?.group ? getCrowdCountForGroup(state, curTile.group, playerId) : 0;
        amount = crowd * effect.factor;
      }
      if (effect.min !== undefined) amount = Math.max(effect.min, amount);
      if (effect.max !== undefined) amount = Math.min(effect.max, amount);

      const isPay = effect.metric === 'cashPctPay' || effect.metric === 'transportsPay' || effect.metric === 'neonPay';
      if (amount > 0) {
        if (isPay) {
          const ok = chargeOrEnterDebt(state, playerId, 'BANK', amount, card.title, 'card', 'POST_ACTION', events, true);
          if (ok) state.turn.phase = 'POST_ACTION';
          return;
        }
        payFromBank(state, playerId, amount, card.title, 'card', events);
      }
      state.turn.phase = 'POST_ACTION';
      return;
    }
    case 'freeLevel': {
      // Find eligible tiles where player owns full unmortgaged group, level < 5, even-build compliant, and supply allows
      const options: number[] = [];
      for (const idx of getPlayerOwnedTiles(state, playerId)) {
        const tile = map.tiles[idx];
        const owned = state.tiles[idx];
        if (!tile || tile.kind !== 'property' || !tile.group || !owned || owned.level >= 5) continue;
        if (!ownsFullGroup(state, playerId, tile.group) || groupHasAnyMortgaged(state, tile.group)) continue;
        const grp = getGroupById(map, tile.group)!;
        const minL = Math.min(...grp.tileIndices.map((i) => state.tiles[i]?.level ?? 0));
        if (owned.level > minL) continue;
        if (state.config.houseRules.limitedSupply) {
          if (owned.level === 4 && state.supply.hotels <= 0) continue;
          if (owned.level < 4 && state.supply.houses <= 0) continue;
        }
        options.push(idx);
      }
      if (options.length > 0) {
        state.pending.cardChoice = {
          playerId,
          cardId: card.id,
          kind: 'freeLevel',
          options,
          returnPhase: 'POST_ACTION',
        };
        state.turn.phase = 'CARD_CHOICE';
      } else {
        payFromBank(state, playerId, effect.fallbackCash, `${card.title} (cash fallback)`, 'card', events);
        state.turn.phase = 'POST_ACTION';
      }
      return;
    }
    case 'freeHack': {
      const rivalsWithTiles = getActivePlayers(state).filter(
        (p) => p.id !== playerId && getPlayerOwnedTiles(state, p.id).length > 0
      );
      const alreadyHasHack = state.modifiers.some(
        (m) => (m.kind === 'hack_freeze' || m.kind === 'hack_siphon') && m.hackerId === playerId
      );
      if (rivalsWithTiles.length > 0 && !alreadyHasHack) {
        state.pending.hackChoice = {
          playerId,
          fee: 0,
          returnPhase: 'POST_ACTION',
        };
        state.turn.phase = 'HACK_CHOICE';
      } else {
        payFromBank(state, playerId, effect.fallbackCash, `${card.title} (cash fallback)`, 'card', events);
        state.turn.phase = 'POST_ACTION';
      }
      return;
    }
    case 'islandHop': {
      const options: number[] = [];
      for (let s = 1; s <= effect.maxSteps; s++) {
        options.push((player.position + s) % map.tileCount);
      }
      state.pending.cardChoice = {
        playerId,
        cardId: card.id,
        kind: 'islandHop',
        options,
        returnPhase: 'POST_ACTION',
      };
      state.turn.phase = 'CARD_CHOICE';
      return;
    }
  }
}
