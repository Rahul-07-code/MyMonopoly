import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { WebSocket } from 'ws';
import { startGameServer } from '../../../server/index';
import { RoomManager } from '../../../server/roomManager';
import { buildMovementPath, getTileGridPlacement, getTokenPercentPosition } from '../../board/board2dMath';
import { DEFAULT_HOUSE_RULES, PLAYER_COLORS, TOKENS } from '../../data/constants';
import { MAP_LIST, getMapById } from '../../data/maps';
import { applyAction, createInitialState } from '../reducer';
import { validateInvariants } from '../selectors';
import type { MapId, MatchConfig, PlayerSlotConfig } from '../types';
import {
  buildInviteUrl,
  generateRoomCode,
  generateSessionToken,
  isValidRoomCode,
  normaliseRoomCode,
} from '../../network/roomCode';
import type { ServerMessage } from '../../network/types';

function makeConfig(mapId: MapId = 'metros', seed = 5555): MatchConfig {
  const map = getMapById(mapId);
  const slots: PlayerSlotConfig[] = [
    { id: 'p1', name: 'Alice', kind: 'human', difficulty: 'medium', token: TOKENS[0].id, color: PLAYER_COLORS[0].hex },
    { id: 'p2', name: 'Bob', kind: 'human', difficulty: 'medium', token: TOKENS[1].id, color: PLAYER_COLORS[1].hex },
    { id: 'p3', name: 'Carol', kind: 'human', difficulty: 'medium', token: TOKENS[2].id, color: PLAYER_COLORS[2].hex },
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
  };
}

// ─── Room Code & URL Helpers ──────────────────────────────────────────────────

test('NET-01: Room code helpers handle case-insensitive and whitespace-tolerant inputs', () => {
  for (let i = 0; i < 20; i++) {
    const code = generateRoomCode();
    assert.equal(code.length, 6);
    assert.equal(isValidRoomCode(code), true);
  }
  assert.equal(normaliseRoomCode('  kmit 42  '), 'KMIT42');
  assert.equal(isValidRoomCode('kmit 42'), true);
  assert.equal(isValidRoomCode('AB'), false);
  assert.equal(generateSessionToken().length, 32);

  const invite = buildInviteUrl('kmit 42', 'http://192.168.1.5:3000/');
  assert.equal(invite, 'http://192.168.1.5:3000/?room=KMIT42');
});

// ─── 2D Board Geometry Tests ──────────────────────────────────────────────────

test('2D-01: All 4 maps place every tile on unique CSS Grid coordinates and valid token % positions', () => {
  for (const map of MAP_LIST) {
    const seen = new Set<string>();
    for (let i = 0; i < map.tileCount; i++) {
      const p = getTileGridPlacement(i, map);
      const key = `${p.row},${p.col}`;
      assert.ok(!seen.has(key), `Overlapping 2D grid cell on ${map.id} tile ${i}: ${key}`);
      seen.add(key);

      for (let slot = 0; slot < 8; slot++) {
        const pos = getTokenPercentPosition(i, slot, 8, false, map.tiles[i].kind === 'jail', map);
        assert.ok(pos.leftPct > 0 && pos.leftPct < 100, `leftPct out of bounds on ${map.id}`);
        assert.ok(pos.topPct > 0 && pos.topPct < 100, `topPct out of bounds on ${map.id}`);
      }
    }
    assert.equal(seen.size, map.tileCount);
  }
});

// ─── RoomManager Unit Tests ───────────────────────────────────────────────────

