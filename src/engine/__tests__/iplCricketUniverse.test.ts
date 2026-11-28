import assert from 'node:assert/strict';
import test from 'node:test';
import { RoomManager } from '../../../server/roomManager';
import { getDeckCardIdsForMap } from '../../data/decks';
import { getMapById, MAP_LIST } from '../../data/maps';
import { ensureIplState, triggerIplEvent } from '../../ipl/iplEventEngine';
import { IPL_EVENTS } from '../../ipl/iplEvents';
import { IPL_MAP_ID } from '../../ipl/iplTheme';
import { applyAction, createInitialState } from '../reducer';
import { calculateRent } from '../rent';
import type { MatchConfig } from '../types';
import type { ServerMessage } from '../../network/types';

function makeIplConfig(seed = 2026): MatchConfig {
  return {
    mapId: IPL_MAP_ID,
    seed,
    turnOrder: 'random',
    houseRules: {
      freeParkingJackpot: true,
      doubleRentFullSet: true,
      auctions: true,
      startingCash: 1500,
      turnTimerSeconds: null,
      limitedSupply: true,
      roundLimit: null,
      salary: 200,
    },
    slots: [
      { id: 'p1', name: 'Virat', kind: 'human', difficulty: 'medium', token: 'crown', color: '#DC2626' },
      { id: 'p2', name: 'Rohit', kind: 'human', difficulty: 'medium', token: 'rocket', color: '#2563EB' },
    ],
  };
}

test('IPL-01: Map 6 is registered with 40 spaces, 8 groups, and isolated IPL decks', () => {
  assert.equal(MAP_LIST.length, 6);
  const map = getMapById(IPL_MAP_ID);
  assert.ok(map);
  assert.equal(map.id, 'ipl-cricket-universe');
  assert.equal(map.name, 'IPL Cricket Universe');
  assert.equal(map.tileCount, 40);
  assert.equal(map.groups.length, 8);
  assert.equal(map.tiles[0].name, 'Season Opener');
  assert.equal(map.tiles[10].name, 'Dugout');
  assert.equal(map.tiles[20].name, 'Fan Zone');
  assert.equal(map.tiles[30].name, 'Match Suspension');

  const chanceIds = getDeckCardIdsForMap(IPL_MAP_ID, 'chance');
  const chestIds = getDeckCardIdsForMap(IPL_MAP_ID, 'chest');
  assert.ok(chanceIds.length >= 12);
  assert.ok(chestIds.length >= 10);
  assert.ok(chanceIds.every((id) => id.startsWith('IPL_C')));
  assert.ok(chestIds.every((id) => id.startsWith('IPL_H')));
});

test('IPL-02: IPL events are balanced (positive & negative), deduplicated, and respect Free Hit shield', () => {
  const positives = IPL_EVENTS.filter((e) => e.tone === 'positive' || e.tone === 'gold');
  const negatives = IPL_EVENTS.filter((e) => e.tone === 'negative');
  assert.ok(positives.length >= 10);
  assert.ok(negatives.length >= 5);

  const state = createInitialState(makeIplConfig());
  const p1 = state.players[0];
  const startCash = p1.cash;

  // Trigger a specific positive event with dedupeKey
  const evs1: any[] = [];
  const res1 = triggerIplEvent(state, p1.id, { eventId: 'MD_WIN_MATCH', dedupeKey: 'test_dedupe_1' }, evs1);
  assert.equal(res1.triggered, true);
  assert.equal(p1.cash, startCash + 120);

  // Duplicate key must NOT execute again
  const evs2: any[] = [];
  const res2 = triggerIplEvent(state, p1.id, { eventId: 'MD_WIN_MATCH', dedupeKey: 'test_dedupe_1' }, evs2);
  assert.equal(res2.triggered, false);
  assert.equal(p1.cash, startCash + 120);

  // Grant Free Hit shield and verify negative event is waived and shield consumed
  triggerIplEvent(state, p1.id, { eventId: 'PP_FEE_WAIVER', dedupeKey: 'shield_grant' }, []);
  assert.equal(state.iplState?.penaltyShield[p1.id], 1);

  const cashBeforePenalty = p1.cash;
  triggerIplEvent(state, p1.id, { eventId: 'MD_LOSE_MATCH', dedupeKey: 'shield_use' }, []);
  assert.equal(p1.cash, cashBeforePenalty);
  assert.equal(state.iplState?.penaltyShield[p1.id], 0);
});

