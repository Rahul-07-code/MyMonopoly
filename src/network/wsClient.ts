/**
 * WebSocket client for authoritative LAN / online multiplayer.
 * Resolves URL dynamically from VITE_SERVER_URL or window.location.host so
 * LAN devices connecting to http://<host-ip>:3000 or :3001 connect seamlessly
 * without hardcoded localhost URLs.
 */

import type { ClientMessage, ServerHealthInfo, ServerMessage } from './types';

export type WsStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export function resolveApiBaseUrl(): string {
  const envUrl = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_SERVER_URL;
  if (envUrl) return envUrl.replace(/\/+$/, '');
  if (typeof window !== 'undefined') return '';
  return 'http://127.0.0.1:3001';
}

export function resolveWsUrl(): string {
  const envUrl = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_SERVER_URL;
  if (envUrl) {
    const u = new URL(envUrl);
    const proto = u.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${u.host}/ws`;
  }
  if (typeof window !== 'undefined') {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }
  return 'ws://127.0.0.1:3001/ws';
}

export async function fetchServerHealth(): Promise<ServerHealthInfo | null> {
  try {
    const res = await fetch(`${resolveApiBaseUrl()}/api/health`);
    if (!res.ok) return null;
    return (await res.json()) as ServerHealthInfo;
  } catch {
    return null;
  }
}

export async function checkRoomExists(code: string): Promise<{
  exists: boolean;
  code?: string;
  name?: string;
  phase?: string;
  mapId?: string;
  memberCount?: number;
  maxPlayers?: number;
} | null> {
  try {
    const res = await fetch(`${resolveApiBaseUrl()}/api/rooms/${encodeURIComponent(code)}`);
    if (res.status === 404) return { exists: false };
    if (!res.ok) return null;
    return (await res.json()) as {
      exists: boolean;
      code?: string;
      name?: string;
      phase?: string;
      mapId?: string;
      memberCount?: number;
      maxPlayers?: number;
    };
  } catch {
    return null;
  }
}

type MessageListener = (msg: ServerMessage) => void;
type StatusListener = (status: WsStatus) => void;

class MultiplayerSocketClient {
  private ws: WebSocket | null = null;
  private status: WsStatus = 'disconnected';
  private pendingQueue: ClientMessage[] = [];
  private msgListeners = new Set<MessageListener>();
  private statusListeners = new Set<StatusListener>();
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private intentionalClose = false;
  private pingTimer: number | null = null;

  public getStatus(): WsStatus {
    return this.status;
  }

  public onMessage(fn: MessageListener): () => void {
    this.msgListeners.add(fn);
    return () => this.msgListeners.delete(fn);
  }

  public onStatus(fn: StatusListener): () => void {
    this.statusListeners.add(fn);
    return () => this.statusListeners.delete(fn);
  }

  public connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.intentionalClose = false;
    this.setStatus(this.reconnectAttempt > 0 ? 'reconnecting' : 'connecting');

    const url = resolveWsUrl();
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.reconnectAttempt = 0;
      this.setStatus('connected');
      while (this.pendingQueue.length > 0 && ws.readyState === WebSocket.OPEN) {
        const next = this.pendingQueue.shift()!;
        ws.send(JSON.stringify(next));
      }
      this.startPingLoop();
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as ServerMessage;
        for (const fn of this.msgListeners) fn(msg);
      } catch {
        // Ignore malformed server frame
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.stopPingLoop();
      if (this.intentionalClose) {
        this.setStatus('disconnected');
        return;
      }
      this.setStatus('reconnecting');
      const delay = Math.min(8000, 750 * Math.pow(1.6, this.reconnectAttempt));
      this.reconnectAttempt++;
      this.reconnectTimer = window.setTimeout(() => {
        this.reconnectTimer = null;
        this.connect();
      }, delay);
    };

    ws.onerror = () => {
      // onclose handles reconnect
    };
  }

  public send(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
      return;
    }
    this.pendingQueue.push(msg);
    if (!this.ws || this.ws.readyState === WebSocket.CLOSED) {
      this.connect();
    }
  }

  public disconnect(): void {
    this.intentionalClose = true;
    this.pendingQueue = [];
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopPingLoop();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.reconnectAttempt = 0;
    this.setStatus('disconnected');
  }

  private setStatus(next: WsStatus): void {
    this.status = next;
    for (const fn of this.statusListeners) fn(next);
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.pingTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'PING', payload: { ts: Date.now() } }));
      }
    }, 10_000);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }
}

export const wsClient = new MultiplayerSocketClient();
