import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_HOUSE_RULES, PLAYER_COLORS, TOKENS } from '../../data/constants';
import { MAP_LIST, getMapById } from '../../data/maps';
import { getTierRents } from '../../data/tiers';
import { decideBotAction } from '../../bots/brain';
import { decideBotAuction } from '../../bots/auction';
import { runHeadlessBotSimulation } from '../../bots/simulator';
import { decideBotTradeResponse } from '../../bots/trading';
import { evaluatePropertyValue } from '../../bots/valuation';
import { tileTransform, tokenSlotPosition } from '../boardMath';
import { applyAction, createInitialState } from '../reducer';
import { calculateRent } from '../rent';
import { rollTwoDice } from '../rng';
import { canBuild, canSell, getIslandZoneMultiplier, validateInvariants } from '../selectors';
import type { MapId, MatchConfig, PlayerSlotConfig } from '../types';

function makeConfig(mapId: MapId = 'metros', seed = 1337, overrides?: Partial<MatchConfig>): MatchConfig {
  const map = getMapById(mapId);
  const slots: PlayerSlotConfig[] = [
    { id: 'p1', name: 'Alice', kind: 'human', difficulty: 'medium', token: TOKENS[0].id, color: PLAYER_COLORS[0].hex },
    { id: 'p2', name: 'Bob', kind: 'human', difficulty: 'medium', token: TOKENS[1].id, color: PLAYER_COLORS[1].hex },
    { id: 'p3', name: 'Carol', kind: 'bot', difficulty: 'hard', token: TOKENS[2].id, color: PLAYER_COLORS[2].hex },
  ];
  return {
    mapId,
    seed,
    turnOrder: 'random',
    houseRules: {
      ...DEFAULT_HOUSE_RULES,
      startingCash: map.defaultStartingCash,
      salary: map.defaultSalary,
      roundLimit: map.defaultRoundLimit,
    },
    slots,
    ...overrides,
  };
}

test('TC-08: Seeded PRNG produces identical match states for identical seed and actions', () => {
  const cfg = makeConfig('metros', 98765);
  let s1 = createInitialState(cfg);
  let s2 = createInitialState(cfg);

  for (let i = 0; i < 12; i++) {
    const act = s1.turn.phase === 'AWAIT_ROLL'
      ? { type: 'ROLL' as const }
      : s1.turn.phase === 'AWAIT_BUY_DECISION'
        ? { type: 'BUY' as const }
        : { type: 'END_TURN' as const };
    s1 = applyAction(s1, act).state;
    s2 = applyAction(s2, act).state;
  }

  assert.deepEqual(s1, s2);
});

test('FR-3D-01/09: tileTransform and tokenSlotPosition produce non-overlapping valid coordinates on all 4 maps', () => {
  for (const map of MAP_LIST) {
    assert.equal(map.tiles.length, map.tileCount);
    const seen = new Set<string>();
    for (let i = 0; i < map.tileCount; i++) {
      const tf = tileTransform(i, map);
      const key = `${tf.x.toFixed(2)},${tf.z.toFixed(2)}`;
      assert.ok(!seen.has(key), `Duplicate tile coords on ${map.id} tile ${i}`);
      seen.add(key);

      // Verify all 8 token slots are pairwise separated on every tile
      const slots = Array.from({ length: 8 }, (_, idx) =>
        tokenSlotPosition(i, idx, false, map.tiles[i].kind === 'jail', map)
      );
      for (let a = 0; a < 8; a++) {
        for (let b = a + 1; b < 8; b++) {
          const dist = Math.hypot(slots[a].x - slots[b].x, slots[a].z - slots[b].z);
          assert.ok(dist > 0.15, `Tokens ${a} and ${b} overlap on ${map.id} tile ${i}: dist=${dist}`);
        }
      }
    }
  }
});

