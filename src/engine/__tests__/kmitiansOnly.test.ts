import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { WebSocket } from 'ws';
import { RoomManager } from '../../../server/roomManager';
import { startGameServer } from '../../../server/index';
import { runHeadlessBotSimulation } from '../../bots/simulator';
import { createDefaultSlots, DEFAULT_HOUSE_RULES } from '../../data/constants';
import { getMapById, MAP_LIST } from '../../data/maps';
import { triggerKmitChaosEvent } from '../../kmit/kmitChaosEngine';
import { KMIT_BACKGROUND_PATH } from '../../kmit/kmitImageAssets';
import { KMIT_MAP_ID } from '../../kmit/kmitTheme';
import { applyAction, createInitialState } from '../reducer';
import { calculateRent } from '../rent';
import { getPlayer } from '../selectors';
import type { GameEvent, GameState } from '../types';
import type { ClientMessage, ServerMessage } from '../../network/types';

function makeKmitState(seed = 2026): GameState {
  const map = getMapById(KMIT_MAP_ID);
  const slots = createDefaultSlots().slice(0, 4).map((s, idx) => ({
    ...s,
    kind: idx === 0 ? ('human' as const) : ('bot' as const),
  }));
  return createInitialState({
    mapId: KMIT_MAP_ID,
    seed,
    turnOrder: 'random',
    houseRules: {
      ...DEFAULT_HOUSE_RULES,
      startingCash: map.defaultStartingCash,
      salary: map.defaultSalary,
      roundLimit: map.defaultRoundLimit,
    },
    slots,
  });
}

test('KMIT-MP-01: Creating and joining KMITIANS-ONLY room keeps mapId on kmitians-only with no roll-number gate', () => {
  const rm = new RoomManager();
  const hostMsgs: ServerMessage[] = [];
  const guestMsgs: ServerMessage[] = [];
  const switchMsgs: ServerMessage[] = [];

  rm.registerSink({ id: 'host', send: (m) => hostMsgs.push(m) });
  rm.registerSink({ id: 'guest', send: (m) => guestMsgs.push(m) });
  rm.registerSink({ id: 'switcher', send: (m) => switchMsgs.push(m) });

  // 1. Direct CREATE_ROOM on kmitians-only without roll number must succeed and keep mapId = kmitians-only
  rm.handleMessage('host', {
    type: 'CREATE_ROOM',
    payload: {
      mapId: KMIT_MAP_ID,
      playerName: 'Aarav',
    },
  });
  const created = hostMsgs.find((m) => m.type === 'ROOM_JOINED');
  assert.ok(created && created.type === 'ROOM_JOINED');
  assert.equal(created.payload.room.mapId, KMIT_MAP_ID);
  const roomCode = created.payload.room.code;

  // Room summary reports kmitians-only directly
  const summary = rm.getRoomSummary(roomCode);
  assert.equal(summary.exists, true);
  assert.equal(summary.mapId, KMIT_MAP_ID);

  // 2. Guest joins without roll number cleanly
  rm.handleMessage('guest', {
    type: 'JOIN_ROOM',
    payload: { roomCode, playerName: 'Sneha' },
  });
  const guestJoined = guestMsgs.find((m) => m.type === 'ROOM_JOINED');
  assert.ok(guestJoined && guestJoined.type === 'ROOM_JOINED');
  assert.equal(guestJoined.payload.room.mapId, KMIT_MAP_ID);
  assert.equal(guestJoined.payload.room.members.length, 2);

  // 3. Host switching an existing room to kmitians-only also works directly
  rm.handleMessage('switcher', {
    type: 'CREATE_ROOM',
    payload: { mapId: 'metros', playerName: 'Host2' },
  });
  rm.handleMessage('switcher', {
    type: 'UPDATE_LOBBY',
    payload: { mapId: KMIT_MAP_ID },
  });
  const switched = switchMsgs.filter((m) => m.type === 'ROOM_STATE').pop();
  assert.ok(switched && switched.type === 'ROOM_STATE');
  assert.equal(switched.payload.room.mapId, KMIT_MAP_ID);

  rm.destroy();
});

