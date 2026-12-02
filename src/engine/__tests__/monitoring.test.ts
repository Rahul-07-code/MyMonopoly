import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { WebSocket } from 'ws';
import { startGameServer } from '../../../server/index';
import { metrics, verifyMetricsAccess } from '../../../server/metrics';
import { RoomManager, type ClientSink } from '../../../server/roomManager';
import type { ClientMessage, ServerMessage } from '../../network/types';

function requestHttp(
  url: string,
  headers: Record<string, string> = {}
): Promise<{ status: number; contentType: string; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { headers }, (res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += String(chunk);
      });
      res.on('end', () => {
        resolve({
          status: res.statusCode ?? 0,
          contentType: String(res.headers['content-type'] ?? ''),
          body,
        });
      });
    });
    req.on('error', reject);
  });
}

function connectWsClient(url: string): Promise<{
  ws: WebSocket;
  waitFor: (predicate: (msg: ServerMessage) => boolean, timeoutMs?: number) => Promise<ServerMessage>;
  send: (msg: ClientMessage) => void;
  close: () => Promise<void>;
}> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const queue: ServerMessage[] = [];
    const waiters: Array<{
      predicate: (msg: ServerMessage) => boolean;
      resolve: (msg: ServerMessage) => void;
      reject: (err: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }> = [];

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as ServerMessage;
      const idx = waiters.findIndex((w) => w.predicate(msg));
      if (idx >= 0) {
        const w = waiters.splice(idx, 1)[0];
        clearTimeout(w.timer);
        w.resolve(msg);
      } else {
        queue.push(msg);
      }
    });

    ws.once('open', () => {
      resolve({
        ws,
        send: (msg: ClientMessage) => ws.send(JSON.stringify(msg)),
        waitFor: (predicate, timeoutMs = 4000) => {
          const hit = queue.findIndex(predicate);
          if (hit >= 0) {
            return Promise.resolve(queue.splice(hit, 1)[0]);
          }
          return new Promise((resW, rejW) => {
            const timer = setTimeout(() => {
              const i = waiters.findIndex((w) => w.timer === timer);
              if (i >= 0) waiters.splice(i, 1);
              rejW(new Error('Timed out waiting for WS message'));
            }, timeoutMs);
            waiters.push({ predicate, resolve: resW, reject: rejW, timer });
          });
        },
        close: () =>
          new Promise<void>((resC) => {
            if (ws.readyState === WebSocket.CLOSED) {
              resC();
              return;
            }
            ws.once('close', () => resC());
            ws.close();
          }),
      });
    });

    ws.once('error', reject);
  });
}

async function getMetricValue(
  metricName: string,
  labels: Record<string, string> = {}
): Promise<number> {
  const { body } = await metrics.renderMetricsText();
  const lines = body.split('\n');
  for (const line of lines) {
    if (!line || line.startsWith('#')) continue;
    if (!line.startsWith(metricName)) continue;
    const afterName = line.slice(metricName.length);
    if (Object.keys(labels).length === 0) {
      if (afterName.startsWith(' ')) {
        return Number(afterName.trim());
      }
      continue;
    }
    if (!afterName.startsWith('{')) continue;
    const closeIdx = afterName.indexOf('}');
    if (closeIdx < 0) continue;
    const labelStr = afterName.slice(1, closeIdx);
    let matches = true;
    for (const [k, v] of Object.entries(labels)) {
      if (!labelStr.includes(`${k}="${v}"`)) {
        matches = false;
        break;
      }
    }
    if (matches) {
      return Number(afterName.slice(closeIdx + 1).trim());
    }
  }
  return 0;
}

function makeFakeSink(id: string): { sink: ClientSink; messages: ServerMessage[] } {
  const messages: ServerMessage[] = [];
  return {
    sink: {
      id,
      send: (msg) => messages.push(msg),
    },
    messages,
  };
}