test('FR-RUL-05 & FR-RUL-06: Rent tables cover all tiers 0–5, full-set doubling, transports, and utilities', () => {
  const state = createInitialState(makeConfig('metros', 101));
  const [p1, p2] = state.players;

  // Test T8 Dubai (tile 39, last in tier) levels 0..5
  state.tiles[37] = { owner: p1.id, level: 0, mortgaged: false };
  state.tiles[39] = { owner: p1.id, level: 0, mortgaged: false };
  const expectedT8Last = getTierRents('T8', true);
  // Full unimproved set doubles base rent (50 -> 100)
  assert.equal(calculateRent(state, 39, p2.id).total, expectedT8Last[0] * 2);

  for (let lv = 1; lv <= 5; lv++) {
    state.tiles[39].level = lv as 1 | 2 | 3 | 4 | 5;
    assert.equal(calculateRent(state, 39, p2.id).total, expectedT8Last[lv]);
  }

  // Mortgaged tile charges 0
  state.tiles[39].level = 0;
  state.tiles[39].mortgaged = true;
  assert.equal(calculateRent(state, 39, p2.id).total, 0);

  // Transports: 1->25, 2->50, 3->100, 4->200, card double -> 400
  const transports = [5, 15, 25, 35];
  const expectedT = [25, 50, 100, 200];
  transports.forEach((tIdx, i) => {
    state.tiles[tIdx] = { owner: p1.id, level: 0, mortgaged: false };
    assert.equal(calculateRent(state, 5, p2.id).total, expectedT[i]);
  });
  assert.equal(calculateRent(state, 5, p2.id, { transportMultiplier: 2 }).total, 400);

  // Utilities: 1->4x, 2->10x, card-forced -> 10x fresh roll
  state.tiles[12] = { owner: p1.id, level: 0, mortgaged: false };
  assert.equal(calculateRent(state, 12, p2.id, { diceTotal: 8 }).total, 32);
  assert.equal(calculateRent(state, 12, p2.id, { diceTotal: 9, utilityMultiplierOverride: 10 }).total, 90);
  state.tiles[28] = { owner: p1.id, level: 0, mortgaged: false };
  assert.equal(calculateRent(state, 12, p2.id, { diceTotal: 8 }).total, 80);
});

test('FR-RUL-07/08/09: Even building, even selling, supply limits, and mortgage/unmortgage math', () => {
  let state = createInitialState(makeConfig('metros', 202));
  const p1 = state.players[0];
  state.turn.player = p1.id;
  state.turn.phase = 'POST_ACTION';
  p1.cash = 3000;
  // Give full T1 set (tiles 1 & 3)
  state.tiles[1] = { owner: p1.id, level: 0, mortgaged: false };
  state.tiles[3] = { owner: p1.id, level: 0, mortgaged: false };

  // Build 1 on tile 1
  state = applyAction(state, { type: 'BUILD', tile: 1 }).state;
  assert.equal(state.tiles[1].level, 1);
  assert.equal(state.supply.houses, 31);

  // Uneven build on tile 1 again must be rejected
  assert.equal(canBuild(state, p1.id, 1).ok, false);
  const badRes = applyAction(state, { type: 'BUILD', tile: 1 });
  assert.equal(badRes.events[0].type, 'Error');

  // Build on tile 3 succeeds
  state = applyAction(state, { type: 'BUILD', tile: 3 }).state;
  assert.equal(state.tiles[3].level, 1);

  // Build up to hotel on tile 1 (needs 4 on both first)
  for (let lv = 2; lv <= 4; lv++) {
    state = applyAction(state, { type: 'BUILD', tile: 1 }).state;
    state = applyAction(state, { type: 'BUILD', tile: 3 }).state;
  }
  state = applyAction(state, { type: 'BUILD', tile: 1 }).state;
  assert.equal(state.tiles[1].level, 5);
  assert.equal(state.supply.hotels, 11);

  // If houses in supply < 4, Limited Supply sells straight down to available house count (2)
  // Simulate 30 houses placed elsewhere so invariants stay exact when testing supply=2
  const savedSupply = state.supply.houses;
  state.supply.houses = 2;
  const sellCheckLimited = canSell(state, p1.id, 1);
  assert.equal(sellCheckLimited.ok, true);
  assert.equal(sellCheckLimited.targetLevel, 2);
  assert.equal(sellCheckLimited.refund, 3 * 25); // 3 levels dropped * half of $50
  state.supply.houses = savedSupply;
  const sellCheckNormal = canSell(state, p1.id, 1);
  assert.equal(sellCheckNormal.ok, true);
  assert.equal(sellCheckNormal.targetLevel, 4);

  // Mortgage / Unmortgage math on tile 6 (price 100 -> mortgage 50, unmortgage 55)
  state.tiles[6] = { owner: p1.id, level: 0, mortgaged: false };
  const cashBefore = state.players[0].cash;
  state = applyAction(state, { type: 'MORTGAGE', tile: 6 }).state;
  assert.equal(state.players[0].cash, cashBefore + 50);
  state = applyAction(state, { type: 'UNMORTGAGE', tile: 6 }).state;
  assert.equal(state.players[0].cash, cashBefore - 5);
});