test('NET-02: RoomManager enforces validation, unique names/tokens, turn rules, and reconnection', () => {
  const rm = new RoomManager();
  const hostMsgs: ServerMessage[] = [];
  const guestMsgs: ServerMessage[] = [];
  const guest2Msgs: ServerMessage[] = [];

  rm.registerSink({ id: 'host', send: (m) => hostMsgs.push(m) });
  rm.registerSink({ id: 'guest', send: (m) => guestMsgs.push(m) });
  rm.registerSink({ id: 'guest2', send: (m) => guest2Msgs.push(m) });

  // 1. Create room (maxPlayers = 2)
  rm.handleMessage('host', {
    type: 'CREATE_ROOM',
    payload: { roomName: 'LAN Party', maxPlayers: 2, playerName: 'Rahul', mapId: 'metros' },
  });
  const hostJoined = hostMsgs.find((m) => m.type === 'ROOM_JOINED');
  assert.ok(hostJoined && hostJoined.type === 'ROOM_JOINED');
  const code = hostJoined.payload.room.code;

  // 2. Unknown room error
  rm.handleMessage('guest', {
    type: 'JOIN_ROOM',
    payload: { roomCode: 'NOPE99', playerName: 'Sam' },
  });
  assert.ok(guestMsgs.some((m) => m.type === 'ERROR' && m.payload.code === 'ROOM_NOT_FOUND'));
  guestMsgs.length = 0;

  // 3. Join with lowercase + whitespace & duplicate name
  rm.handleMessage('guest', {
    type: 'JOIN_ROOM',
    payload: { roomCode: ` ${code.toLowerCase()} `, playerName: 'Rahul' },
  });
  const guestJoined = guestMsgs.find((m) => m.type === 'ROOM_JOINED');
  assert.ok(guestJoined && guestJoined.type === 'ROOM_JOINED');
  assert.notEqual(guestJoined.payload.room.members[1].name, 'Rahul', 'Duplicate username should be disambiguated');
  assert.notEqual(guestJoined.payload.room.members[1].token, guestJoined.payload.room.members[0].token);
  assert.notEqual(guestJoined.payload.room.members[1].color, guestJoined.payload.room.members[0].color);
  const guestReconnectToken = guestJoined.payload.reconnectToken;

  // 4. Full room rejection
  rm.handleMessage('guest2', {
    type: 'JOIN_ROOM',
    payload: { roomCode: code, playerName: 'Extra' },
  });
  assert.ok(guest2Msgs.some((m) => m.type === 'ERROR' && m.payload.code === 'ROOM_FULL'));

  // 5. Start game requires guest ready
  rm.handleMessage('host', { type: 'START_GAME', payload: {} });
  assert.ok(hostMsgs.some((m) => m.type === 'ERROR' && m.payload.code === 'PLAYERS_NOT_READY'));

  // 6. Guest marks ready -> Host starts game
  rm.handleMessage('guest', { type: 'UPDATE_SELF', payload: { ready: true } });
  rm.handleMessage('host', { type: 'START_GAME', payload: {} });
  const startedMsg = [...hostMsgs].reverse().find((m) => m.type === 'GAME_STATE');
  assert.ok(startedMsg && startedMsg.type === 'GAME_STATE');
  const activeSlot = startedMsg.payload.gameState.turn.player;

  // 7. Out-of-turn action blocked authoritatively
  const wrongSink = activeSlot === hostJoined.payload.slotId ? 'guest' : 'host';
  const wrongMsgs = wrongSink === 'guest' ? guestMsgs : hostMsgs;
  const beforeErrCount = wrongMsgs.filter((m) => m.type === 'ERROR' && m.payload.code === 'ACTION_FORBIDDEN').length;
  rm.handleMessage(wrongSink, { type: 'GAME_ACTION', payload: { action: { type: 'ROLL' } } });
  assert.equal(
    wrongMsgs.filter((m) => m.type === 'ERROR' && m.payload.code === 'ACTION_FORBIDDEN').length,
    beforeErrCount + 1
  );

  // 8. Reconnect mid-match without duplicating player record
  rm.unregisterSink('guest');
  const guestNewMsgs: ServerMessage[] = [];
  rm.registerSink({ id: 'guest_reconnected', send: (m) => guestNewMsgs.push(m) });
  rm.handleMessage('guest_reconnected', {
    type: 'JOIN_ROOM',
    payload: { roomCode: code, playerName: 'Rahul', reconnectToken: guestReconnectToken },
  });
  const rejoined = guestNewMsgs.find((m) => m.type === 'ROOM_JOINED');
  assert.ok(rejoined && rejoined.type === 'ROOM_JOINED');
  assert.equal(rejoined.payload.room.members.length, 2, 'Reconnection must not duplicate player records');
  assert.equal(rejoined.payload.slotId, guestJoined.payload.slotId);

  rm.destroy();
});

