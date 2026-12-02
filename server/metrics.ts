import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  Counter,
  Gauge,
  Histogram,
  Registry,
  collectDefaultMetrics,
} from 'prom-client';
import type { GameEvent, MapId } from '../src/engine/types';

export const KNOWN_MAP_IDS: readonly MapId[] = [
  'metros',
  'india',
  'neotokyo',
  'island',
  'kmitians-only',
  'ipl-cricket-universe',
] as const;

const KNOWN_MAP_SET = new Set<string>(KNOWN_MAP_IDS);

export function normalizeMapId(raw: string | undefined): string {
  return raw && KNOWN_MAP_SET.has(raw) ? raw : 'unknown';
}

/**
 * Normalize HTTP paths to a strictly bounded set of route templates
 * so dynamic room codes or arbitrary URLs never explode Prometheus cardinality.
 */
export function normalizeHttpRoute(reqPath: string): string {
  if (reqPath === '/api/health') return '/api/health';
  if (reqPath === '/metrics') return '/metrics';
  if (reqPath.startsWith('/api/rooms/')) return '/api/rooms/:code';
  if (reqPath.startsWith('/api/')) return '/api/other';
  if (reqPath === '/ws') return '/ws';
  if (reqPath.startsWith('/assets/')) return '/assets';
  if (reqPath === '/' || reqPath === '/index.html') return '/';
  return '/spa';
}

/**
 * Constant-time Bearer token check for `/metrics`.
 * - If `METRICS_TOKEN` env var is configured, require matching `Authorization: Bearer <token>`.
 * - If `METRICS_TOKEN` is NOT set:
 *   - In production (`NODE_ENV === 'production'`), fail closed (503) to avoid accidental public exposure.
 *   - In non-production dev/test, allow loopback-only requests (127.0.0.1 / ::1).
 */
export function verifyMetricsAccess(
  req: Request,
  configuredToken = process.env.METRICS_TOKEN?.trim() || '',
  isProd = process.env.NODE_ENV === 'production'
): { allowed: boolean; status: number; message?: string } {
  if (configuredToken) {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) {
      return { allowed: false, status: 401, message: 'Unauthorized: Bearer token required.' };
    }
    const provided = auth.slice('Bearer '.length).trim();
    const expectedBuf = Buffer.from(configuredToken, 'utf8');
    const providedBuf = Buffer.from(provided, 'utf8');
    if (
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      return { allowed: false, status: 401, message: 'Unauthorized: Invalid metrics token.' };
    }
    return { allowed: true, status: 200 };
  }

  if (isProd) {
    return {
      allowed: false,
      status: 503,
      message: 'Metrics endpoint disabled: METRICS_TOKEN is not configured.',
    };
  }

  const remote = req.socket?.remoteAddress ?? req.ip ?? '';
  const isLoopback =
    remote === '127.0.0.1' ||
    remote === '::1' ||
    remote === '::ffff:127.0.0.1';
  if (!isLoopback) {
    return {
      allowed: false,
      status: 401,
      message: 'Unauthorized: METRICS_TOKEN required for non-local requests.',
    };
  }
  return { allowed: true, status: 200 };
}

class MetricsService {
  public readonly register: Registry;

  // ── User & Session Metrics ──────────────────────────────────────────────────
  public readonly playerSessionsCreatedTotal: Counter;
  public readonly activePlayers: Gauge;
  public readonly maxConcurrentPlayers: Gauge;
  public readonly playerJoinsTotal: Counter<'map_id'>;
  public readonly playerDisconnectsTotal: Counter;
  public readonly playerReconnectionsTotal: Counter<'status'>;
  public readonly roomExitsTotal: Counter<'reason'>;
  public readonly sessionDurationSeconds: Histogram;

  // ── Multiplayer & Room Metrics ──────────────────────────────────────────────
  public readonly activeRooms: Gauge;
  public readonly roomsCreatedTotal: Counter<'map_id'>;
  public readonly roomCreationFailuresTotal: Counter<'reason'>;
  public readonly roomJoinFailuresTotal: Counter<'reason'>;
  public readonly gamesStartedTotal: Counter<'map_id'>;
  public readonly gamesCompletedTotal: Counter<'map_id' | 'reason'>;
  public readonly activeGames: Gauge<'map_id'>;
  public readonly playersPerGame: Histogram<'map_id'>;