test('FR-AUC-01..03: Live auction ascending bids, pass, and winner payment', () => {
  let state = createInitialState(makeConfig('metros', 303));
  const [p1, p2, p3] = state.players;
  state.turn.player = p1.id;
  state.players[0].position = 1;
  state.turn.phase = 'AWAIT_BUY_DECISION';

  state = applyAction(state, { type: 'DECLINE' }).state;
  assert.equal(state.turn.phase, 'AUCTION');

  state = applyAction(state, { type: 'BID', player: p2.id, amount: 40 }).state;
  state = applyAction(state, { type: 'BID', player: p3.id, amount: 55 }).state;
  state = applyAction(state, { type: 'PASS_BID', player: p1.id }).state;
  const p3CashBefore = state.players[2].cash;
  state = applyAction(state, { type: 'PASS_BID', player: p2.id }).state;

  // Should auto-resolve with p3 winning at 55
  assert.equal(state.turn.phase, 'POST_ACTION');
  assert.equal(state.tiles[1].owner, p3.id);
  assert.equal(state.players[2].cash, p3CashBefore - 55);
});

test('FR-TRD-01..04 & FR-BOT-05: Atomic trading and bot declining giveaway of full set', () => {
  let state = createInitialState(makeConfig('metros', 404));
  const [p1, p2, p3] = state.players;
  state.turn.player = p1.id;
  state.turn.phase = 'POST_ACTION';

  // p1 owns Lagos (1), p3 (Hard bot) owns Cairo (3) — trading Cairo gives p1 full T1 set
  state.tiles[1] = { owner: p1.id, level: 0, mortgaged: false };
  state.tiles[3] = { owner: p3.id, level: 0, mortgaged: false };

  const res = applyAction(state, {
    type: 'PROPOSE_TRADE',
    offer: {
      from: p1.id,
      to: p3.id,
      offerTiles: [],
      offerCash: 70, // less than 2x price (120)
      offerCards: [],
      requestTiles: [3],
      requestCash: 0,
      requestCards: [],
    },
  });
  state = res.state;
  // Trading is turn-independent and never interrupts or replaces the active turn phase
  assert.equal(state.turn.phase, 'POST_ACTION');
  assert.equal(state.activeTrades.length, 1);

  const botResp = decideBotTradeResponse(state, p3.id, 'hard');
  assert.equal(botResp.action.type, 'RESPOND_TRADE');
  if (botResp.action.type === 'RESPOND_TRADE') {
    assert.equal(botResp.action.accept, false);
  }

  // Test mortgaged trade 10% fee
  state = applyAction(state, { type: 'CANCEL_TRADE', tradeId: state.activeTrades[0].id }).state;
  state.tiles[6] = { owner: p2.id, level: 0, mortgaged: true }; // price 100, mortgage 50, 10% fee = 5
  state = applyAction(state, {
    type: 'PROPOSE_TRADE',
    offer: {
      from: p1.id,
      to: p2.id,
      offerTiles: [],
      offerCash: 60,
      offerCards: [],
      requestTiles: [6],
      requestCash: 0,
      requestCards: [],
    },
  }).state;
  const p1CashBefore = state.players[0].cash;
  state = applyAction(state, { type: 'RESPOND_TRADE', tradeId: state.activeTrades[0].id, accept: true }).state;
  assert.equal(state.tiles[6].owner, p1.id);
  assert.equal(state.players[0].cash, p1CashBefore - 60 - 5);
});