// ─── Live HTTP + WebSocket LAN Server Integration Test ─────────────────────────

function httpGetJson(url: string): Promise<{ status: number; body: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        resolve({ status: res.statusCode ?? 0, body: JSON.parse(data) as Record<string, unknown> });
      });
    }).on('error', reject);
  });
}

function connectWs(url: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

function waitForMsg<T extends ServerMessage['type']>(
  ws: WebSocket,
  type: T
): Promise<Extract<ServerMessage, { type: T }>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${type}`)), 4000);
    const handler = (raw: Buffer | string) => {
      const msg = JSON.parse(raw.toString()) as ServerMessage;
      if (msg.type === type) {
        clearTimeout(timer);
        ws.off('message', handler);
        resolve(msg as Extract<ServerMessage, { type: T }>);
      }
    };
    ws.on('message', handler);
  });
}

test('NET-03: Live Express + WebSocket LAN server syncs room creation, join, game roll, and reconnect', async () => {
  const srv = await startGameServer({ port: 0, host: '0.0.0.0', serveStatic: false });
  const baseHttp = `http://127.0.0.1:${srv.port}`;
  const wsUrl = `ws://127.0.0.1:${srv.port}/ws`;

  try {
    const health = await httpGetJson(`${baseHttp}/api/health`);
    assert.equal(health.status, 200);
    assert.equal(health.body.ok, true);

    const wsA = await connectWs(wsUrl);
    const wsB = await connectWs(wsUrl);

    // Host A creates room
    const aJoinedP = waitForMsg(wsA, 'ROOM_JOINED');
    wsA.send(JSON.stringify({
      type: 'CREATE_ROOM',
      payload: { roomName: 'WiFi Test', maxPlayers: 4, playerName: 'HostA', mapId: 'metros' },
    }));
    const aJoined = await aJoinedP;
    const roomCode = aJoined.payload.room.code;

    // HTTP room lookup confirms room exists
    const lookup = await httpGetJson(`${baseHttp}/api/rooms/${roomCode}`);
    assert.equal(lookup.status, 200);
    assert.equal(lookup.body.exists, true);

    // Guest B joins via room code
    const bJoinedP = waitForMsg(wsB, 'ROOM_JOINED');
    const aRoomUpdatedP = waitForMsg(wsA, 'ROOM_STATE');
    wsB.send(JSON.stringify({
      type: 'JOIN_ROOM',
      payload: { roomCode: roomCode.toLowerCase(), playerName: 'FriendB' },
    }));
    const [bJoined, aRoomUpdated] = await Promise.all([bJoinedP, aRoomUpdatedP]);
    assert.equal(bJoined.payload.room.members.length, 2);
    assert.equal(aRoomUpdated.payload.room.members.length, 2);

    // Guest B readies, Host A starts match
    const aReadyP = waitForMsg(wsA, 'ROOM_STATE');
    wsB.send(JSON.stringify({ type: 'UPDATE_SELF', payload: { ready: true } }));
    await aReadyP;

    const aStateP = waitForMsg(wsA, 'GAME_STATE');
    const bStateP = waitForMsg(wsB, 'GAME_STATE');
    wsA.send(JSON.stringify({ type: 'START_GAME', payload: {} }));
    const [aState, bState] = await Promise.all([aStateP, bStateP]);
    assert.deepEqual(aState.payload.gameState, bState.payload.gameState);

    // Active player rolls dice; both clients receive identical updated position
    const activeSlot = aState.payload.gameState.turn.player;
    const activeWs = activeSlot === aJoined.payload.slotId ? wsA : wsB;

    const aRollP = waitForMsg(wsA, 'GAME_STATE');
    const bRollP = waitForMsg(wsB, 'GAME_STATE');
    activeWs.send(JSON.stringify({ type: 'GAME_ACTION', payload: { action: { type: 'ROLL' } } }));
    const [aAfterRoll, bAfterRoll] = await Promise.all([aRollP, bRollP]);
    assert.deepEqual(aAfterRoll.payload.gameState, bAfterRoll.payload.gameState);
    assert.ok(aAfterRoll.payload.gameState.turn.rolledThisTurn);

    // Friend B disconnects and reconnects over WebSocket using reconnectToken
    wsB.close();
    const wsB2 = await connectWs(wsUrl);
    const b2JoinedP = waitForMsg(wsB2, 'ROOM_JOINED');
    wsB2.send(JSON.stringify({
      type: 'JOIN_ROOM',
      payload: {
        roomCode,
        playerName: 'FriendB',
        reconnectToken: bJoined.payload.reconnectToken,
      },
    }));
    const b2Joined = await b2JoinedP;
    assert.equal(b2Joined.payload.room.members.length, 2);
    assert.equal(b2Joined.payload.slotId, bJoined.payload.slotId);
    assert.ok(b2Joined.payload.gameState);
    assert.deepEqual(b2Joined.payload.gameState.players, aAfterRoll.payload.gameState.players);
    assert.deepEqual(b2Joined.payload.gameState.tiles, aAfterRoll.payload.gameState.tiles);
    assert.deepEqual(b2Joined.payload.gameState.turn, aAfterRoll.payload.gameState.turn);
    assert.ok(b2Joined.payload.gameState.log.some((e: { message: string }) => e.message.includes('reconnected to the game')));

    wsA.close();
    wsB2.close();
  } finally {
    await srv.close();
  }
});

