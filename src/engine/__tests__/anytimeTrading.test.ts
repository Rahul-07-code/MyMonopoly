import assert from 'node:assert/strict';
import test from 'node:test';
import { WebSocket } from 'ws';
import { startGameServer } from '../../../server/index';
import { DEFAULT_HOUSE_RULES, PLAYER_COLORS, TOKENS } from '../../data/constants';
import type { ClientMessage, ServerMessage } from '../../network/types';
import { applyAction, createInitialState, validateMultiplayerAction } from '../reducer';
import { validateInvariants } from '../selectors';
import type { GameState } from '../types';

function makeThreePlayerState(seed = 8080): GameState {
  return createInitialState({
    mapId: 'metros',
    seed,
    turnOrder: 'random',
    houseRules: { ...DEFAULT_HOUSE_RULES },
    slots: [
      { id: 'p1', name: 'Alice', kind: 'human', difficulty: 'medium', token: TOKENS[0].id, color: PLAYER_COLORS[0].hex },
      { id: 'p2', name: 'Bob', kind: 'human', difficulty: 'medium', token: TOKENS[1].id, color: PLAYER_COLORS[1].hex },
      { id: 'p3', name: 'Charlie', kind: 'human', difficulty: 'medium', token: TOKENS[2].id, color: PLAYER_COLORS[2].hex },
    ],
  });
}

test('TRD-ANY-01: Out-of-turn propose, accept, reject, counter & cancel never interrupt active turn', () => {
  let state = makeThreePlayerState();
  const [p1, p2, p3] = state.players;
  // Make Alice active turn holder in AWAIT_ROLL (or AWAIT_BUY_DECISION)
  state.turn.player = p1.id;
  state.turn.phase = 'AWAIT_ROLL';

  state.tiles[1] = { owner: p2.id, level: 0, mortgaged: false };
  state.tiles[3] = { owner: p3.id, level: 0, mortgaged: false };
  state.tiles[6] = { owner: p2.id, level: 0, mortgaged: false };
  state.tiles[8] = { owner: p3.id, level: 0, mortgaged: false };

  // 1 & 2. Bob sends offer to Charlie during Alice's turn, Charlie counters, Bob accepts — Alice's turn never moves!
  let res = applyAction(state, {
    type: 'PROPOSE_TRADE',
    offer: {
      from: p2.id,
      to: p3.id,
      offerTiles: [1],
      offerCash: 100,
      offerCards: [],
      requestTiles: [3],
      requestCash: 0,
      requestCards: [],
    },
  });
  state = res.state;
  assert.equal(state.turn.player, p1.id);
  assert.equal(state.turn.phase, 'AWAIT_ROLL');
  assert.equal(state.activeTrades.length, 1);

  const tr1 = state.activeTrades[0];
  // Check multiplayer permission allows recipient Charlie out-of-turn!
  assert.equal(
    validateMultiplayerAction(state, { type: 'RESPOND_TRADE', tradeId: tr1.id, actorId: p3.id, accept: false }, p3.id).ok,
    true
  );

  // 4. Counter offer during Alice's turn
  res = applyAction(state, {
    type: 'RESPOND_TRADE',
    tradeId: tr1.id,
    expectedVersion: tr1.version,
    actorId: p3.id,
    accept: false,
    counter: {
      from: p3.id,
      to: p2.id,
      offerTiles: [3, 8],
      offerCash: 50,
      offerCards: [],
      requestTiles: [1, 6],
      requestCash: 200,
      requestCards: [],
    },
  });
  state = res.state;
  assert.equal(state.turn.player, p1.id);
  assert.equal(state.turn.phase, 'AWAIT_ROLL');
  assert.equal(state.activeTrades[0].version, 2);
  assert.equal(state.activeTrades[0].counterCount, 1);

  // 7. Bob accepts multi-property + cash swap out-of-turn
  const p2Cash0 = state.players.find((p) => p.id === p2.id)!.cash;
  const p3Cash0 = state.players.find((p) => p.id === p3.id)!.cash;
  res = applyAction(state, {
    type: 'RESPOND_TRADE',
    tradeId: tr1.id,
    expectedVersion: 2,
    actorId: p2.id,
    accept: true,
  });
  state = res.state;

  // Verify turn is completely unaffected
  assert.equal(state.turn.player, p1.id);
  assert.equal(state.turn.phase, 'AWAIT_ROLL');

  // Verify atomic multi-property & net cash swap
  assert.equal(state.tiles[1].owner, p3.id);
  assert.equal(state.tiles[6].owner, p3.id);
  assert.equal(state.tiles[3].owner, p2.id);
  assert.equal(state.tiles[8].owner, p2.id);
  assert.equal(state.players.find((p) => p.id === p2.id)!.cash, p2Cash0 - 200 + 50);
  assert.equal(state.players.find((p) => p.id === p3.id)!.cash, p3Cash0 - 50 + 200);
  assert.equal(state.activeTrades.length, 0);
  assert.equal(state.tradeHistory[0].status, 'accepted');

  // 3. Reject out-of-turn
  state = applyAction(state, {
    type: 'PROPOSE_TRADE',
    offer: {
      from: p2.id,
      to: p3.id,
      offerTiles: [],
      offerCash: 50,
      offerCards: [],
      requestTiles: [1],
      requestCash: 0,
      requestCards: [],
    },
  }).state;
  const trReject = state.activeTrades[0];
  state = applyAction(state, {
    type: 'RESPOND_TRADE',
    tradeId: trReject.id,
    actorId: p3.id,
    accept: false,
  }).state;
  assert.equal(state.activeTrades.length, 0);
  assert.equal(state.tradeHistory[0].status, 'rejected');
  assert.equal(state.tiles[1].owner, p3.id);

  // 5 & 6. Cash for property, Property for property, plus Cancel
  state = applyAction(state, {
    type: 'PROPOSE_TRADE',
    offer: {
      from: p2.id,
      to: p3.id,
      offerTiles: [3],
      offerCash: 0,
      offerCards: [],
      requestTiles: [1],
      requestCash: 0,
      requestCards: [],
    },
  }).state;
  state = applyAction(state, {
    type: 'CANCEL_TRADE',
    tradeId: state.activeTrades[0].id,
    actorId: p2.id,
  }).state;
  assert.equal(state.tradeHistory[0].status, 'cancelled');
  assert.deepEqual(validateInvariants(state), []);
});