test('IPL-03: Powerplay rent boost & buy discount apply accurately and expire after single use', () => {
  const state = createInitialState(makeIplConfig());
  const p1 = state.players[0];
  const p2 = state.players[1];

  // Give p1 Wankhede Stadium (tile 32, price 300) and grant p1 Powerplay Double Rent
  state.tiles[32] = { owner: p1.id, level: 0, mortgaged: false };
  const baseRent = calculateRent(state, 32, p2.id).total;
  assert.ok(baseRent > 0);

  triggerIplEvent(state, p1.id, { eventId: 'PP_DOUBLE_RENT', dedupeKey: 'pp_rent_1' }, []);
  const boosted = calculateRent(state, 32, p2.id);
  assert.equal(boosted.total, baseRent * 2);
  // Must expire immediately after single use
  assert.equal(state.iplState?.powerplayRentBoost[p1.id], undefined);
  assert.equal(calculateRent(state, 32, p2.id).total, baseRent);

  // Test 25% buy discount on Eden Gardens (tile 18, price 180 -> 135)
  ensureIplState(state);
  triggerIplEvent(state, p1.id, { eventId: 'AUC_SMART_BARGAIN', dedupeKey: 'pp_buy_1' }, []);
  state.turn.player = p1.id;
  state.turn.phase = 'AWAIT_BUY_DECISION';
  p1.position = 18;
  const cashBeforeBuy = p1.cash;
  const buyRes = applyAction(state, { type: 'BUY' });
  assert.equal(buyRes.state.tiles[18]?.owner, p1.id);
  const p1After = buyRes.state.players.find((p) => p.id === p1.id)!;
  assert.equal(p1After.cash, cashBeforeBuy - 135);
  assert.equal(buyRes.state.iplState?.buyDiscount[p1.id], undefined);
});

test('IPL-04: Multiplayer RoomManager creates, joins, and starts IPL Cricket Universe cleanly', () => {
  const rm = new RoomManager();
  const hostMsgs: ServerMessage[] = [];
  const guestMsgs: ServerMessage[] = [];
  rm.registerSink({ id: 'c1', send: (m) => hostMsgs.push(m) });
  rm.registerSink({ id: 'c2', send: (m) => guestMsgs.push(m) });

  rm.handleMessage('c1', {
    type: 'CREATE_ROOM',
    payload: { playerName: 'Dhoni', mapId: IPL_MAP_ID, token: 'crown', color: '#EAB308' },
  });
  const created = hostMsgs.find((m) => m.type === 'ROOM_JOINED');
  assert.ok(created && created.type === 'ROOM_JOINED');
  const room = created.payload.room;
  assert.equal(room.mapId, IPL_MAP_ID);

  rm.handleMessage('c2', {
    type: 'JOIN_ROOM',
    payload: { roomCode: room.code, playerName: 'Kohli', token: 'rocket', color: '#DC2626' },
  });
  const joined = guestMsgs.find((m) => m.type === 'ROOM_JOINED');
  assert.ok(joined && joined.type === 'ROOM_JOINED');
  assert.equal(joined.payload.room.mapId, IPL_MAP_ID);

  rm.handleMessage('c2', { type: 'UPDATE_SELF', payload: { ready: true } });
  rm.handleMessage('c1', { type: 'START_GAME', payload: {} });
  const stateMsg = hostMsgs.find((m) => m.type === 'GAME_STATE');
  assert.ok(stateMsg && stateMsg.type === 'GAME_STATE');
  assert.equal(stateMsg.payload.gameState.map, IPL_MAP_ID);
  assert.equal(stateMsg.payload.gameState.players.length, 2);
  rm.destroy();
});

test('IPL-05: Existing 5 maps remain untouched and have no IPL state leakage', () => {
  const existingIds = ['metros', 'india', 'neotokyo', 'island', 'kmitians-only'] as const;
  for (const id of existingIds) {
    const map = getMapById(id);
    assert.ok(map, `Missing existing map ${id}`);
    const st = createInitialState({
      ...makeIplConfig(),
      mapId: id,
    });
    assert.equal(st.iplState, undefined, `Unexpected iplState on ${id}`);
  }
});
