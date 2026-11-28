import express from 'express';
import http from 'http';
import os from 'os';
import path from 'path';
import fs from 'fs';
import { WebSocketServer, WebSocket } from 'ws';
import type { ClientMessage, ServerMessage } from '../src/network/types';
import { RoomManager } from './roomManager';

export function getLanIpAddresses(): string[] {
  const ifaces = os.networkInterfaces();
  const ips: string[] = [];
  for (const list of Object.values(ifaces)) {
    if (!list) continue;
    for (const info of list) {
      if (info.family === 'IPv4' && !info.internal) {
        ips.push(info.address);
      }
    }
  }
  return ips;
}

export interface StartedServer {
  port: number;
  host: string;
  httpServer: http.Server;
  wss: WebSocketServer;
  roomManager: RoomManager;
  close: () => Promise<void>;
}

export function startGameServer(options?: {
  port?: number;
  host?: string;
  serveStatic?: boolean;
}): Promise<StartedServer> {
  const port = options?.port ?? Number(process.env.PORT || 3001);
  const host = options?.host ?? process.env.HOST ?? '0.0.0.0';
  const app = express();
  const roomManager = new RoomManager();

  // CORS middleware – in production restrict to FRONTEND_URL env var if set
  const allowedOrigin = process.env.FRONTEND_URL?.trim() || null;
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    // Allow any origin in development or when FRONTEND_URL is not set.
    // In production set FRONTEND_URL to your Render frontend URL.
    const allow =
      !allowedOrigin ||
      (origin && (origin === allowedOrigin || origin.endsWith('.onrender.com')));
    res.setHeader('Access-Control-Allow-Origin', allow ? (origin || '*') : '');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      port,
      lanIps: getLanIpAddresses(),
      roomsCount: roomManager.getRoomsCount(),
    });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const summary = roomManager.getRoomSummary(req.params.code);
    if (!summary.exists) {
      res.status(404).json(summary);
      return;
    }
    res.json(summary);
  });

  // Optionally serve built production frontend (`dist/`)
  const distDir = path.resolve(process.cwd(), 'dist');
  const shouldServeStatic =
    options?.serveStatic ??
    ((process.env.NODE_ENV === 'production' || process.argv.includes('--serve')) &&
      fs.existsSync(distDir));
  if (shouldServeStatic && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  let sinkSeq = 1;
  const aliveMap = new WeakMap<WebSocket, boolean>();

  wss.on('connection', (ws: WebSocket) => {
    const sinkId = `ws_${sinkSeq++}`;
    aliveMap.set(ws, true);

    roomManager.registerSink({
      id: sinkId,
      send: (msg: ServerMessage) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(msg));
        }
      },
    });

    ws.on('pong', () => {
      aliveMap.set(ws, true);
    });

    ws.on('message', (raw: Buffer | string) => {
      try {
        const text = typeof raw === 'string' ? raw : raw.toString('utf8');
        const msg = JSON.parse(text) as ClientMessage;
        if (!msg || typeof msg.type !== 'string') return;
        roomManager.handleMessage(sinkId, msg);
      } catch {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'ERROR',
              payload: { code: 'BAD_MESSAGE', message: 'Invalid JSON payload.' },
            } satisfies ServerMessage)
          );
        }
      }
    });

    ws.on('close', () => {
      roomManager.unregisterSink(sinkId);
    });

    ws.on('error', () => {
      roomManager.unregisterSink(sinkId);
    });
  });

  // Heartbeat to detect stale LAN sockets promptly
  const heartbeatInterval = setInterval(() => {
    for (const ws of wss.clients) {
      if (aliveMap.get(ws) === false) {
        ws.terminate();
        continue;
      }
      aliveMap.set(ws, false);
      ws.ping();
    }
  }, 15_000);
  heartbeatInterval.unref?.();

  return new Promise((resolve, reject) => {
    httpServer.on('error', reject);
    httpServer.listen(port, host, () => {
      const addr = httpServer.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      resolve({
        port: actualPort,
        host,
        httpServer,
        wss,
        roomManager,
        close: () =>
          new Promise<void>((resClose) => {
            clearInterval(heartbeatInterval);
            roomManager.destroy();
            for (const ws of wss.clients) {
              ws.terminate();
            }
            wss.close(() => {
              httpServer.close(() => resClose());
            });
          }),
      });
    });
  });
}

// Start directly if executed as entrypoint
const isMain =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.resolve(process.argv[1]).endsWith(path.join('server', 'index.ts'));

if (isMain) {
  startGameServer().then((srv) => {
    const ips = getLanIpAddresses();
    console.log(`\n[KMITCoons Server] Listening on http://${srv.host}:${srv.port} (WS /ws)`);
    if (ips.length > 0) {
      console.log(`[KMITCoons Server] Local Wi-Fi / LAN IPs: ${ips.join(', ')}`);
      console.log(`[KMITCoons Server] Dev frontend URL for friends: http://${ips[0]}:3000`);
    }
  }).catch((err) => {
    console.error('[KMITCoons Server] Failed to start:', err);
    process.exit(1);
  });
}