test('TRD-ANY-02: Trade validation, double-accept guard, concurrent property race, & bankruptcy expiry', () => {
  let state = makeThreePlayerState(9090);
  const [p1, p2, p3] = state.players;
  state.turn.player = p1.id;
  state.turn.phase = 'POST_ACTION';

  state.tiles[1] = { owner: p2.id, level: 0, mortgaged: false };
  state.tiles[3] = { owner: p2.id, level: 1, mortgaged: false }; // set has structure!

  // 8. Cannot offer property not owned
  const unownedErr = applyAction(state, {
    type: 'PROPOSE_TRADE',
    offer: {
      from: p2.id,
      to: p3.id,
      offerTiles: [24],
      offerCash: 0,
      offerCards: [],
      requestTiles: [],
      requestCash: 100,
      requestCards: [],
    },
  });
  assert.equal(unownedErr.events[0].type, 'Error');

  // Cannot offer property in set with buildings
  const builtErr = applyAction(state, {
    type: 'PROPOSE_TRADE',
    offer: {
      from: p2.id,
      to: p3.id,
      offerTiles: [1],
      offerCash: 0,
      offerCards: [],
      requestTiles: [],
      requestCash: 100,
      requestCards: [],
    },
  });
  assert.equal(builtErr.events[0].type, 'Error');

  // Remove building on tile 3 so tile 1 is legally tradable
  state.tiles[3].level = 0;

  // 9. Cannot offer more cash than available
  const cashErr = applyAction(state, {
    type: 'PROPOSE_TRADE',
    offer: {
      from: p2.id,
      to: p3.id,
      offerTiles: [],
      offerCash: 99999,
      offerCards: [],
      requestTiles: [],
      requestCash: 10,
      requestCards: [],
    },
  });
  assert.equal(cashErr.events[0].type, 'Error');

  // 12. Two simultaneous offers trading the SAME property (tile 1)
  state = applyAction(state, {
    type: 'PROPOSE_TRADE',
    offer: {
      from: p2.id,
      to: p1.id,
      offerTiles: [1],
      offerCash: 0,
      offerCards: [],
      requestTiles: [],
      requestCash: 100,
      requestCards: [],
    },
  }).state;
  state = applyAction(state, {
    type: 'PROPOSE_TRADE',
    offer: {
      from: p2.id,
      to: p3.id,
      offerTiles: [1],
      offerCash: 0,
      offerCards: [],
      requestTiles: [],
      requestCash: 120,
      requestCards: [],
    },
  }).state;
  assert.equal(state.activeTrades.length, 2);

  const [offerA, offerB] = state.activeTrades;

  // First accept completes atomically & automatically expires conflicting offerB!
  state = applyAction(state, {
    type: 'RESPOND_TRADE',
    tradeId: offerA.id,
    actorId: p1.id,
    accept: true,
  }).state;
  assert.equal(state.tiles[1].owner, p1.id);
  assert.equal(state.activeTrades.length, 0);
  assert.ok(state.tradeHistory.some((h) => h.id === offerA.id && h.status === 'accepted'));
  assert.ok(state.tradeHistory.some((h) => h.id === offerB.id && h.status === 'expired'));

  // 10 & 11. Attempting to accept offerA again or expired offerB must fail cleanly
  const dupAccept = applyAction(state, {
    type: 'RESPOND_TRADE',
    tradeId: offerA.id,
    actorId: p1.id,
    accept: true,
  });
  assert.equal(dupAccept.events[0].type, 'Error');

  const expiredAccept = applyAction(state, {
    type: 'RESPOND_TRADE',
    tradeId: offerB.id,
    actorId: p3.id,
    accept: true,
  });
  assert.equal(expiredAccept.events[0].type, 'Error');

  // 14. Bankruptcy expires pending offers involving bankrupt player
  state.tiles[6] = { owner: p3.id, level: 0, mortgaged: false };
  state = applyAction(state, {
    type: 'PROPOSE_TRADE',
    offer: {
      from: p3.id,
      to: p1.id,
      offerTiles: [6],
      offerCash: 0,
      offerCards: [],
      requestTiles: [],
      requestCash: 80,
      requestCards: [],
    },
  }).state;
  assert.equal(state.activeTrades.length, 1);

  state.turn.phase = 'DEBT';
  state.pending.debt = {
    debtor: p3.id,
    creditor: 'BANK',
    amount: 5000,
    reason: 'Heavy debt',
    returnPhase: 'POST_ACTION',
  };
  state = applyAction(state, { type: 'BANKRUPT' }).state;
  assert.equal(state.activeTrades.length, 0);
  assert.equal(state.tradeHistory[0].status, 'expired');
});