// ─── Game Logic Audit Regression Tests ────────────────────────────────────────

test('AUDIT-01: Multi-creditor payEach debt settles each rival cleanly', () => {
  let state = createInitialState(makeConfig('metros', 8101));
  const [p1, p2, p3] = state.players;
  state.turn.player = p1.id;
  state.turn.phase = 'DEBT';
  p1.cash = 10;
  const p2Cash0 = p2.cash;
  const p3Cash0 = p3.cash;

  state.pending.debt = {
    debtor: p1.id,
    creditor: 'BANK',
    amount: 100,
    reason: 'Chair Bonus',
    returnPhase: 'POST_ACTION',
    multiCreditors: [
      { playerId: p2.id, amount: 50 },
      { playerId: p3.id, amount: 50 },
    ],
  };

  p1.cash = 120; // After liquidating a property
  state = applyAction(state, { type: 'PAY_DEBT' }).state;
  assert.equal(state.turn.phase, 'POST_ACTION');
  assert.equal(state.players.find((p) => p.id === p1.id)!.cash, 20);
  assert.equal(state.players.find((p) => p.id === p2.id)!.cash, p2Cash0 + 50);
  assert.equal(state.players.find((p) => p.id === p3.id)!.cash, p3Cash0 + 50);
  assert.deepEqual(validateInvariants(state), []);
});

test('AUDIT-02: 3rd failed jail roll debt moves player by rolled dice after PAY_DEBT', () => {
  let state = createInitialState(makeConfig('metros', 8102));
  const p1 = state.players[0];
  state.turn.player = p1.id;
  state.turn.phase = 'DEBT';
  p1.position = 10;
  p1.jail = { in: false, tries: 0 };
  p1.cash = 80;
  state.pending.debt = {
    debtor: p1.id,
    creditor: 'BANK',
    amount: 50,
    reason: 'Mandatory detention fine (3rd roll)',
    returnPhase: 'POST_ACTION',
    pendingMoveSteps: 7,
  };

  state = applyAction(state, { type: 'PAY_DEBT' }).state;
  assert.equal(state.players[0].position, 17);
  assert.deepEqual(validateInvariants(state), []);
});

test('2D-02: Every map defines isolated layoutConfig with independent gridSize, ratios, and tileFontScale', () => {
  const seenConfigs = new Set<object>();
  for (const map of MAP_LIST) {
    assert.ok(map.layoutConfig, `${map.id} missing layoutConfig`);
    assert.ok(!seenConfigs.has(map.layoutConfig), `${map.id} shares layoutConfig object reference`);
    seenConfigs.add(map.layoutConfig);
    assert.equal(map.layoutConfig.gridSize, map.sideInteriorCount + 2);
    assert.ok(map.layoutConfig.cornerRatio > map.layoutConfig.edgeTileRatio);
    assert.ok(map.layoutConfig.tileFontScale > 0);
  }
  assert.ok(
    getMapById('india').layoutConfig.tileFontScale < getMapById('metros').layoutConfig.tileFontScale,
    'India Circuit should have isolated tighter tileFontScale for long city names'
  );
});