  // ── Game Activity & Trade Metrics ───────────────────────────────────────────
  public readonly diceRollsTotal: Counter<'map_id'>;
  public readonly propertyPurchasesTotal: Counter<'map_id' | 'source'>;
  public readonly auctionsTotal: Counter<'map_id' | 'result'>;
  public readonly rentTransactionsTotal: Counter<'map_id'>;
  public readonly bankruptciesTotal: Counter<'map_id'>;
  public readonly playerEliminationsTotal: Counter<'map_id' | 'reason'>;
  public readonly gameDurationSeconds: Histogram<'map_id'>;
  public readonly tradesTotal: Counter<'map_id' | 'result'>;

  // ── Backend & WebSocket Performance Metrics ─────────────────────────────────
  public readonly httpRequestsTotal: Counter<'method' | 'route' | 'status'>;
  public readonly httpRequestDurationSeconds: Histogram<'method' | 'route' | 'status'>;
  public readonly httpErrorsTotal: Counter<'method' | 'route' | 'status'>;
  public readonly wsConnectionsActive: Gauge;
  public readonly wsConnectionFailuresTotal: Counter<'reason'>;
  public readonly wsDisconnectionsTotal: Counter;
  public readonly backendExceptionsTotal: Counter<'source'>;
  public readonly processUptimeSeconds: Gauge;

  private maxConcurrent = 0;