test('MON-01: verifyMetricsAccess enforces Bearer token, rejects invalid auth, and fails closed in production', () => {
  const fakeReq = (auth?: string, remoteAddress = '203.0.113.10') =>
    ({
      headers: auth ? { authorization: auth } : {},
      socket: { remoteAddress },
      ip: remoteAddress,
    }) as never;

  // Missing token in production -> 503 fail closed
  const prodUnconfigured = verifyMetricsAccess(fakeReq(undefined), '', true);
  assert.equal(prodUnconfigured.allowed, false);
  assert.equal(prodUnconfigured.status, 503);

  // Configured token -> rejects missing / bad Bearer -> 401
  assert.equal(verifyMetricsAccess(fakeReq(undefined), 'super-secret-token', true).status, 401);
  assert.equal(verifyMetricsAccess(fakeReq('Bearer wrong-token'), 'super-secret-token', true).status, 401);
  assert.equal(verifyMetricsAccess(fakeReq('Basic c2VjcmV0'), 'super-secret-token', true).status, 401);

  // Valid Bearer -> 200
  const ok = verifyMetricsAccess(fakeReq('Bearer super-secret-token'), 'super-secret-token', true);
  assert.equal(ok.allowed, true);
  assert.equal(ok.status, 200);
});

test('MON-02: /metrics endpoint authentication, Prometheus exposition format, HTTP metrics, and PII safety', async () => {
  const prevToken = process.env.METRICS_TOKEN;
  const secret = 'test-metrics-secret-987654';
  process.env.METRICS_TOKEN = secret;

  const srv = await startGameServer({ port: 0, host: '127.0.0.1', serveStatic: false });
  const baseUrl = `http://127.0.0.1:${srv.port}`;

  try {
    // Health endpoint stays unaffected & accessible without metrics token
    const health = await requestHttp(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);

    // Unauthorized access rejected
    const unauth = await requestHttp(`${baseUrl}/metrics`);
    assert.equal(unauth.status, 401);

    const badAuth = await requestHttp(`${baseUrl}/metrics`, {
      Authorization: 'Bearer invalid-token',
    });
    assert.equal(badAuth.status, 401);

    // Authorized Prometheus access succeeds with exposition format
    const authRes = await requestHttp(`${baseUrl}/metrics`, {
      Authorization: `Bearer ${secret}`,
    });
    assert.equal(authRes.status, 200);
    assert.match(authRes.body, /# HELP mymonopoly_active_players/);
    assert.match(authRes.body, /# TYPE mymonopoly_active_players gauge/);
    assert.match(authRes.body, /# TYPE mymonopoly_http_requests_total counter/);
    assert.match(authRes.body, /mymonopoly_process_uptime_seconds/);
    assert.doesNotMatch(authRes.body, new RegExp(secret));

    // HTTP metrics recorded health request + unauthorized metrics requests
    const httpHealthReqs = await getMetricValue('mymonopoly_http_requests_total', {
      method: 'GET',
      route: '/api/health',
      status: '200',
    });
    assert.ok(httpHealthReqs >= 1);

    const httpErrors = await getMetricValue('mymonopoly_http_errors_total', {
      method: 'GET',
      route: '/metrics',
      status: '401',
    });
    assert.ok(httpErrors >= 2);
  } finally {
    await srv.close();
    if (prevToken === undefined) {
      delete process.env.METRICS_TOKEN;
    } else {
      process.env.METRICS_TOKEN = prevToken;
    }
  }
});

test('MON-03: RoomManager tracks sessions, prevents reconnect double-counting, handles duplicate disconnects, and avoids PII', async () => {
  const rm = new RoomManager();
  try {
    const beforeSessions = await getMetricValue('mymonopoly_player_sessions_created_total');
    const beforeJoinsIpl = await getMetricValue('mymonopoly_player_joins_total', {
      map_id: 'ipl-cricket-universe',
    });
    const beforeRoomsCreatedIpl = await getMetricValue('mymonopoly_rooms_created_total', {
      map_id: 'ipl-cricket-universe',
    });
    const beforeReconnectAttempts = await getMetricValue('mymonopoly_player_reconnections_total', {
      status: 'attempt',
    });
    const beforeReconnectSuccess = await getMetricValue('mymonopoly_player_reconnections_total', {
      status: 'success',
    });
    const beforeReconnectFailed = await getMetricValue('mymonopoly_player_reconnections_total', {
      status: 'failed',
    });
    const beforeJoinFailed = await getMetricValue('mymonopoly_room_join_failures_total', {
      reason: 'not_found',
    });
    const beforeDisconnects = await getMetricValue('mymonopoly_player_disconnects_total');

    const hostSink = makeFakeSink('s_host');
    const guestSink = makeFakeSink('s_guest');
    const reconnectSink = makeFakeSink('s_guest_refresh');
    rm.registerSink(hostSink.sink);
    rm.registerSink(guestSink.sink);
    rm.registerSink(reconnectSink.sink);

    rm.handleMessage('s_host', {
      type: 'CREATE_ROOM',
      payload: { playerName: 'SecretHostPII', mapId: 'ipl-cricket-universe' },
    });

    const hostJoined = hostSink.messages.find((m) => m.type === 'ROOM_JOINED');
    assert.ok(hostJoined && hostJoined.type === 'ROOM_JOINED');
    const roomCode = hostJoined.payload.room.code;
    const hostReconnectToken = hostJoined.payload.reconnectToken;

    // Guest joins
    rm.handleMessage('s_guest', {
      type: 'JOIN_ROOM',
      payload: { roomCode, playerName: 'SecretGuestPII' },
    });
    const guestJoined = guestSink.messages.find((m) => m.type === 'ROOM_JOINED');
    assert.ok(guestJoined && guestJoined.type === 'ROOM_JOINED');
    const guestReconnectToken = guestJoined.payload.reconnectToken;

    assert.equal(await getMetricValue('mymonopoly_player_sessions_created_total'), beforeSessions + 2);
    assert.equal(
      await getMetricValue('mymonopoly_player_joins_total', { map_id: 'ipl-cricket-universe' }),
      beforeJoinsIpl + 2
    );
    assert.equal(
      await getMetricValue('mymonopoly_rooms_created_total', { map_id: 'ipl-cricket-universe' }),
      beforeRoomsCreatedIpl + 1
    );
    assert.equal(await getMetricValue('mymonopoly_active_rooms'), 1);
    assert.equal(await getMetricValue('mymonopoly_active_players'), 2);
    assert.ok((await getMetricValue('mymonopoly_max_concurrent_players')) >= 2);

    // Join failure for nonexistent room
    rm.handleMessage('s_guest_refresh', {
      type: 'JOIN_ROOM',
      payload: { roomCode: 'ZZZZZZ', playerName: 'Tester' },
    });
    assert.equal(
      await getMetricValue('mymonopoly_room_join_failures_total', { reason: 'not_found' }),
      beforeJoinFailed + 1
    );

    // Failed reconnection attempt
    rm.handleMessage('s_guest_refresh', {
      type: 'JOIN_ROOM',
      payload: {
        roomCode,
        playerName: 'SecretGuestPII',
        reconnectToken: 'wrong-token-1234',
      },
    });
    assert.equal(
      await getMetricValue('mymonopoly_player_reconnections_total', { status: 'failed' }),
      beforeReconnectFailed + 1
    );
    // Cleanly leave lobby with s_guest_refresh (exercises voluntary lobby_leave exit)
    const beforeLobbyLeave = await getMetricValue('mymonopoly_room_exits_total', {
      reason: 'lobby_leave',
    });
    rm.handleMessage('s_guest_refresh', { type: 'LEAVE_ROOM', payload: {} });
    assert.equal(
      await getMetricValue('mymonopoly_room_exits_total', { reason: 'lobby_leave' }),
      beforeLobbyLeave + 1
    );
    // Re-register for reconnect test of original guest
    const reconnectTabSink = makeFakeSink('s_guest_tab2');
    rm.registerSink(reconnectTabSink.sink);

    // Guest simulates page refresh BEFORE old socket closes: new socket reconnects with token
    const sessionsBeforeReconnect = await getMetricValue('mymonopoly_player_sessions_created_total');
    const joinsBeforeReconnect = await getMetricValue('mymonopoly_player_joins_total', {
      map_id: 'ipl-cricket-universe',
    });
    const activeBeforeReconnect = await getMetricValue('mymonopoly_active_players');

    rm.handleMessage('s_guest_tab2', {
      type: 'JOIN_ROOM',
      payload: {
        roomCode,
        playerName: 'SecretGuestPII',
        reconnectToken: guestReconnectToken,
      },
    });

    // Must NOT increment session creation or joins, and active_players stays identical when old socket later closes!
    assert.equal(await getMetricValue('mymonopoly_player_sessions_created_total'), sessionsBeforeReconnect);
    assert.equal(
      await getMetricValue('mymonopoly_player_joins_total', { map_id: 'ipl-cricket-universe' }),
      joinsBeforeReconnect
    );
    rm.unregisterSink('s_guest');
    // Duplicate disconnect on old sink must be a safe no-op
    rm.unregisterSink('s_guest');
    assert.equal(await getMetricValue('mymonopoly_active_players'), activeBeforeReconnect);

    // Real disconnect on active guest sink + duplicate unregister check
    rm.unregisterSink('s_guest_tab2');
    rm.unregisterSink('s_guest_tab2');
    assert.equal(await getMetricValue('mymonopoly_player_disconnects_total'), beforeDisconnects + 1);
    assert.equal(await getMetricValue('mymonopoly_active_players'), activeBeforeReconnect - 1);

    // Verify reconnect attempt + success incremented
    assert.ok(
      (await getMetricValue('mymonopoly_player_reconnections_total', { status: 'attempt' })) >=
        beforeReconnectAttempts + 2
    );
    assert.equal(
      await getMetricValue('mymonopoly_player_reconnections_total', { status: 'success' }),
      beforeReconnectSuccess + 1
    );

    // Verify no PII / secret strings leaked into exported metrics
    const { body } = await metrics.renderMetricsText();
    assert.equal(body.includes('SecretHostPII'), false);
    assert.equal(body.includes('SecretGuestPII'), false);
    assert.equal(body.includes(roomCode), false);
    assert.equal(body.includes(hostReconnectToken), false);
    assert.equal(body.includes(guestReconnectToken), false);
  } finally {
    rm.destroy();
  }
});

test('MON-04: Full WebSocket match lifecycle updates map, game, dice, trade, and WS performance metrics', async () => {
  const srv = await startGameServer({ port: 0, host: '127.0.0.1', serveStatic: false });
  const wsUrl = `ws://127.0.0.1:${srv.port}/ws`;

  const host = await connectWsClient(wsUrl);
  const guest = await connectWsClient(wsUrl);

  try {
    const beforeStarted = await getMetricValue('mymonopoly_games_started_total', { map_id: 'metros' });
    const beforeCompleted = await getMetricValue('mymonopoly_games_completed_total', {
      map_id: 'metros',
      reason: 'last_standing',
    });
    const beforeDice = await getMetricValue('mymonopoly_dice_rolls_total', { map_id: 'metros' });
    const beforeTradeProposed = await getMetricValue('mymonopoly_trades_total', {
      map_id: 'metros',
      result: 'proposed',
    });
    const beforeTradeCancelled = await getMetricValue('mymonopoly_trades_total', {
      map_id: 'metros',
      result: 'cancelled',
    });
    const beforeWsFailures = await getMetricValue('mymonopoly_ws_connection_failures_total', {
      reason: 'bad_message',
    });
    const beforeWsDisconnects = await getMetricValue('mymonopoly_ws_disconnections_total');

    assert.ok((await getMetricValue('mymonopoly_ws_connections_active')) >= 2);

    // Bad JSON payload increments WS bad_message failure metric without crashing server
    host.ws.send('{bad-json');
    await host.waitFor((m) => m.type === 'ERROR' && m.payload.code === 'BAD_MESSAGE');
    assert.equal(
      await getMetricValue('mymonopoly_ws_connection_failures_total', { reason: 'bad_message' }),
      beforeWsFailures + 1
    );

    // Create & join room on 'metros'
    host.send({ type: 'CREATE_ROOM', payload: { playerName: 'Alpha', mapId: 'metros' } });
    const hostJoined = await host.waitFor((m) => m.type === 'ROOM_JOINED');
    assert.equal(hostJoined.type, 'ROOM_JOINED');
    const code = hostJoined.payload.room.code;

    guest.send({ type: 'JOIN_ROOM', payload: { roomCode: code, playerName: 'Beta' } });
    const guestJoined = await guest.waitFor((m) => m.type === 'ROOM_JOINED');
    assert.equal(guestJoined.type, 'ROOM_JOINED');

    guest.send({ type: 'UPDATE_SELF', payload: { ready: true } });
    await host.waitFor((m) => m.type === 'ROOM_STATE' && m.payload.room.members.every((x) => x.ready));

    // Start game
    host.send({ type: 'START_GAME', payload: {} });
    const startedMsg = await host.waitFor((m) => m.type === 'GAME_STATE');
    assert.equal(startedMsg.type, 'GAME_STATE');

    assert.equal(
      await getMetricValue('mymonopoly_games_started_total', { map_id: 'metros' }),
      beforeStarted + 1
    );
    assert.equal(await getMetricValue('mymonopoly_active_games', { map_id: 'metros' }), 1);

    // Current turn player rolls dice
    const gs = startedMsg.payload.gameState;
    const roller = gs.turn.player === hostJoined.payload.slotId ? host : guest;
    const other = roller === host ? guest : host;
    const otherSlot = other === host ? hostJoined.payload.slotId : guestJoined.payload.slotId;

    roller.send({ type: 'GAME_ACTION', payload: { action: { type: 'ROLL' } } });
    await host.waitFor(
      (m) => m.type === 'GAME_STATE' && m.payload.events.some((e) => e.type === 'DiceRolled')
    );
    assert.equal(
      await getMetricValue('mymonopoly_dice_rolls_total', { map_id: 'metros' }),
      beforeDice + 1
    );

    // Propose a trade & let guest forfeit so trade cancels & match completes
    roller.send({
      type: 'GAME_ACTION',
      payload: {
        action: {
          type: 'PROPOSE_TRADE',
          offer: {
            from: gs.turn.player,
            to: otherSlot,
            offerTiles: [],
            offerCash: 50,
            offerCards: [],
            requestTiles: [],
            requestCash: 25,
            requestCards: [],
          },
        },
      },
    });
    await host.waitFor(
      (m) => m.type === 'GAME_STATE' && m.payload.events.some((e) => e.type === 'TradeProposed')
    );
    assert.equal(
      await getMetricValue('mymonopoly_trades_total', { map_id: 'metros', result: 'proposed' }),
      beforeTradeProposed + 1
    );

    // Forfeit ends match & records completion, duration, trade cancellation, and clears active game
    other.send({ type: 'LEAVE_GAME', payload: {} });
    await roller.waitFor((m) => m.type === 'GAME_STATE' && m.payload.gameState.turn.phase === 'GAME_OVER');

    assert.equal(await getMetricValue('mymonopoly_active_games', { map_id: 'metros' }), 0);
    assert.equal(
      await getMetricValue('mymonopoly_games_completed_total', {
        map_id: 'metros',
        reason: 'last_standing',
      }),
      beforeCompleted + 1
    );
    assert.ok(
      (await getMetricValue('mymonopoly_trades_total', { map_id: 'metros', result: 'cancelled' })) >=
        beforeTradeCancelled + 1
    );
    assert.ok((await getMetricValue('mymonopoly_game_duration_seconds_count', { map_id: 'metros' })) >= 1);

    await host.close();
    await guest.close();
    await new Promise((r) => setTimeout(r, 30));
    assert.ok((await getMetricValue('mymonopoly_ws_disconnections_total')) >= beforeWsDisconnects + 2);
  } finally {
    await host.close().catch(() => {});
    await guest.close().catch(() => {});
    await srv.close();
  }
});