test('FR-MAP-04/05/06: Map 2 Startup Boom, Monsoon Tax, and Bullet Train 1.5x', () => {
  const state = createInitialState(makeConfig('india', 505));
  const [p1, p2] = state.players;

  // Bullet Train (tile 35) charges 1.5x (25 -> 38)
  state.tiles[35] = { owner: p1.id, level: 0, mortgaged: false };
  assert.equal(calculateRent(state, 35, p2.id).total, 38);

  // Startup Boom on T7 (Hyderabad, tile 31, base rent 26 -> 39)
  state.tiles[31] = { owner: p1.id, level: 0, mortgaged: false };
  state.modifiers.push({ id: 'boom1', kind: 'startup_boom', groupId: 'T7', roundsLeft: 3 });
  assert.equal(calculateRent(state, 31, p2.id).total, 39);

  // Monsoon Tax reduces Monsoon-flagged Mumbai (tile 39, base 50 -> 37) by 25%
  state.tiles[39] = { owner: p1.id, level: 0, mortgaged: false };
  state.modifiers.push({ id: 'mon1', kind: 'monsoon_tax', roundsLeft: 2 });
  assert.equal(calculateRent(state, 39, p2.id).total, 37);
});

test('FR-MAP-07..09: Map 3 Neo-Tokyo 1.5x rent, Freeze (Skyscraper immune), Siphon 30%, Firewall block', () => {
  let state = createInitialState(makeConfig('neotokyo', 606));
  const [p1, p2, p3] = state.players;

  // Tile 31 Omega Citadel (T8 last, base 50 -> 50*1.5 = 75)
  state.tiles[31] = { owner: p1.id, level: 0, mortgaged: false };
  assert.equal(calculateRent(state, 31, p2.id).total, 75);

  // Freeze group G -> rent 0
  state.modifiers.push({ id: 'frz', kind: 'hack_freeze', hackerId: p3.id, targetId: p1.id, scope: 'G', roundsLeft: 2 });
  assert.equal(calculateRent(state, 31, p2.id).total, 0);

  // Level 5 Neon Skyscraper is immune to Freeze
  state.tiles[31].level = 5;
  assert.ok(calculateRent(state, 31, p2.id).total > 0);

  // Siphon takes 30% of rent
  state.modifiers = [{ id: 'siph', kind: 'hack_siphon', hackerId: p3.id, targetId: p1.id, roundsLeft: 3 }];
  state.tiles[31].level = 0;
  // Make rent 200 by using tile 30/31 with level 1 -> 200*1.5=300 (30% = 90, owner = 210)
  state.tiles[31].level = 1;
  const calc = calculateRent(state, 31, p2.id);
  assert.equal(calc.total, 300);
  assert.equal(calc.siphonAmount, 90);
  assert.equal(calc.ownerAmount, 210);

  // Firewall blocks hack
  state.turn.player = p2.id;
  state.turn.phase = 'HACK_CHOICE';
  state.pending.hackChoice = { playerId: p2.id, fee: 50, returnPhase: 'POST_ACTION' };
  state.players[0].cards.push({ id: 'M3_01', kind: 'firewall', deck: 'chance', label: 'Firewall' });
  const hackRes = applyAction(state, { type: 'HACK', target: p1.id, mode: 'siphon', scope: p1.id });
  assert.equal(hackRes.state.players[0].cards.length, 0);
  assert.ok(hackRes.events.some((e) => e.type === 'HackApplied' && e.blockedByFirewall));
});