  constructor() {
    this.register = new Registry();
    collectDefaultMetrics({ register: this.register });

    this.playerSessionsCreatedTotal = new Counter({
      name: 'mymonopoly_player_sessions_created_total',
      help: 'Total unique human player sessions created (excludes reconnections)',
      registers: [this.register],
    });

    this.activePlayers = new Gauge({
      name: 'mymonopoly_active_players',
      help: 'Current number of connected active human player sessions',
      registers: [this.register],
    });

    this.maxConcurrentPlayers = new Gauge({
      name: 'mymonopoly_max_concurrent_players',
      help: 'Maximum concurrent active human players observed since server start',
      registers: [this.register],
    });

    this.playerJoinsTotal = new Counter({
      name: 'mymonopoly_player_joins_total',
      help: 'Total fresh human room joins (host creations + guest joins)',
      labelNames: ['map_id'],
      registers: [this.register],
    });

    this.playerDisconnectsTotal = new Counter({
      name: 'mymonopoly_player_disconnects_total',
      help: 'Total unexpected human player WebSocket disconnections',
      registers: [this.register],
    });

    this.playerReconnectionsTotal = new Counter({
      name: 'mymonopoly_player_reconnections_total',
      help: 'Total player reconnection outcomes by status (attempt, success, failed)',
      labelNames: ['status'],
      registers: [this.register],
    });

    this.roomExitsTotal = new Counter({
      name: 'mymonopoly_room_exits_total',
      help: 'Total room exits by reason (lobby_leave, forfeit, kicked, expired)',
      labelNames: ['reason'],
      registers: [this.register],
    });

    this.sessionDurationSeconds = new Histogram({
      name: 'mymonopoly_session_duration_seconds',
      help: 'Duration of human player sessions in seconds',
      buckets: [5, 30, 60, 180, 300, 600, 1200, 1800, 3600],
      registers: [this.register],
    });

    this.activeRooms = new Gauge({
      name: 'mymonopoly_active_rooms',
      help: 'Current number of active multiplayer rooms',
      registers: [this.register],
    });

    this.roomsCreatedTotal = new Counter({
      name: 'mymonopoly_rooms_created_total',
      help: 'Total multiplayer rooms created per map',
      labelNames: ['map_id'],
      registers: [this.register],
    });

    this.roomCreationFailuresTotal = new Counter({
      name: 'mymonopoly_room_creation_failures_total',
      help: 'Total failed room creation attempts by reason',
      labelNames: ['reason'],
      registers: [this.register],
    });

    this.roomJoinFailuresTotal = new Counter({
      name: 'mymonopoly_room_join_failures_total',
      help: 'Total failed room join attempts by reason',
      labelNames: ['reason'],
      registers: [this.register],
    });

    this.gamesStartedTotal = new Counter({
      name: 'mymonopoly_games_started_total',
      help: 'Total multiplayer matches started per map',
      labelNames: ['map_id'],
      registers: [this.register],
    });

    this.gamesCompletedTotal = new Counter({
      name: 'mymonopoly_games_completed_total',
      help: 'Total multiplayer matches completed per map and reason',
      labelNames: ['map_id', 'reason'],
      registers: [this.register],
    });

    this.activeGames = new Gauge({
      name: 'mymonopoly_active_games',
      help: 'Current multiplayer matches actively in progress per map',
      labelNames: ['map_id'],
      registers: [this.register],
    });

    this.playersPerGame = new Histogram({
      name: 'mymonopoly_players_per_game',
      help: 'Number of total players (humans + bots) per started match',
      labelNames: ['map_id'],
      buckets: [2, 3, 4, 5, 6, 7, 8],
      registers: [this.register],
    });

    this.diceRollsTotal = new Counter({
      name: 'mymonopoly_dice_rolls_total',
      help: 'Total authoritative dice rolls executed per map',
      labelNames: ['map_id'],
      registers: [this.register],
    });

    this.propertyPurchasesTotal = new Counter({
      name: 'mymonopoly_property_purchases_total',
      help: 'Total property purchases per map and acquisition source (buy, auction)',
      labelNames: ['map_id', 'source'],
      registers: [this.register],
    });

    this.auctionsTotal = new Counter({
      name: 'mymonopoly_auctions_total',
      help: 'Total completed property auctions per map and result (sold, unsold)',
      labelNames: ['map_id', 'result'],
      registers: [this.register],
    });

    this.rentTransactionsTotal = new Counter({
      name: 'mymonopoly_rent_transactions_total',
      help: 'Total rent payments recorded per map',
      labelNames: ['map_id'],
      registers: [this.register],
    });

    this.bankruptciesTotal = new Counter({
      name: 'mymonopoly_bankruptcies_total',
      help: 'Total player bankruptcy events per map',
      labelNames: ['map_id'],
      registers: [this.register],
    });

    this.playerEliminationsTotal = new Counter({
      name: 'mymonopoly_player_eliminations_total',
      help: 'Total player eliminations per map and reason (bankrupt, left_game)',
      labelNames: ['map_id', 'reason'],
      registers: [this.register],
    });

    this.gameDurationSeconds = new Histogram({
      name: 'mymonopoly_game_duration_seconds',
      help: 'Completed multiplayer match duration in seconds per map',
      labelNames: ['map_id'],
      buckets: [30, 60, 180, 300, 600, 900, 1800, 3600],
      registers: [this.register],
    });

    this.tradesTotal = new Counter({
      name: 'mymonopoly_trades_total',
      help: 'Total trade offer lifecycle events per map and result',
      labelNames: ['map_id', 'result'],
      registers: [this.register],
    });

    this.httpRequestsTotal = new Counter({
      name: 'mymonopoly_http_requests_total',
      help: 'Total HTTP requests served',
      labelNames: ['method', 'route', 'status'],
      registers: [this.register],
    });

    this.httpRequestDurationSeconds = new Histogram({
      name: 'mymonopoly_http_request_duration_seconds',
      help: 'HTTP request latency in seconds',
      labelNames: ['method', 'route', 'status'],
      buckets: [0.002, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5],
      registers: [this.register],
    });

    this.httpErrorsTotal = new Counter({
      name: 'mymonopoly_http_errors_total',
      help: 'Total HTTP 4xx and 5xx responses',
      labelNames: ['method', 'route', 'status'],
      registers: [this.register],
    });

    this.wsConnectionsActive = new Gauge({
      name: 'mymonopoly_ws_connections_active',
      help: 'Current number of open WebSocket connections',
      registers: [this.register],
    });

    this.wsConnectionFailuresTotal = new Counter({
      name: 'mymonopoly_ws_connection_failures_total',
      help: 'Total WebSocket connection or message parsing failures',
      labelNames: ['reason'],
      registers: [this.register],
    });

    this.wsDisconnectionsTotal = new Counter({
      name: 'mymonopoly_ws_disconnections_total',
      help: 'Total WebSocket connection closures',
      registers: [this.register],
    });

    this.backendExceptionsTotal = new Counter({
      name: 'mymonopoly_backend_exceptions_total',
      help: 'Total caught backend exceptions by source',
      labelNames: ['source'],
      registers: [this.register],
    });

    this.processUptimeSeconds = new Gauge({
      name: 'mymonopoly_process_uptime_seconds',
      help: 'Node.js backend process uptime in seconds',
      registers: [this.register],
    });

    for (const mapId of KNOWN_MAP_IDS) {
      this.activeGames.set({ map_id: mapId }, 0);
    }
  }