test('LEAVE-01: LEAVE_GAME releases unmortgaged tiles/structures, cancels trades, advances turn, and triggers GAME_OVER for last player', () => {
  let state = createInitialState(makeConfig('india', 9101));
  const [p1, p2, p3] = state.players;
  state.turn.player = p1.id;
  state.turn.phase = 'POST_ACTION';

  // p1 owns tiles 1 & 3 with 1 house each, plus mortgaged tile 6
  state.tiles[1] = { owner: p1.id, level: 1, mortgaged: false };
  state.tiles[3] = { owner: p1.id, level: 1, mortgaged: false };
  state.supply.houses -= 2;
  state.tiles[6] = { owner: p1.id, level: 0, mortgaged: true };

  // Pending anytime trade involving p1
  state.activeTrades.push({
    id: 'q1',
    version: 1,
    from: p2.id,
    to: p1.id,
    offerTiles: [],
    offerCash: 100,
    offerCards: [],
    requestTiles: [6],
    requestCash: 0,
    requestCards: [],
    counterCount: 0,
    status: 'pending',
    createdSeq: 1,
    createdRound: 1,
    createdTurn: 1,
  });

  const res1 = applyAction(state, { type: 'LEAVE_GAME', playerId: p1.id });
  state = res1.state;

  // p1 is out, assets returned to Bank unmortgaged, structures returned to supply, turn advanced
  const p1After = state.players.find((p) => p.id === p1.id)!;
  assert.equal(p1After.bankrupt, true);
  assert.equal(p1After.leftGame, true);
  assert.equal(p1After.cash, 0);
  assert.deepEqual(state.tiles[1], { owner: null, level: 0, mortgaged: false });
  assert.deepEqual(state.tiles[3], { owner: null, level: 0, mortgaged: false });
  assert.deepEqual(state.tiles[6], { owner: null, level: 0, mortgaged: false });
  assert.equal(state.supply.houses, 32);
  assert.equal(state.activeTrades.length, 0);
  assert.equal(state.tradeHistory[0]?.status, 'expired');
  assert.notEqual(state.turn.player, p1.id);
  assert.equal(state.turn.phase, 'AWAIT_ROLL');
  assert.ok(res1.events.some((e) => e.type === 'PlayerLeft' && e.playerId === p1.id));
  assert.deepEqual(validateInvariants(state), []);

  // Second player leaves -> only p3 remains -> immediate GAME_OVER
  const res2 = applyAction(state, { type: 'LEAVE_GAME', playerId: p2.id });
  state = res2.state;
  assert.equal(state.turn.phase, 'GAME_OVER');
  assert.equal(state.winnerId, p3.id);
  assert.ok(res2.events.some((e) => e.type === 'GameWon' && e.winnerId === p3.id));
  assert.deepEqual(validateInvariants(state), []);
});