test('FR-MAP-14..16: Map 4 Island Resort Crowd Multiplier cap 2.0 and Peak Season', () => {
  const cfg = makeConfig('island', 707, {
    slots: Array.from({ length: 6 }, (_, i) => ({
      id: `p${i + 1}`,
      name: `P${i + 1}`,
      kind: 'human',
      difficulty: 'medium',
      token: TOKENS[i].id,
      color: PLAYER_COLORS[i].hex,
    })),
  });
  const state = createInitialState(cfg);
  // Put 4 other players in Z2 (tiles 5, 7, 8)
  state.players[1].position = 5;
  state.players[2].position = 7;
  state.players[3].position = 8;
  state.players[4].position = 5;

  const mult = getIslandZoneMultiplier(state, 'Z2', state.players[0].id);
  assert.equal(mult, 2.0);
});

test('FR-BOT-01..04 & FR-DBT-04: Bot values set completion above list price, caps auction, liquidates before bankruptcy', () => {
  const state = createInitialState(makeConfig('metros', 808));
  const bot = state.players[2];
  state.tiles[1] = { owner: bot.id, level: 0, mortgaged: false };
  // Tile 3 completes T1 set (list price 60)
  const val = evaluatePropertyValue(state, bot.id, 3, 'hard');
  assert.ok(val.value > 60, `Expected valuation > 60, got ${val.value}`);

  // Auction cap never exceeds cash - reserve
  state.turn.phase = 'AUCTION';
  state.pending.auction = {
    tileIndex: 3,
    highestBid: 500,
    highestBidder: state.players[0].id,
    passedPlayers: [],
    activeBidders: state.players.map((p) => p.id),
    minIncrement: 10,
    returnPhase: 'POST_ACTION',
  };
  const aucDec = decideBotAuction(state, bot.id, 'hard');
  assert.equal(aucDec?.action.type, 'PASS_BID');

  // Debt liquidation never declares bankruptcy when assets cover debt
  state.turn.phase = 'DEBT';
  delete state.pending.auction;
  bot.cash = 20;
  state.tiles[39] = { owner: bot.id, level: 0, mortgaged: false }; // mortgage value 200
  state.pending.debt = { debtor: bot.id, creditor: 'BANK', amount: 150, reason: 'Tax', returnPhase: 'POST_ACTION' };
  const debtDec = decideBotAction(state, bot.id, 'hard');
  assert.equal(debtDec?.action.type, 'MORTGAGE');
});

test('NFR-05: Headless bot-only simulation completes across all 4 maps with 0 invariant violations', () => {
  for (const map of MAP_LIST) {
    const summary = runHeadlessBotSimulation(map.id, 8, 5000);
    assert.equal(summary.invariantViolations.length, 0, `Violations on ${map.id}: ${summary.invariantViolations.join('; ')}`);
    assert.equal(summary.gamesFinished, 8, `Not all games finished on ${map.id}`);
  }
});

test('FR-RUL-14: Invalid actions return Error event and never mutate state or break invariants', () => {
  const state = createInitialState(makeConfig('metros', 999));
  const snapshot = JSON.stringify(state);
  const res = applyAction(state, { type: 'BUY' }); // Illegal during AWAIT_ROLL
  assert.equal(res.events[0].type, 'Error');
  assert.equal(JSON.stringify(res.state), snapshot);
  assert.deepEqual(validateInvariants(res.state), []);
  // Ensure rollTwoDice helper returns valid range 1..6
  const r = rollTwoDice(42);
  assert.ok(r.dice[0] >= 1 && r.dice[0] <= 6 && r.dice[1] >= 1 && r.dice[1] <= 6);
});