  public syncSnapshotGauges(snapshot: {
    activeRooms: number;
    activePlayers: number;
    activeGamesByMap: Record<string, number>;
  }): void {
    this.activeRooms.set(snapshot.activeRooms);
    this.activePlayers.set(snapshot.activePlayers);
    if (snapshot.activePlayers > this.maxConcurrent) {
      this.maxConcurrent = snapshot.activePlayers;
      this.maxConcurrentPlayers.set(this.maxConcurrent);
    }
    for (const mapId of KNOWN_MAP_IDS) {
      this.activeGames.set({ map_id: mapId }, snapshot.activeGamesByMap[mapId] ?? 0);
    }
  }

  public recordGameEvents(rawMapId: MapId, events: GameEvent[]): void {
    const mapId = normalizeMapId(rawMapId);
    for (const ev of events) {
      switch (ev.type) {
        case 'DiceRolled':
          this.diceRollsTotal.inc({ map_id: mapId });
          break;
        case 'TileBought':
          this.propertyPurchasesTotal.inc({ map_id: mapId, source: 'buy' });
          break;
        case 'AuctionEnded':
          if (ev.winnerId) {
            this.auctionsTotal.inc({ map_id: mapId, result: 'sold' });
            this.propertyPurchasesTotal.inc({ map_id: mapId, source: 'auction' });
          } else {
            this.auctionsTotal.inc({ map_id: mapId, result: 'unsold' });
          }
          break;
        case 'MoneyMoved':
          if (ev.category === 'rent') {
            this.rentTransactionsTotal.inc({ map_id: mapId });
          }
          break;
        case 'PlayerBankrupt':
          this.bankruptciesTotal.inc({ map_id: mapId });
          this.playerEliminationsTotal.inc({ map_id: mapId, reason: 'bankrupt' });
          break;
        case 'PlayerLeft':
          this.playerEliminationsTotal.inc({ map_id: mapId, reason: 'left_game' });
          break;
        case 'TradeProposed':
          this.tradesTotal.inc({ map_id: mapId, result: 'proposed' });
          break;
        case 'TradeCountered':
          this.tradesTotal.inc({ map_id: mapId, result: 'countered' });
          break;
        case 'TradeDeclined':
          this.tradesTotal.inc({ map_id: mapId, result: 'rejected' });
          break;
        case 'TradeCancelled':
          this.tradesTotal.inc({ map_id: mapId, result: 'cancelled' });
          break;
        case 'TradeCompleted':
          this.tradesTotal.inc({ map_id: mapId, result: 'accepted' });
          break;
      }
    }
  }

  public httpMiddleware = (req: Request, res: Response, next: NextFunction): void => {
    const startNs = process.hrtime.bigint();
    const route = normalizeHttpRoute(req.path);
    const method = (req.method || 'GET').toUpperCase();

    res.on('finish', () => {
      const elapsedSec = Number(process.hrtime.bigint() - startNs) / 1e9;
      const status = String(res.statusCode);
      this.httpRequestsTotal.inc({ method, route, status });
      this.httpRequestDurationSeconds.observe({ method, route, status }, elapsedSec);
      if (res.statusCode >= 400) {
        this.httpErrorsTotal.inc({ method, route, status });
      }
    });

    next();
  };

  public async renderMetricsText(): Promise<{ contentType: string; body: string }> {
    this.processUptimeSeconds.set(process.uptime());
    return {
      contentType: this.register.contentType,
      body: await this.register.metrics(),
    };
  }
}

export const metrics = new MetricsService();