test('LEAVE-02: Live WebSocket LEAVE_GAME cleans up leaving player, triggers win, and cleans up empty rooms', async () => {
  const srv = await startGameServer({ port: 0, host: '0.0.0.0', serveStatic: false });
  const wsUrl = `ws://127.0.0.1:${srv.port}/ws`;

  try {
    const wsA = await connectWs(wsUrl);
    const wsB = await connectWs(wsUrl);

    const aJoinP = waitForMsg(wsA, 'ROOM_JOINED');
    wsA.send(JSON.stringify({
      type: 'CREATE_ROOM',
      payload: { roomName: 'Leave Test', maxPlayers: 2, playerName: 'HostA', mapId: 'india' },
    }));
    const aJoin = await aJoinP;
    const code = aJoin.payload.room.code;

    const bJoinP = waitForMsg(wsB, 'ROOM_JOINED');
    wsB.send(JSON.stringify({
      type: 'JOIN_ROOM',
      payload: { roomCode: code, playerName: 'FriendB' },
    }));
    const bJoin = await bJoinP;
    const bToken = bJoin.payload.reconnectToken;

    const readyP = waitForMsg(wsA, 'ROOM_STATE');
    wsB.send(JSON.stringify({ type: 'UPDATE_SELF', payload: { ready: true } }));
    await readyP;

    const startA = waitForMsg(wsA, 'GAME_STATE');
    wsA.send(JSON.stringify({ type: 'START_GAME', payload: {} }));
    await startA;

    // FriendB forfeits via LEAVE_GAME
    const bLeftP = waitForMsg(wsB, 'LEFT_GAME');
    const aGameOverP = waitForMsg(wsA, 'GAME_STATE');
    wsB.send(JSON.stringify({ type: 'LEAVE_GAME', payload: {} }));

    const [bLeft, aOver] = await Promise.all([bLeftP, aGameOverP]);
    assert.equal(bLeft.payload.roomCode, code);
    assert.equal(aOver.payload.gameState.turn.phase, 'GAME_OVER');
    assert.equal(aOver.payload.gameState.winnerId, aJoin.payload.slotId);

    // Revoked token cannot rejoin the forfeited session
    const wsBRetry = await connectWs(wsUrl);
    const retryErrP = waitForMsg(wsBRetry, 'ERROR');
    wsBRetry.send(JSON.stringify({
      type: 'JOIN_ROOM',
      payload: { roomCode: code, playerName: 'FriendB', reconnectToken: bToken },
    }));
    const retryErr = await retryErrP;
    assert.equal(retryErr.payload.code, 'MATCH_STARTED');

    // Last human HostA leaves -> room is removed on server
    const aLeftP = waitForMsg(wsA, 'LEFT_GAME');
    wsA.send(JSON.stringify({ type: 'LEAVE_GAME', payload: {} }));
    await aLeftP;
    assert.equal(srv.roomManager.getRoomsCount(), 0);

    wsA.close();
    wsB.close();
    wsBRetry.close();
  } finally {
    await srv.close();
  }
});

// ─── Dice, Token Path, Chat & Duplicate Roll Tests ────────────────────────────

test('DICE-01: Seeded dice result matches DiceRolled event deterministically and 3rd doubles sends to jail', () => {
  const cfg = makeConfig('metros', 9191);
  const sA = createInitialState(cfg);
  const sB = createInitialState(cfg);

  const rA = applyAction(sA, { type: 'ROLL' });
  const rB = applyAction(sB, { type: 'ROLL' });
  const evA = rA.events.find((e) => e.type === 'DiceRolled');
  const evB = rB.events.find((e) => e.type === 'DiceRolled');

  assert.ok(evA && evA.type === 'DiceRolled');
  assert.ok(evB && evB.type === 'DiceRolled');
  assert.deepEqual(evA.dice, rA.state.turn.lastRoll);
  assert.deepEqual(evA.dice, evB.dice);

  // Find a seed that produces a double on the first roll, then simulate 3rd consecutive double
  let doubleSeed = 1;
  while (doubleSeed < 500) {
    const probe = createInitialState(makeConfig('metros', doubleSeed));
    const pr = applyAction(probe, { type: 'ROLL' });
    const dr = pr.events.find((e) => e.type === 'DiceRolled');
    if (dr && dr.type === 'DiceRolled' && dr.isDoubles) break;
    doubleSeed += 1;
  }
  assert.ok(doubleSeed < 500, 'Expected a deterministic doubles seed');

  const thirdState = createInitialState(makeConfig('metros', doubleSeed));
  thirdState.turn.doubles = 2; // Already rolled 2 consecutive doubles this turn
  const activeId = thirdState.turn.player;
  const thirdRes = applyAction(thirdState, { type: 'ROLL' });
  const pAfter = thirdRes.state.players.find((p) => p.id === activeId)!;
  assert.equal(pAfter.jail.in, true);
  assert.ok(thirdRes.events.some((e) => e.type === 'JailChanged' && e.inJail));
});