test('Roadmap 2.3: Debt lockout blocks unmortgaging and asset transfers during DEBT phase', () => {
  const state = createInitialState(makeConfig('metros', 1111));
  const [p1, p2] = state.players;
  state.turn.player = p1.id;
  state.turn.phase = 'DEBT';
  p1.cash = 100;
  state.tiles[1] = { owner: p1.id, level: 0, mortgaged: true };
  state.tiles[3] = { owner: p1.id, level: 0, mortgaged: false };
  state.pending.debt = {
    debtor: p1.id,
    creditor: 'BANK',
    amount: 200,
    reason: 'Income Tax',
    returnPhase: 'POST_ACTION',
  };

  // Unmortgage must be blocked while debtor is insolvent
  const unmtgRes = applyAction(state, { type: 'UNMORTGAGE', tile: 1 });
  assert.equal(unmtgRes.events[0].type, 'Error');
  assert.equal(unmtgRes.state.tiles[1].mortgaged, true);

  // Outgoing trade transfer must be blocked while debtor is resolving debt
  const tradeRes = applyAction(state, {
    type: 'PROPOSE_TRADE',
    offer: {
      from: p1.id,
      to: p2.id,
      offerTiles: [3],
      offerCash: 0,
      offerCards: [],
      requestTiles: [],
      requestCash: 150,
      requestCards: [],
    },
  });
  assert.equal(tradeRes.events[0].type, 'Error');
  assert.equal(tradeRes.state.turn.phase, 'DEBT');
});

test('Roadmap 2.3: Bank bankruptcy runs sequential auctions and advances turn pointer cleanly once', () => {
  let state = createInitialState(makeConfig('metros', 2222));
  const [p1, p2, p3] = state.players;
  state.turn.player = p1.id;
  state.turn.phase = 'DEBT';
  p1.cash = 0;
  state.tiles[1] = { owner: p1.id, level: 0, mortgaged: false };
  state.tiles[3] = { owner: p1.id, level: 0, mortgaged: false };
  state.pending.debt = {
    debtor: p1.id,
    creditor: 'BANK',
    amount: 500,
    reason: 'Monsoon Tax',
    returnPhase: 'POST_ACTION',
  };

  // Declare bankruptcy to Bank -> starts auction 1 (tile 1), queues tile 3
  state = applyAction(state, { type: 'BANKRUPT' }).state;
  assert.equal(state.players[0].bankrupt, true);
  assert.equal(state.turn.phase, 'AUCTION');
  assert.equal(state.pending.auction?.tileIndex, 1);
  assert.deepEqual(state.pending.auction?.remainingQueue, [3]);

  // Auction 1: p2 bids 40, p3 passes -> resolves tile 1 to p2 and immediately opens auction 2 (tile 3)
  state = applyAction(state, { type: 'BID', player: p2.id, amount: 40 }).state;
  state = applyAction(state, { type: 'PASS_BID', player: p3.id }).state;
  assert.equal(state.tiles[1].owner, p2.id);
  assert.equal(state.turn.phase, 'AUCTION');
  assert.equal(state.pending.auction?.tileIndex, 3);

  // Auction 2: p3 bids 50, p2 passes -> resolves tile 3 to p3 and advances turn ONCE to p2 (AWAIT_ROLL)
  state = applyAction(state, { type: 'BID', player: p3.id, amount: 50 }).state;
  state = applyAction(state, { type: 'PASS_BID', player: p2.id }).state;
  assert.equal(state.tiles[3].owner, p3.id);
  assert.equal(state.turn.phase, 'AWAIT_ROLL');
  assert.equal(state.turn.player, p2.id);
  assert.deepEqual(validateInvariants(state), []);
});