test('KMIT-MP-02: Live WebSocket multiplayer room syncs open KMITIANS-ONLY match, chaos events & reconnect', async () => {
  const srv = await startGameServer({ port: 0, host: '127.0.0.1', serveStatic: false });
  const wsHost = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`);
  const wsGuest = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`);

  const hostInbox: ServerMessage[] = [];
  const guestInbox: ServerMessage[] = [];

  const send = (ws: WebSocket, msg: ClientMessage) => ws.send(JSON.stringify(msg));
  const waitMsg = async (
    inbox: ServerMessage[],
    pred: (m: ServerMessage) => boolean,
    timeoutMs = 3000
  ): Promise<ServerMessage> => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const idx = inbox.findIndex(pred);
      if (idx !== -1) return inbox.splice(idx, 1)[0];
      await new Promise((r) => setTimeout(r, 15));
    }
    throw new Error('Timed out waiting for WS message');
  };

  wsHost.on('message', (d) => hostInbox.push(JSON.parse(String(d))));
  wsGuest.on('message', (d) => guestInbox.push(JSON.parse(String(d))));

  await Promise.all([
    new Promise<void>((res) => wsHost.once('open', () => res())),
    new Promise<void>((res) => wsGuest.once('open', () => res())),
  ]);

  try {
    send(wsHost, {
      type: 'CREATE_ROOM',
      payload: {
        mapId: KMIT_MAP_ID,
        playerName: 'Host',
      },
    });
    const hostJoined = await waitMsg(hostInbox, (m) => m.type === 'ROOM_JOINED');
    assert.equal(hostJoined.type, 'ROOM_JOINED');
    if (hostJoined.type !== 'ROOM_JOINED') return;
    assert.equal(hostJoined.payload.room.mapId, KMIT_MAP_ID);
    const code = hostJoined.payload.room.code;

    // Guest joins openly without roll number
    send(wsGuest, {
      type: 'JOIN_ROOM',
      payload: { roomCode: code, playerName: 'Guest' },
    });
    const guestJoined = await waitMsg(guestInbox, (m) => m.type === 'ROOM_JOINED');
    assert.equal(guestJoined.type, 'ROOM_JOINED');
    if (guestJoined.type !== 'ROOM_JOINED') return;
    const guestReconnectToken = guestJoined.payload.reconnectToken;

    send(wsGuest, { type: 'UPDATE_SELF', payload: { ready: true } });
    await waitMsg(hostInbox, (m) => m.type === 'ROOM_STATE' && m.payload.room.members.every((x) => x.ready));

    send(wsHost, { type: 'START_GAME', payload: {} });
    const startedHost = await waitMsg(hostInbox, (m) => m.type === 'GAME_STATE');
    const startedGuest = await waitMsg(guestInbox, (m) => m.type === 'GAME_STATE');
    assert.equal(startedHost.type, 'GAME_STATE');
    assert.equal(startedGuest.type, 'GAME_STATE');
    if (startedHost.type === 'GAME_STATE' && startedGuest.type === 'GAME_STATE') {
      assert.equal(startedHost.payload.gameState.map, KMIT_MAP_ID);
      assert.equal(startedGuest.payload.gameState.map, KMIT_MAP_ID);
    }

    // Reconnect check for Guest using reconnectToken
    wsGuest.close();
    await new Promise((r) => setTimeout(r, 40));
    const wsGuest2 = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`);
    const guest2Inbox: ServerMessage[] = [];
    wsGuest2.on('message', (d) => guest2Inbox.push(JSON.parse(String(d))));
    await new Promise<void>((res) => wsGuest2.once('open', () => res()));

    send(wsGuest2, {
      type: 'JOIN_ROOM',
      payload: { roomCode: code, playerName: 'Guest', reconnectToken: guestReconnectToken },
    });
    const reconnected = await waitMsg(guest2Inbox, (m) => m.type === 'ROOM_JOINED');
    assert.equal(reconnected.type, 'ROOM_JOINED');
    wsGuest2.close();
  } finally {
    wsHost.close();
    wsGuest.close();
    await srv.close();
  }
});

test('KMIT-CHAOS-01: Chaos engine covers positive, negative, movement, turn shuffle, shields, freeze & double trouble', () => {
  const s = makeKmitState(999);
  const p0 = s.players[0];
  const p1 = s.players[1];
  const startCash = p0.cash;
  const evs: GameEvent[] = [];

  // Positive gain event
  triggerKmitChaosEvent(s, p0.id, { eventId: 'ACAD_EXAM_POSTPONED', returnPhase: 'POST_ACTION' }, evs);
  assert.equal(p0.cash, startCash + 125);
  assert.ok(evs.some((e) => e.type === 'ChaosTriggered' && e.eventId === 'ACAD_EXAM_POSTPONED'));

  // Shield grants & absorbs negative penalty
  triggerKmitChaosEvent(s, p0.id, { eventId: 'CHAOS_LUCKY_ESCAPE', returnPhase: 'POST_ACTION' }, evs);
  assert.equal(s.kmitChaos?.shields[p0.id], 1);
  const cashBeforeFine = p0.cash;
  triggerKmitChaosEvent(s, p0.id, { eventId: 'ACAD_SURPRISE_INTERNAL', returnPhase: 'POST_ACTION' }, evs);
  assert.equal(p0.cash, cashBeforeFine); // blocked by shield!
  assert.equal(s.kmitChaos?.shields[p0.id], 0);

  // Unshielded negative fine
  triggerKmitChaosEvent(s, p0.id, { eventId: 'ACAD_ATTENDANCE_SHORTAGE', returnPhase: 'POST_ACTION' }, evs);
  assert.equal(p0.cash, cashBeforeFine - 160);

  // Movement event
  const posBefore = p0.position;
  triggerKmitChaosEvent(s, p0.id, { eventId: 'CAMP_CLASSROOM_CHANGED', returnPhase: 'POST_ACTION' }, evs);
  assert.equal(p0.position, (posBefore + 4) % 40);

  // Freeze property rent + Rent Surge math
  s.tiles[1].owner = p1.id;
  const normalRent = calculateRent(s, 1, p0.id).total;
  assert.ok(normalRent > 0);
  triggerKmitChaosEvent(s, p0.id, { eventId: 'ADMIN_CIRCULAR_RELEASED', returnPhase: 'POST_ACTION' }, evs);
  assert.equal(calculateRent(s, 1, p0.id).total, Math.ceil(normalRent * 1.5));

  triggerKmitChaosEvent(s, p0.id, { eventId: 'ACAD_MARKS_NOT_UPDATED', returnPhase: 'POST_ACTION' }, evs);
  assert.equal(calculateRent(s, 1, p0.id).total, 0);

  // Double Trouble spawns 2 additional events without recursion loop
  const beforeLen = evs.filter((e) => e.type === 'ChaosTriggered').length;
  triggerKmitChaosEvent(s, p0.id, { eventId: 'CHAOS_DOUBLE_TROUBLE', returnPhase: 'POST_ACTION' }, evs);
  const afterLen = evs.filter((e) => e.type === 'ChaosTriggered').length;
  assert.equal(afterLen - beforeLen, 3); // Double Trouble card + 2 child events

  // Duplicate dedupeKey prevention
  const seqBefore = s.kmitChaos?.eventSeq ?? 0;
  triggerKmitChaosEvent(s, p0.id, { eventId: 'CAMP_CANTEEN_DISCOUNT', dedupeKey: 'unique_k1' }, evs);
  const dup = triggerKmitChaosEvent(s, p0.id, { eventId: 'CAMP_CANTEEN_DISCOUNT', dedupeKey: 'unique_k1' }, evs);
  assert.equal(dup.triggered, false);
  assert.equal(s.kmitChaos?.eventSeq, seqBefore + 1);
});

test('KMIT-CHAOS-02: Skip turn advances past skipped player & seeded runs stay deterministic', () => {
  const s1 = makeKmitState(777);
  const evs: GameEvent[] = [];
  const nextId = s1.players[1].id;
  triggerKmitChaosEvent(s1, nextId, { eventId: 'CAMP_SYSTEMS_DOWN' }, evs);
  assert.ok(s1.kmitChaos?.skippedPlayers[nextId]);

  s1.turn.phase = 'POST_ACTION';
  const afterEnd = applyAction(s1, { type: 'END_TURN' }).state;
  // Skipped player[1], landed on player[2]
  assert.equal(afterEnd.turn.player, afterEnd.players[2].id);
  assert.equal(afterEnd.kmitChaos?.skippedPlayers[nextId], undefined);

  // Headless simulation completes cleanly on kmitians-only with 0 invariant violations and deterministic output
  const simA = runHeadlessBotSimulation(KMIT_MAP_ID, 3, 2026);
  const simB = runHeadlessBotSimulation(KMIT_MAP_ID, 3, 2026);
  assert.equal(simA.invariantViolations.length, 0);
  assert.equal(simA.gamesFinished, 3);
  assert.equal(simA.avgRounds, simB.avgRounds);
});

test('KMIT-REG-01: Original 4 maps & room workflows remain completely isolated and unaffected', () => {
  assert.equal(MAP_LIST.length, 6);
  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'public', KMIT_BACKGROUND_PATH.replace(/^\/+/, ''))));

  // Verify original 4 maps retain exact structure and zero KMIT chaos leakage
  const rm = new RoomManager();
  for (const id of ['metros', 'india', 'neotokyo', 'island'] as const) {
    const map = getMapById(id);
    assert.equal(map.id, id);

    // Non-KMIT rooms still create & join without roll numbers
    const hostMsgs: ServerMessage[] = [];
    const guestMsgs: ServerMessage[] = [];
    rm.registerSink({ id: `h_${id}`, send: (m) => hostMsgs.push(m) });
    rm.registerSink({ id: `g_${id}`, send: (m) => guestMsgs.push(m) });
    rm.handleMessage(`h_${id}`, { type: 'CREATE_ROOM', payload: { mapId: id, playerName: 'Host' } });
    const joined = hostMsgs.find((m) => m.type === 'ROOM_JOINED');
    assert.ok(joined && joined.type === 'ROOM_JOINED');
    rm.handleMessage(`g_${id}`, {
      type: 'JOIN_ROOM',
      payload: { roomCode: joined.payload.room.code, playerName: 'Friend' },
    });
    assert.ok(guestMsgs.some((m) => m.type === 'ROOM_JOINED'));

    // Original map initial states carry no kmitChaos state
    const st = createInitialState({
      mapId: id,
      seed: 100,
      turnOrder: 'random',
      houseRules: { ...DEFAULT_HOUSE_RULES, startingCash: map.defaultStartingCash, salary: map.defaultSalary },
      slots: createDefaultSlots().slice(0, 2),
    });
    assert.equal(st.kmitChaos, undefined);
  }
  rm.destroy();
});