test('TRD-ANY-03: Live 3-player WebSocket room executes out-of-turn trades synced across all clients without interrupting turn', async () => {
  const srv = await startGameServer({ port: 0, host: '127.0.0.1', serveStatic: false });
  const wsA = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`);
  const wsB = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`);
  const wsC = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`);

  const inboxA: ServerMessage[] = [];
  const inboxB: ServerMessage[] = [];
  const inboxC: ServerMessage[] = [];
  wsA.on('message', (d) => inboxA.push(JSON.parse(String(d))));
  wsB.on('message', (d) => inboxB.push(JSON.parse(String(d))));
  wsC.on('message', (d) => inboxC.push(JSON.parse(String(d))));

  const send = (ws: WebSocket, msg: ClientMessage) => ws.send(JSON.stringify(msg));
  const waitMsg = async (
    inbox: ServerMessage[],
    pred: (m: ServerMessage) => boolean,
    timeoutMs = 3500
  ): Promise<ServerMessage> => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const idx = inbox.findIndex(pred);
      if (idx !== -1) return inbox.splice(idx, 1)[0];
      await new Promise((r) => setTimeout(r, 15));
    }
    throw new Error('Timed out waiting for WS message');
  };

  await Promise.all([
    new Promise<void>((r) => wsA.once('open', () => r())),
    new Promise<void>((r) => wsB.once('open', () => r())),
    new Promise<void>((r) => wsC.once('open', () => r())),
  ]);

  try {
    send(wsA, { type: 'CREATE_ROOM', payload: { mapId: 'metros', playerName: 'Alice' } });
    const joinedA = await waitMsg(inboxA, (m) => m.type === 'ROOM_JOINED');
    if (joinedA.type !== 'ROOM_JOINED') throw new Error('Expected ROOM_JOINED A');
    const code = joinedA.payload.room.code;

    send(wsB, { type: 'JOIN_ROOM', payload: { roomCode: code, playerName: 'Bob' } });
    send(wsC, { type: 'JOIN_ROOM', payload: { roomCode: code, playerName: 'Charlie' } });
    const joinedB = await waitMsg(inboxB, (m) => m.type === 'ROOM_JOINED');
    const joinedC = await waitMsg(inboxC, (m) => m.type === 'ROOM_JOINED');
    if (joinedB.type !== 'ROOM_JOINED' || joinedC.type !== 'ROOM_JOINED') throw new Error('Expected joins');

    const slotB = joinedB.payload.slotId;
    const slotC = joinedC.payload.slotId;

    send(wsB, { type: 'UPDATE_SELF', payload: { ready: true } });
    send(wsC, { type: 'UPDATE_SELF', payload: { ready: true } });
    await waitMsg(inboxA, (m) => m.type === 'ROOM_STATE' && m.payload.room.members.length === 3 && m.payload.room.members.every((x) => x.ready));

    send(wsA, { type: 'START_GAME', payload: {} });
    const startedA = await waitMsg(inboxA, (m) => m.type === 'GAME_STATE');
    await waitMsg(inboxB, (m) => m.type === 'GAME_STATE');
    await waitMsg(inboxC, (m) => m.type === 'GAME_STATE');
    if (startedA.type !== 'GAME_STATE') throw new Error('Expected GAME_STATE');

    const turnOwnerBefore = startedA.payload.gameState.turn.player;
    const turnPhaseBefore = startedA.payload.gameState.turn.phase;

    // Give B & C properties via RoomManager test fixture OR wait — find who doesn't hold turn cleanly!
    const nonTurnA = turnOwnerBefore === slotB ? joinedA.payload.slotId : slotB;
    const nonTurnWsA = turnOwnerBefore === slotB ? wsA : wsB;
    const nonTurnInboxA = turnOwnerBefore === slotB ? inboxA : inboxB;
    const nonTurnB = turnOwnerBefore === slotC ? joinedA.payload.slotId : slotC;
    const nonTurnWsB = turnOwnerBefore === slotC ? wsA : wsC;

    // Propose pure cash-for-cash out-of-turn deal (zero turn ownership!)
    send(nonTurnWsA, {
      type: 'GAME_ACTION',
      payload: {
        action: {
          type: 'PROPOSE_TRADE',
          offer: {
            from: nonTurnA,
            to: nonTurnB,
            offerTiles: [],
            offerCash: 150,
            offerCards: [],
            requestTiles: [],
            requestCash: 75,
            requestCards: [],
          },
        },
      },
    });

    const proposedMsg = await waitMsg(
      nonTurnInboxA,
      (m) => m.type === 'GAME_STATE' && m.payload.gameState.activeTrades.length === 1
    );
    if (proposedMsg.type !== 'GAME_STATE') throw new Error('Expected proposed state');
    const tradeId = proposedMsg.payload.gameState.activeTrades[0].id;

    // Recipient accepts immediately while active turn player still holds turn!
    send(nonTurnWsB, {
      type: 'GAME_ACTION',
      payload: {
        action: {
          type: 'RESPOND_TRADE',
          tradeId,
          actorId: nonTurnB,
          accept: true,
        },
      },
    });

    const [doneA, doneB, doneC] = await Promise.all([
      waitMsg(inboxA, (m) => m.type === 'GAME_STATE' && m.payload.gameState.tradeHistory.length === 1),
      waitMsg(inboxB, (m) => m.type === 'GAME_STATE' && m.payload.gameState.tradeHistory.length === 1),
      waitMsg(inboxC, (m) => m.type === 'GAME_STATE' && m.payload.gameState.tradeHistory.length === 1),
    ]);

    for (const msg of [doneA, doneB, doneC]) {
      assert.equal(msg.type, 'GAME_STATE');
      if (msg.type === 'GAME_STATE') {
        assert.equal(msg.payload.gameState.turn.player, turnOwnerBefore);
        assert.equal(msg.payload.gameState.turn.phase, turnPhaseBefore);
        assert.equal(msg.payload.gameState.tradeHistory[0].status, 'accepted');
        assert.equal(msg.payload.gameState.players.find((p) => p.id === nonTurnA)!.cash, 1500 - 150 + 75);
        assert.equal(msg.payload.gameState.players.find((p) => p.id === nonTurnB)!.cash, 1500 - 75 + 150);
      }
    }
  } finally {
    wsA.close();
    wsB.close();
    wsC.close();
    await srv.close();
  }
});