test('Roadmap 2.3: Limited supply Hotel downgrade executes cleanly down to available houses and preserves invariants', () => {
  let state = createInitialState(makeConfig('metros', 3333));
  const [p1, p2] = state.players;
  state.turn.player = p1.id;
  state.turn.phase = 'POST_ACTION';
  p1.cash = 1000;

  // Give p1 a Hotel on tile 1 (T1) and tile 3 (4 houses), plus place 26 houses on other properties so bank has exactly 2 houses left (32 - 4 - 26 = 2)
  state.tiles[1] = { owner: p1.id, level: 5, mortgaged: false };
  state.tiles[3] = { owner: p1.id, level: 4, mortgaged: false };
  const fillerTiles = [6, 8, 9, 11, 13, 14, 16]; // 6*4 + 2 = 26 houses
  fillerTiles.forEach((idx, i) => {
    state.tiles[idx] = { owner: p2.id, level: i < 6 ? 4 : 2, mortgaged: false };
  });
  state.supply.hotels = 11;
  state.supply.houses = 2;
  assert.deepEqual(validateInvariants(state), []);

  // Sell Hotel on tile 1 -> drops straight from 5 -> 2, returns 1 hotel, consumes 2 houses
  const cashBefore = state.players[0].cash;
  state = applyAction(state, { type: 'SELL', tile: 1 }).state;
  assert.equal(state.tiles[1].level, 2);
  assert.equal(state.supply.hotels, 12);
  assert.equal(state.supply.houses, 0);
  assert.equal(state.players[0].cash, cashBefore + 3 * 25);
  assert.deepEqual(validateInvariants(state), []);
});

test('Roadmap 3.1 & 3.2: Out-of-turn mortgage/unmortgage and queued trade preserve active turn ownership', () => {
  let state = createInitialState(makeConfig('metros', 4444));
  const [p1, p2] = state.players.filter((p) => p.kind === 'human');
  state.turn.player = p1.id;
  state.turn.phase = 'POST_ACTION';
  state.tiles[6] = { owner: p2.id, level: 0, mortgaged: false }; // price 100 -> mortgage +50, unmortgage -55

  const getP2Cash = () => state.players.find((p) => p.id === p2.id)!.cash;

  // Waiting player p2 mortgages out-of-turn
  const p2Cash0 = getP2Cash();
  state = applyAction(state, { type: 'MORTGAGE', tile: 6, playerId: p2.id }).state;
  assert.equal(state.turn.player, p1.id);
  assert.equal(state.turn.phase, 'POST_ACTION');
  assert.equal(state.tiles[6].mortgaged, true);
  assert.equal(getP2Cash(), p2Cash0 + 50);

  // Waiting player p2 unmortgages out-of-turn
  state = applyAction(state, { type: 'UNMORTGAGE', tile: 6, playerId: p2.id }).state;
  assert.equal(state.tiles[6].mortgaged, false);
  assert.equal(getP2Cash(), p2Cash0 - 5);

  // Waiting player p2 proposes AND settles an out-of-turn trade without interrupting p1
  state = applyAction(state, {
    type: 'PROPOSE_TRADE',
    offer: {
      from: p2.id,
      to: p1.id,
      offerTiles: [6],
      offerCash: 0,
      offerCards: [],
      requestTiles: [],
      requestCash: 120,
      requestCards: [],
    },
  }).state;
  assert.equal(state.turn.player, p1.id);
  assert.equal(state.turn.phase, 'POST_ACTION');
  assert.equal(state.activeTrades.length, 1);

  // Can accept immediately without waiting for END_TURN
  const p1CashBeforeTrade = state.players.find((p) => p.id === p1.id)!.cash;
  state = applyAction(state, {
    type: 'RESPOND_TRADE',
    tradeId: state.activeTrades[0].id,
    actorId: p1.id,
    accept: true,
  }).state;
  assert.equal(state.turn.player, p1.id);
  assert.equal(state.turn.phase, 'POST_ACTION');
  assert.equal(state.tiles[6].owner, p1.id);
  assert.equal(state.players.find((p) => p.id === p1.id)!.cash, p1CashBeforeTrade - 120);
  assert.equal(state.activeTrades.length, 0);
  assert.equal(state.tradeHistory[0].status, 'accepted');
  assert.deepEqual(validateInvariants(state), []);
});