test('PATH-01: buildMovementPath handles wrap-around (39 -> 0), backward moves, teleports & 8-player grid', () => {
  // Wrap-around past GO
  const wrap = buildMovementPath(38, 2, 40, { collectSalary: true });
  assert.deepEqual(wrap.path, [39, 0, 1, 2]);
  assert.equal(wrap.passedStart, true);

  // Backward move (moveBack 3)
  const back = buildMovementPath(2, 39, 40, { backward: true });
  assert.deepEqual(back.path, [1, 0, 39]);
  assert.equal(back.passedStart, false);

  // Direct teleport (Go To Jail)
  const jump = buildMovementPath(30, 10, 40, { teleport: true });
  assert.deepEqual(jump.path, [10]);
  assert.equal(jump.passedStart, false);

  // Full lap onto same tile
  const lap = buildMovementPath(0, 0, 40, { collectSalary: true });
  assert.equal(lap.path.length, 40);
  assert.equal(lap.path[39], 0);
  assert.equal(lap.passedStart, true);

  // 8-player non-overlapping interior tile layout stays inside board bounds [0, 100]
  const map = getMapById('metros');
  const coords = Array.from({ length: 8 }, (_, idx) =>
    getTokenPercentPosition(1, idx, 8, false, false, map)
  );
  const uniqueKeys = new Set(coords.map((c) => `${c.leftPct.toFixed(2)},${c.topPct.toFixed(2)}`));
  assert.equal(uniqueKeys.size, 8);
  for (const c of coords) {
    assert.ok(c.leftPct > 0 && c.leftPct < 100);
    assert.ok(c.topPct > 0 && c.topPct < 100);
  }
});

test('CHAT-01: Room chat isolates rooms, delivers history on join/reconnect, rate-limits & ignores spoofed sender', () => {
  const rm = new RoomManager();
  const aMsgs: ServerMessage[] = [];
  const bMsgs: ServerMessage[] = [];
  const cMsgs: ServerMessage[] = [];

  rm.registerSink({ id: 'a', send: (m) => aMsgs.push(m) });
  rm.registerSink({ id: 'b', send: (m) => bMsgs.push(m) });
  rm.registerSink({ id: 'c', send: (m) => cMsgs.push(m) });

  rm.handleMessage('a', { type: 'CREATE_ROOM', payload: { playerName: 'Alice', mapId: 'metros' } });
  const aJoin = aMsgs.find((m) => m.type === 'ROOM_JOINED');
  assert.ok(aJoin && aJoin.type === 'ROOM_JOINED');
  const room1Code = aJoin.payload.room.code;

  rm.handleMessage('b', { type: 'JOIN_ROOM', payload: { roomCode: room1Code, playerName: 'Bob' } });
  const bJoin = bMsgs.find((m) => m.type === 'ROOM_JOINED');
  assert.ok(bJoin && bJoin.type === 'ROOM_JOINED');

  // Separate Room 2 host
  rm.handleMessage('c', { type: 'CREATE_ROOM', payload: { playerName: 'Carol', mapId: 'metros' } });

  // Spoofed fields in payload must be ignored; server assigns p1 / Alice; control chars stripped
  rm.handleMessage('a', {
    type: 'chat:send',
    payload: {
      text: '  Hello\x07 Bob!  ',
      playerId: 'p99',
      name: 'Evil',
      ts: 1,
    } as unknown as { text: string },
  });

  const bChat = bMsgs.filter((m) => m.type === 'chat:message' && m.payload.kind === 'user');
  assert.equal(bChat.length, 1);
  assert.equal(bChat[0].type, 'chat:message');
  if (bChat[0].type === 'chat:message') {
    assert.equal(bChat[0].payload.playerId, 'p1');
    assert.equal(bChat[0].payload.name, 'Alice');
    assert.equal(bChat[0].payload.text, 'Hello Bob!');
    assert.ok(bChat[0].payload.ts > 1000);
  }

  // Room 2 (Carol) must NEVER receive Room 1's chat, and NO automated system messages leak into chat
  assert.equal(cMsgs.filter((m) => m.type === 'chat:message').length, 0);
  assert.equal(
    bMsgs.filter((m) => m.type === 'chat:message' && m.payload.kind === 'system').length,
    0
  );

  // Empty & >200 char validation
  rm.handleMessage('a', { type: 'chat:send', payload: { text: '   \n\t  ' } });
  assert.equal(bMsgs.filter((m) => m.type === 'chat:message' && m.payload.kind === 'user').length, 1);

  const longText = 'x'.repeat(250);
  rm.handleMessage('a', { type: 'chat:send', payload: { text: longText } });
  const latestUserMsg = bMsgs.filter((m) => m.type === 'chat:message' && m.payload.kind === 'user').pop();
  assert.ok(latestUserMsg && latestUserMsg.type === 'chat:message');
  assert.equal(latestUserMsg.payload.text.length, 200);

  // Rate limit: 5 messages / 5s -> 6th triggers chat:rate_limited
  rm.handleMessage('a', { type: 'chat:send', payload: { text: 'msg 3' } });
  rm.handleMessage('a', { type: 'chat:send', payload: { text: 'msg 4' } });
  rm.handleMessage('a', { type: 'chat:send', payload: { text: 'msg 5' } });
  rm.handleMessage('a', { type: 'chat:send', payload: { text: 'msg 6 blocked' } });
  assert.ok(aMsgs.some((m) => m.type === 'chat:rate_limited'));

  // Reconnect delivers chat:history to Bob
  const b2Msgs: ServerMessage[] = [];
  rm.registerSink({ id: 'b2', send: (m) => b2Msgs.push(m) });
  rm.handleMessage('b2', {
    type: 'JOIN_ROOM',
    payload: { roomCode: room1Code, playerName: 'Bob', reconnectToken: bJoin.payload.reconnectToken },
  });
  const hist = b2Msgs.find((m) => m.type === 'chat:history');
  assert.ok(hist && hist.type === 'chat:history');
  assert.ok(hist.payload.messages.some((m) => m.text === 'Hello Bob!'));

  rm.destroy();
});

test('ROLL-01: Duplicate and out-of-turn ROLL messages are rejected server-side', () => {
  const rm = new RoomManager();
  const aMsgs: ServerMessage[] = [];
  const bMsgs: ServerMessage[] = [];
  rm.registerSink({ id: 'a', send: (m) => aMsgs.push(m) });
  rm.registerSink({ id: 'b', send: (m) => bMsgs.push(m) });

  rm.handleMessage('a', { type: 'CREATE_ROOM', payload: { playerName: 'Host', mapId: 'metros' } });
  const aJoin = aMsgs.find((m) => m.type === 'ROOM_JOINED');
  assert.ok(aJoin && aJoin.type === 'ROOM_JOINED');
  const code = aJoin.payload.room.code;

  rm.handleMessage('b', { type: 'JOIN_ROOM', payload: { roomCode: code, playerName: 'Guest' } });
  rm.handleMessage('b', { type: 'UPDATE_SELF', payload: { ready: true } });
  rm.handleMessage('a', { type: 'START_GAME', payload: {} });

  const startState = aMsgs.find((m) => m.type === 'GAME_STATE');
  assert.ok(startState && startState.type === 'GAME_STATE');
  const activeSlot = startState.payload.gameState.turn.player;
  const activeSink = activeSlot === 'p1' ? 'a' : 'b';
  const idleSink = activeSlot === 'p1' ? 'b' : 'a';
  const idleInbox = idleSink === 'a' ? aMsgs : bMsgs;

  // Out-of-turn player cannot roll
  rm.handleMessage(idleSink, { type: 'GAME_ACTION', payload: { action: { type: 'ROLL' } } });
  assert.ok(idleInbox.some((m) => m.type === 'ERROR' && m.payload.code === 'ACTION_FORBIDDEN'));

  // Active player rolls once -> second immediate ROLL in same turn/phase is rejected
  rm.handleMessage(activeSink, { type: 'GAME_ACTION', payload: { action: { type: 'ROLL' } } });
  const stateCountBeforeDup = aMsgs.filter((m) => m.type === 'GAME_STATE').length;
  rm.handleMessage(activeSink, { type: 'GAME_ACTION', payload: { action: { type: 'ROLL' } } });
  const stateCountAfterDup = aMsgs.filter((m) => m.type === 'GAME_STATE').length;
  assert.equal(stateCountAfterDup, stateCountBeforeDup);

  rm.destroy();
});
