import { decideBotAction } from '../src/bots/brain';
import {
  BOT_NAMES,
  DEFAULT_HOUSE_RULES,
  PLAYER_COLORS,
  TOKENS,
} from '../src/data/constants';
import { getMapById } from '../src/data/maps';
import { applyAction, createInitialState, validateMultiplayerAction } from '../src/engine/reducer';
import { addLog } from '../src/engine/ledger';
import { getPlayer } from '../src/engine/selectors';
import { KMIT_MAP_ID } from '../src/kmit/kmitTheme';
import { IPL_MAP_ID } from '../src/ipl/iplTheme';
import type {
  Action,
  BotSpeed,
  Difficulty,
  GameEvent,
  GameState,
  HouseRules,
  MapId,
  MatchConfig,
  PlayerSlotConfig,
  TokenId,
  TurnOrderMode,
} from '../src/engine/types';
import {
  generateRoomCode,
  generateSessionToken,
  isValidRoomCode,
  normaliseRoomCode,
} from '../src/network/roomCode';
import type {
  ChatMessagePayload,
  ClientMessage,
  PublicRoomState,
  RoomMember,
  ServerMessage,
} from '../src/network/types';
import { metrics, normalizeMapId } from './metrics';

export interface ClientSink {
  id: string;
  send: (msg: ServerMessage) => void;
}

interface InternalMember extends RoomMember {
  reconnectToken: string;
  sinkId: string | null;
}

interface InternalRoom {
  code: string;
  name: string;
  maxPlayers: number;
  mapId: MapId;
  turnOrder: TurnOrderMode;
  houseRules: HouseRules;
  botSpeed: BotSpeed;
  phase: 'lobby' | 'playing' | 'gameover';
  members: InternalMember[];
  gameState: GameState | null;
  createdAt: number;
  matchStartedAt: number | null;
  seed: number;
  nextSlotSeq: number;
  botTimer: ReturnType<typeof setTimeout> | null;
  turnTimer: ReturnType<typeof setTimeout> | null;
  auctionTimer: ReturnType<typeof setTimeout> | null;
  disconnectTimers: Map<string, ReturnType<typeof setTimeout>>;
  deadlineMs: number | null;
  timerKind: 'turn' | 'auction' | null;
  lastAuctionSignature: string | null;
  lastTurnSignature: string | null;
  chatHistory: ChatMessagePayload[];
  chatTimestamps: Map<string, number[]>;
}

const MAX_CHAT_HISTORY = 100;
const CHAT_MAX_LEN = 200;
const CHAT_RATE_LIMIT_COUNT = 5;
const CHAT_RATE_LIMIT_WINDOW_MS = 5000;
const ALLOWED_REACTION_EMOJIS = new Set(['🎉', '🔥', '😂', '😱', '💸', '🏆']);

const BOT_DELAY_MS: Record<BotSpeed, number> = {
  normal: 1100,
  fast: 450,
  instant: 120,
};

const VALID_MAPS: MapId[] = ['metros', 'india', 'neotokyo', 'island', KMIT_MAP_ID, IPL_MAP_ID];

export class RoomManager {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly sinks = new Map<string, ClientSink>();
  private readonly sinkToRoom = new Map<string, { roomCode: string; memberId: string }>();
  private seq = 1;

  public registerSink(sink: ClientSink): void {
    this.sinks.set(sink.id, sink);
  }

  public unregisterSink(sinkId: string): void {
    this.handleDisconnect(sinkId);
    this.sinks.delete(sinkId);
  }

  public getRoomSummary(rawCode: string): {
    exists: boolean;
    code?: string;
    name?: string;
    phase?: string;
    mapId?: MapId;
    memberCount?: number;
    maxPlayers?: number;
  } {
    const code = normaliseRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) return { exists: false };
    return {
      exists: true,
      code: room.code,
      name: room.name,
      phase: room.phase,
      mapId: room.mapId,
      memberCount: room.members.length,
      maxPlayers: room.maxPlayers,
    };
  }

  public getRoomsCount(): number {
    return this.rooms.size;
  }

  public handleMessage(sinkId: string, msg: ClientMessage): void {
    switch (msg.type) {
      case 'PING':
        this.sendToSink(sinkId, { type: 'PONG', payload: { ts: msg.payload.ts } });
        return;
      case 'CREATE_ROOM':
        this.createRoom(sinkId, msg.payload);
        return;
      case 'JOIN_ROOM':
        this.joinRoom(sinkId, msg.payload);
        return;
      case 'LEAVE_ROOM':
        this.leaveRoom(sinkId);
        return;
      case 'UPDATE_LOBBY':
        this.updateLobby(sinkId, msg.payload);
        return;
      case 'ADD_BOT':
        this.addBot(sinkId, msg.payload.difficulty ?? 'medium');
        return;
      case 'REMOVE_MEMBER':
        this.removeMember(sinkId, msg.payload.memberId);
        return;
      case 'UPDATE_SELF':
        this.updateSelf(sinkId, msg.payload);
        return;
      case 'START_GAME':
        this.startGame(sinkId);
        return;
      case 'GAME_ACTION':
        this.handleGameAction(sinkId, msg.payload.action);
        return;
      case 'LEAVE_GAME':
      case 'player:leave_game':
        this.handleLeaveGame(sinkId);
        return;
      case 'PLAY_AGAIN':
        this.playAgain(sinkId);
        return;
      case 'RETURN_TO_LOBBY':
        this.returnToLobby(sinkId);
        return;
      case 'chat:send':
        this.handleChatSend(sinkId, msg.payload?.text);
        return;
      case 'chat:typing':
        this.handleChatTyping(sinkId, Boolean(msg.payload?.typing));
        return;
      case 'chat:react':
        this.handleChatReact(sinkId, msg.payload?.emoji);
        return;
    }
  }

  public destroy(): void {
    for (const room of this.rooms.values()) {
      this.clearRoomTimers(room);
    }
    this.rooms.clear();
    this.sinkToRoom.clear();
    this.sinks.clear();
    this.syncMetrics();
  }

  private syncMetrics(): void {
    let activePlayers = 0;
    const activeGamesByMap: Record<string, number> = {};
    for (const room of this.rooms.values()) {
      for (const m of room.members) {
        if (m.kind === 'human' && m.connected && !m.leftGame) {
          activePlayers++;
        }
      }
      if (room.phase === 'playing') {
        const mId = normalizeMapId(room.mapId);
        activeGamesByMap[mId] = (activeGamesByMap[mId] ?? 0) + 1;
      }
    }
    metrics.syncSnapshotGauges({
      activeRooms: this.rooms.size,
      activePlayers,
      activeGamesByMap,
    });
  }

  private normalizeWinReason(
    events: GameEvent[]
  ): 'last_standing' | 'round_limit' | 'stalemate' | 'completed' {
    const winEv = events.find((e) => e.type === 'GameWon');
    if (!winEv || winEv.type !== 'GameWon') return 'completed';
    const r = winEv.reason.toLowerCase();
    if (r.includes('round limit')) return 'round_limit';
    if (r.includes('stalemate')) return 'stalemate';
    if (r.includes('last tycoon')) return 'last_standing';
    return 'completed';
  }

  private recordMatchStarted(room: InternalRoom): void {
    const mapId = normalizeMapId(room.mapId);
    room.matchStartedAt = Date.now();
    metrics.gamesStartedTotal.inc({ map_id: mapId });
    metrics.playersPerGame.observe({ map_id: mapId }, room.members.length);
    this.syncMetrics();
  }

  private recordMatchCompleted(room: InternalRoom, events: GameEvent[]): void {
    const mapId = normalizeMapId(room.mapId);
    const reason = this.normalizeWinReason(events);
    metrics.gamesCompletedTotal.inc({ map_id: mapId, reason });
    if (room.matchStartedAt !== null) {
      const durationSec = Math.max(0, (Date.now() - room.matchStartedAt) / 1000);
      metrics.gameDurationSeconds.observe({ map_id: mapId }, durationSec);
      room.matchStartedAt = null;
    }
  }

  // ── Room Lifecycle ──────────────────────────────────────────────────────────

  private generateUniqueRoomCode(): string {
    for (let i = 0; i < 32; i++) {
      const code = generateRoomCode(6);
      if (!this.rooms.has(code)) return code;
    }
    return generateRoomCode(8);
  }

  private createRoom(
    sinkId: string,
    payload: Extract<ClientMessage, { type: 'CREATE_ROOM' }>['payload']
  ): void {
    if (!payload || typeof payload !== 'object') {
      metrics.roomCreationFailuresTotal.inc({ reason: 'invalid_payload' });
      this.sendError(sinkId, 'INVALID_PAYLOAD', 'Invalid room creation payload.');
      return;
    }

    // Detach from any previous room
    this.detachSinkFromRoom(sinkId, true);

    const code = this.generateUniqueRoomCode();
    const mapId: MapId =
      payload.mapId && VALID_MAPS.includes(payload.mapId) ? payload.mapId : 'metros';

    const map = getMapById(mapId);
    const maxPlayers = Math.max(2, Math.min(8, Math.floor(payload.maxPlayers ?? 4)));
    const roomName = (payload.roomName ?? '').trim().slice(0, 32) || `${this.cleanName(payload.playerName, 'Host')}'s Room`;

    const houseRules: HouseRules = {
      ...DEFAULT_HOUSE_RULES,
      startingCash: map.defaultStartingCash,
      salary: map.defaultSalary,
      roundLimit: map.defaultRoundLimit,
      ...(payload.houseRules ?? {}),
    };

    const hostToken = payload.token && TOKENS.some((t) => t.id === payload.token) ? payload.token : TOKENS[0].id;
    const hostColor = payload.color && PLAYER_COLORS.some((c) => c.hex === payload.color) ? payload.color : PLAYER_COLORS[0].hex;
    const reconnectToken = generateSessionToken();
    const memberId = `m_${this.seq++}`;

    const hostMember: InternalMember = {
      id: memberId,
      slotId: 'p1',
      name: this.cleanName(payload.playerName, 'Host'),
      kind: 'human',
      difficulty: 'medium',
      token: hostToken,
      color: hostColor,
      ready: true,
      connected: true,
      isHost: true,
      joinedAt: Date.now(),
      reconnectToken,
      sinkId,
    };

    const room: InternalRoom = {
      code,
      name: roomName,
      maxPlayers,
      mapId,
      turnOrder: payload.turnOrder ?? 'random',
      houseRules,
      botSpeed: payload.botSpeed ?? 'fast',
      phase: 'lobby',
      members: [hostMember],
      gameState: null,
      createdAt: Date.now(),
      matchStartedAt: null,
      seed: Math.floor(Date.now() % 1000000) || 4242,
      nextSlotSeq: 2,
      botTimer: null,
      turnTimer: null,
      auctionTimer: null,
      disconnectTimers: new Map(),
      deadlineMs: null,
      timerKind: null,
      lastAuctionSignature: null,
      lastTurnSignature: null,
      chatHistory: [],
      chatTimestamps: new Map(),
    };

    this.rooms.set(code, room);
    this.sinkToRoom.set(sinkId, { roomCode: code, memberId });

    const normalizedMap = normalizeMapId(mapId);
    metrics.roomsCreatedTotal.inc({ map_id: normalizedMap });
    metrics.playerSessionsCreatedTotal.inc();
    metrics.playerJoinsTotal.inc({ map_id: normalizedMap });
    this.syncMetrics();

    this.sendToSink(sinkId, {
      type: 'ROOM_JOINED',
      payload: {
        room: this.toPublicRoom(room),
        memberId,
        slotId: hostMember.slotId,
        reconnectToken,
        gameState: null,
      },
    });
  }

  private joinRoom(
    sinkId: string,
    payload: Extract<ClientMessage, { type: 'JOIN_ROOM' }>['payload']
  ): void {
    const code = normaliseRoomCode(payload.roomCode ?? '');
    if (!isValidRoomCode(code)) {
      metrics.roomJoinFailuresTotal.inc({ reason: 'invalid_code' });
      this.sendError(sinkId, 'INVALID_CODE', 'Enter a valid 4–10 character room code.');
      return;
    }

    const room = this.rooms.get(code);
    if (!room) {
      metrics.roomJoinFailuresTotal.inc({ reason: 'not_found' });
      this.sendError(
        sinkId,
        'ROOM_NOT_FOUND',
        `Room "${code}" was not found. Verify the code and make sure the host room is open.`
      );
      return;
    }

    // 1. Check Reconnect Token first (allows rejoining mid-match or lobby without duplicating)
    if (payload.reconnectToken) {
      metrics.playerReconnectionsTotal.inc({ status: 'attempt' });
      const existing = room.members.find((m) => m.reconnectToken === payload.reconnectToken);
      if (existing) {
        this.detachSinkFromRoom(sinkId, true);
        if (existing.sinkId && existing.sinkId !== sinkId) {
          this.sinkToRoom.delete(existing.sinkId);
        }
        const timer = room.disconnectTimers.get(existing.id);
        if (timer) {
          clearTimeout(timer);
          room.disconnectTimers.delete(existing.id);
        }
        existing.connected = true;
        existing.sinkId = sinkId;
        metrics.playerReconnectionsTotal.inc({ status: 'success' });

        if (room.gameState) {
          const gp = getPlayer(room.gameState, existing.slotId);
          if (gp && gp.kind === 'human' && gp.takenOverByBot) {
            gp.takenOverByBot = false;
            gp.consecutiveTimeouts = 0;
          }
          addLog(
            room.gameState,
            existing.slotId,
            'BANK',
            0,
            'system',
            `${existing.name} reconnected to the game.`
          );
        }

        this.sinkToRoom.set(sinkId, { roomCode: room.code, memberId: existing.id });
        this.syncMetrics();
        this.sendToSink(sinkId, {
          type: 'ROOM_JOINED',
          payload: {
            room: this.toPublicRoom(room),
            memberId: existing.id,
            slotId: existing.slotId,
            reconnectToken: existing.reconnectToken,
            gameState: room.gameState,
          },
        });
        this.sendToSink(sinkId, {
          type: 'chat:history',
          payload: { messages: room.chatHistory },
        });
        this.broadcastRoomState(room);
        if (room.gameState) {
          this.broadcastGameState(room, []);
          this.syncTimersAndBots(room);
        }
        return;
      }
      metrics.playerReconnectionsTotal.inc({ status: 'failed' });
    }

    // 2. Fresh join validation
    if (room.phase !== 'lobby') {
      metrics.roomJoinFailuresTotal.inc({ reason: 'match_started' });
      this.sendError(
        sinkId,
        'MATCH_STARTED',
        `Room "${code}" has already started. New players cannot join mid-match.`
      );
      return;
    }

    if (room.members.length >= room.maxPlayers) {
      metrics.roomJoinFailuresTotal.inc({ reason: 'room_full' });
      this.sendError(
        sinkId,
        'ROOM_FULL',
        `Room "${code}" is full (${room.maxPlayers}/${room.maxPlayers} players).`
      );
      return;
    }

    this.detachSinkFromRoom(sinkId, true);

    const uniqueName = this.deduplicateName(room, this.cleanName(payload.playerName, 'Player'));
    const usedTokens = new Set(room.members.map((m) => m.token));
    const usedColors = new Set(room.members.map((m) => m.color));

    const chosenToken: TokenId =
      payload.token && TOKENS.some((t) => t.id === payload.token) && !usedTokens.has(payload.token)
        ? payload.token
        : TOKENS.find((t) => !usedTokens.has(t.id))?.id ?? TOKENS[0].id;

    const chosenColor: string =
      payload.color && PLAYER_COLORS.some((c) => c.hex === payload.color) && !usedColors.has(payload.color)
        ? payload.color
        : PLAYER_COLORS.find((c) => !usedColors.has(c.hex))?.hex ?? PLAYER_COLORS[0].hex;

    const memberId = `m_${this.seq++}`;
    const slotId = `p${room.nextSlotSeq++}`;
    const reconnectToken = generateSessionToken();

    const member: InternalMember = {
      id: memberId,
      slotId,
      name: uniqueName,
      kind: 'human',
      difficulty: 'medium',
      token: chosenToken,
      color: chosenColor,
      ready: false,
      connected: true,
      isHost: false,
      joinedAt: Date.now(),
      reconnectToken,
      sinkId,
    };

    room.members.push(member);
    this.sinkToRoom.set(sinkId, { roomCode: room.code, memberId });
    metrics.playerSessionsCreatedTotal.inc();
    metrics.playerJoinsTotal.inc({ map_id: normalizeMapId(room.mapId) });
    this.syncMetrics();

    this.sendToSink(sinkId, {
      type: 'ROOM_JOINED',
      payload: {
        room: this.toPublicRoom(room),
        memberId,
        slotId,
        reconnectToken,
        gameState: null,
      },
    });
    this.sendToSink(sinkId, {
      type: 'chat:history',
      payload: { messages: room.chatHistory },
    });
    this.broadcastRoomState(room);
    this.pushSystemChat(room, `${uniqueName} joined the room.`);
  }

  private leaveRoom(sinkId: string): void {
    this.detachSinkFromRoom(sinkId, true);
  }

  private handleDisconnect(sinkId: string): void {
    this.detachSinkFromRoom(sinkId, false);
  }

  private detachSinkFromRoom(sinkId: string, explicitLeave: boolean): void {
    const ref = this.sinkToRoom.get(sinkId);
    if (!ref) return;
    this.sinkToRoom.delete(sinkId);

    const room = this.rooms.get(ref.roomCode);
    if (!room) return;
    const member = room.members.find((m) => m.id === ref.memberId);
    if (!member) return;

    // Only act if this sink is still the active sink for the member
    if (member.sinkId !== sinkId) return;
    const wasConnected = member.connected;
    member.sinkId = null;
    member.connected = false;

    if (!explicitLeave && wasConnected) {
      metrics.playerDisconnectsTotal.inc();
    }

    if (room.phase === 'lobby' && explicitLeave) {
      if (member.kind === 'human') {
        metrics.roomExitsTotal.inc({ reason: 'lobby_leave' });
        metrics.sessionDurationSeconds.observe(Math.max(0, (Date.now() - member.joinedAt) / 1000));
      }
      room.members = room.members.filter((m) => m.id !== member.id);
      this.ensureHostOrCleanup(room);
      this.syncMetrics();
      if (this.rooms.has(room.code)) {
        this.broadcastRoomState(room);
        this.pushSystemChat(room, `${member.name} left the room.`);
      }
      return;
    }

    this.syncMetrics();
    this.broadcastRoomState(room);

    if (room.phase === 'playing' && room.gameState && !explicitLeave) {
      addLog(
        room.gameState,
        member.slotId,
        'BANK',
        0,
        'system',
        `${member.name} disconnected from the game.`
      );
      this.broadcastGameState(room, []);
    }

    // Grace period for unexpected network drops
    const existingTimer = room.disconnectTimers.get(member.id);
    if (existingTimer) clearTimeout(existingTimer);

    const graceMs = room.phase === 'lobby' ? 20_000 : 8_000;
    const t = setTimeout(() => {
      room.disconnectTimers.delete(member.id);
      if (member.connected) return;

      if (room.phase === 'lobby') {
        if (member.kind === 'human') {
          metrics.roomExitsTotal.inc({ reason: 'expired' });
          metrics.sessionDurationSeconds.observe(Math.max(0, (Date.now() - member.joinedAt) / 1000));
        }
        room.members = room.members.filter((m) => m.id !== member.id);
        this.ensureHostOrCleanup(room);
        this.syncMetrics();
        if (this.rooms.has(room.code)) {
          this.broadcastRoomState(room);
        }
      } else if (room.gameState) {
        // Mid-match: temporarily let Medium bot cover turns until player reconnects
        const gp = getPlayer(room.gameState, member.slotId);
        if (gp && !gp.bankrupt && gp.kind === 'human') {
          gp.takenOverByBot = true;
          gp.difficulty = 'medium';
          this.broadcastGameState(room, []);
          this.syncTimersAndBots(room);
        }
        // If NO connected humans remain at all, keep room alive for 5 mins then clean up
        const anyHumanConnected = room.members.some((m) => m.kind === 'human' && m.connected);
        if (!anyHumanConnected) {
          this.clearRoomTimers(room);
        }
      }
    }, graceMs);
    t.unref?.();
    room.disconnectTimers.set(member.id, t);
  }

  private ensureHostOrCleanup(room: InternalRoom): void {
    const humans = room.members.filter((m) => m.kind === 'human');
    if (humans.length === 0) {
      this.clearRoomTimers(room);
      this.rooms.delete(room.code);
      return;
    }
    if (!humans.some((h) => h.isHost)) {
      const nextHost = humans.find((h) => h.connected) ?? humans[0];
      if (nextHost) {
        nextHost.isHost = true;
        nextHost.ready = true;
      }
    }
  }

  // ── Lobby Configuration ─────────────────────────────────────────────────────

  private getContext(sinkId: string): { room: InternalRoom; member: InternalMember } | null {
    const ref = this.sinkToRoom.get(sinkId);
    if (!ref) {
      this.sendError(sinkId, 'NOT_IN_ROOM', 'You are not connected to a room.');
      return null;
    }
    const room = this.rooms.get(ref.roomCode);
    const member = room?.members.find((m) => m.id === ref.memberId);
    if (!room || !member) {
      this.sendError(sinkId, 'NOT_IN_ROOM', 'Room session expired.');
      return null;
    }
    return { room, member };
  }

  private updateLobby(
    sinkId: string,
    payload: Extract<ClientMessage, { type: 'UPDATE_LOBBY' }>['payload']
  ): void {
    const ctx = this.getContext(sinkId);
    if (!ctx) return;
    const { room, member } = ctx;
    if (!member.isHost) {
      this.sendError(sinkId, 'FORBIDDEN', 'Only the room host can change match settings.');
      return;
    }
    if (room.phase !== 'lobby') {
      this.sendError(sinkId, 'FORBIDDEN', 'Cannot change settings after the match has started.');
      return;
    }

    if (payload.roomName !== undefined) {
      room.name = payload.roomName.trim().slice(0, 32) || room.name;
    }
    if (payload.maxPlayers !== undefined) {
      const clamped = Math.max(room.members.length, Math.min(8, Math.floor(payload.maxPlayers)));
      room.maxPlayers = clamped;
    }
    if (payload.mapId && VALID_MAPS.includes(payload.mapId) && payload.mapId !== room.mapId) {
      room.mapId = payload.mapId;
      const m = getMapById(payload.mapId);
      room.houseRules = {
        ...room.houseRules,
        startingCash: m.defaultStartingCash,
        salary: m.defaultSalary,
        roundLimit: m.defaultRoundLimit,
      };
    }
    if (payload.houseRules) {
      room.houseRules = { ...room.houseRules, ...payload.houseRules };
    }
    if (payload.turnOrder) {
      room.turnOrder = payload.turnOrder;
    }
    if (payload.botSpeed) {
      room.botSpeed = payload.botSpeed;
    }

    this.broadcastRoomState(room);
  }

  private addBot(sinkId: string, difficulty: Difficulty): void {
    const ctx = this.getContext(sinkId);
    if (!ctx) return;
    const { room, member } = ctx;
    if (!member.isHost || room.phase !== 'lobby') {
      this.sendError(sinkId, 'FORBIDDEN', 'Only the host can add AI bots in the lobby.');
      return;
    }
    if (room.members.length >= room.maxPlayers) {
      this.sendError(sinkId, 'ROOM_FULL', `Room is at max capacity (${room.maxPlayers}).`);
      return;
    }

    const usedTokens = new Set(room.members.map((m) => m.token));
    const usedColors = new Set(room.members.map((m) => m.color));
    const usedNames = new Set(room.members.map((m) => m.name.toLowerCase()));

    const token = TOKENS.find((t) => !usedTokens.has(t.id))?.id ?? TOKENS[0].id;
    const color = PLAYER_COLORS.find((c) => !usedColors.has(c.hex))?.hex ?? PLAYER_COLORS[0].hex;
    const baseName = BOT_NAMES.find((n) => !usedNames.has(n.toLowerCase())) ?? `Bot ${room.members.length + 1}`;

    const bot: InternalMember = {
      id: `m_${this.seq++}`,
      slotId: `p${room.nextSlotSeq++}`,
      name: this.deduplicateName(room, baseName),
      kind: 'bot',
      difficulty,
      token,
      color,
      ready: true,
      connected: true,
      isHost: false,
      joinedAt: Date.now(),
      reconnectToken: '',
      sinkId: null,
    };

    room.members.push(bot);
    this.broadcastRoomState(room);
  }

  private removeMember(sinkId: string, targetId: string): void {
    const ctx = this.getContext(sinkId);
    if (!ctx) return;
    const { room, member } = ctx;
    if (!member.isHost || room.phase !== 'lobby') {
      this.sendError(sinkId, 'FORBIDDEN', 'Only the host can remove players in the lobby.');
      return;
    }
    if (targetId === member.id) return;

    const target = room.members.find((m) => m.id === targetId);
    if (!target) return;

    if (target.sinkId) {
      this.sinkToRoom.delete(target.sinkId);
      this.sendToSink(target.sinkId, {
        type: 'KICKED',
        payload: { reason: 'You were removed from the room by the host.' },
      });
    }
    if (target.kind === 'human') {
      metrics.roomExitsTotal.inc({ reason: 'kicked' });
      metrics.sessionDurationSeconds.observe(Math.max(0, (Date.now() - target.joinedAt) / 1000));
    }
    room.members = room.members.filter((m) => m.id !== targetId);
    this.syncMetrics();
    this.broadcastRoomState(room);
  }

  private updateSelf(
    sinkId: string,
    payload: Extract<ClientMessage, { type: 'UPDATE_SELF' }>['payload']
  ): void {
    const ctx = this.getContext(sinkId);
    if (!ctx) return;
    const { room, member } = ctx;
    if (room.phase !== 'lobby') return;

    if (payload.name !== undefined) {
      const cleaned = this.cleanName(payload.name, member.name);
      member.name = this.deduplicateName(room, cleaned, member.id);
    }
    if (payload.token && TOKENS.some((t) => t.id === payload.token)) {
      const taken = room.members.some((m) => m.id !== member.id && m.token === payload.token);
      if (taken) {
        this.sendError(sinkId, 'TOKEN_TAKEN', 'Another player already selected that token.');
        return;
      }
      member.token = payload.token;
    }
    if (payload.color && PLAYER_COLORS.some((c) => c.hex === payload.color)) {
      const taken = room.members.some((m) => m.id !== member.id && m.color === payload.color);
      if (taken) {
        this.sendError(sinkId, 'COLOR_TAKEN', 'Another player already selected that color.');
        return;
      }
      member.color = payload.color;
    }
    if (payload.ready !== undefined && !member.isHost) {
      member.ready = Boolean(payload.ready);
    }

    this.broadcastRoomState(room);
  }

  // ── Match Execution ─────────────────────────────────────────────────────────

  private startGame(sinkId: string): void {
    const ctx = this.getContext(sinkId);
    if (!ctx) return;
    const { room, member } = ctx;
    if (!member.isHost) {
      this.sendError(sinkId, 'FORBIDDEN', 'Only the room host can start the match.');
      return;
    }
    if (room.phase !== 'lobby') return;
    if (room.members.length < 2) {
      this.sendError(sinkId, 'MIN_PLAYERS', 'At least 2 players (or bots) are required to start.');
      return;
    }

    const unreadyGuest = room.members.find((m) => m.kind === 'human' && !m.isHost && !m.ready);
    if (unreadyGuest) {
      this.sendError(sinkId, 'PLAYERS_NOT_READY', `Waiting for ${unreadyGuest.name} to mark Ready.`);
      return;
    }

    room.seed = ((Date.now() ^ (room.seed * 1664525)) >>> 0) || 4242;
    const config = this.buildMatchConfig(room);
    room.gameState = createInitialState(config);
    room.phase = 'playing';
    room.lastAuctionSignature = null;
    room.lastTurnSignature = null;

    this.recordMatchStarted(room);
    this.syncTimersAndBots(room);
    this.broadcastGameState(room, []);
  }

  private playAgain(sinkId: string): void {
    const ctx = this.getContext(sinkId);
    if (!ctx) return;
    const { room, member } = ctx;
    if (!member.isHost) {
      this.sendError(sinkId, 'FORBIDDEN', 'Only the host can start a rematch.');
      return;
    }
    this.clearRoomTimers(room);
    room.seed = ((Date.now() ^ (room.seed * 1664525)) >>> 0) || 4242;
    const config = this.buildMatchConfig(room);
    room.gameState = createInitialState(config);
    room.phase = 'playing';
    room.lastAuctionSignature = null;
    room.lastTurnSignature = null;

    this.recordMatchStarted(room);
    this.syncTimersAndBots(room);
    this.broadcastGameState(room, []);
  }

  private returnToLobby(sinkId: string): void {
    const ctx = this.getContext(sinkId);
    if (!ctx) return;
    const { room, member } = ctx;
    if (!member.isHost) {
      this.sendError(sinkId, 'FORBIDDEN', 'Only the host can return the room to the lobby.');
      return;
    }
    this.clearRoomTimers(room);
    room.phase = 'lobby';
    room.gameState = null;
    room.matchStartedAt = null;
    room.deadlineMs = null;
    room.timerKind = null;
    room.lastAuctionSignature = null;
    room.lastTurnSignature = null;
    for (const m of room.members) {
      if (m.kind === 'human' && !m.isHost) m.ready = false;
    }
    this.syncMetrics();
    this.broadcastRoomState(room);
  }

  private handleGameAction(sinkId: string, action: Action): void {
    const ctx = this.getContext(sinkId);
    if (!ctx) return;
    const { room, member } = ctx;
    if (!room.gameState || room.phase !== 'playing') {
      this.sendError(sinkId, 'NO_ACTIVE_MATCH', 'No active match in progress.');
      return;
    }

    const perm = validateMultiplayerAction(room.gameState, action, member.slotId);
    if (!perm.ok) {
      if (
        action.type === 'PROPOSE_TRADE' ||
        action.type === 'RESPOND_TRADE' ||
        action.type === 'CANCEL_TRADE'
      ) {
        metrics.tradesTotal.inc({ map_id: normalizeMapId(room.mapId), result: 'failed' });
      }
      this.sendError(sinkId, 'ACTION_FORBIDDEN', perm.error ?? 'Action not allowed.');
      return;
    }

    this.applyAndBroadcast(room, action, sinkId);
  }

  private handleLeaveGame(sinkId: string): void {
    const ctx = this.getContext(sinkId);
    if (!ctx) return;
    const { room, member } = ctx;

    // If still in lobby, fall back to standard leaveRoom
    if (!room.gameState || room.phase === 'lobby') {
      this.leaveRoom(sinkId);
      return;
    }

    // Clear disconnect timer & revoke reconnect token so player cannot rejoin forfeited match
    const discTimer = room.disconnectTimers.get(member.id);
    if (discTimer) {
      clearTimeout(discTimer);
      room.disconnectTimers.delete(member.id);
    }
    this.sinkToRoom.delete(sinkId);
    member.sinkId = null;
    member.connected = false;
    member.leftGame = true;
    member.reconnectToken = '';
    if (member.kind === 'human') {
      metrics.roomExitsTotal.inc({ reason: 'forfeit' });
      metrics.sessionDurationSeconds.observe(Math.max(0, (Date.now() - member.joinedAt) / 1000));
    }

    // Apply authoritative LEAVE_GAME state transition (returns assets, cancels trades, checks win, advances turn)
    let events: GameEvent[] = [];
    if (room.phase === 'playing' && room.gameState.turn.phase !== 'GAME_OVER') {
      const result = applyAction(room.gameState, { type: 'LEAVE_GAME', playerId: member.slotId });
      if (!(result.events.length === 1 && result.events[0].type === 'Error')) {
        room.gameState = result.state;
        events = result.events;
        metrics.recordGameEvents(room.mapId, events);
      }
    }

    // Confirm to the leaving client
    this.sendToSink(sinkId, { type: 'LEFT_GAME', payload: { roomCode: room.code } });

    // If the host left, transfer host role to next connected human
    if (member.isHost) {
      member.isHost = false;
      const nextHost = room.members.find((m) => m.kind === 'human' && m.connected && !m.leftGame);
      if (nextHost) {
        nextHost.isHost = true;
      }
    }

    // Clean up room immediately if no connected human players remain
    const anyHumanConnected = room.members.some(
      (m) => m.kind === 'human' && m.connected && !m.leftGame
    );
    if (!anyHumanConnected) {
      this.clearRoomTimers(room);
      this.rooms.delete(room.code);
      this.syncMetrics();
      return;
    }

    if (room.gameState.turn.phase === 'GAME_OVER') {
      if (room.phase === 'playing') {
        this.recordMatchCompleted(room, events);
      }
      room.phase = 'gameover';
      this.clearRoomTimers(room);
      room.deadlineMs = null;
      room.timerKind = null;
    } else {
      // Force fresh turn/auction signature evaluation after player departure
      room.lastTurnSignature = null;
      this.syncTimersAndBots(room);
    }

    this.syncMetrics();
    this.broadcastGameState(room, events);
    this.pushSystemChat(room, `${member.name} left the game.`);
  }

  private applyAndBroadcast(room: InternalRoom, action: Action, sourceSinkId?: string): void {
    if (!room.gameState) return;

    let inputState = room.gameState;
    if (action.type === 'PROPOSE_TRADE') {
      const proposer = getPlayer(inputState, action.offer.from);
      if (proposer?.kind === 'bot') {
        inputState = {
          ...inputState,
          lastBotTradeRound: {
            ...inputState.lastBotTradeRound,
            [proposer.id]: inputState.turn.round,
          },
        };
      }
    }

    const result = applyAction(inputState, action);
    if (result.events.length === 1 && result.events[0].type === 'Error') {
      if (
        action.type === 'PROPOSE_TRADE' ||
        action.type === 'RESPOND_TRADE' ||
        action.type === 'CANCEL_TRADE'
      ) {
        metrics.tradesTotal.inc({ map_id: normalizeMapId(room.mapId), result: 'failed' });
      }
      if (sourceSinkId) {
        this.sendError(sourceSinkId, 'INVALID_ACTION', result.events[0].message);
      }
      return;
    }

    metrics.recordGameEvents(room.mapId, result.events);
    room.gameState = result.state;
    if (result.state.turn.phase === 'GAME_OVER') {
      if (room.phase === 'playing') {
        this.recordMatchCompleted(room, result.events);
      }
      room.phase = 'gameover';
      this.clearRoomTimers(room);
      room.deadlineMs = null;
      room.timerKind = null;
      this.syncMetrics();
    } else {
      this.syncTimersAndBots(room);
    }

    this.broadcastGameState(room, result.events);
  }

  private syncTimersAndBots(room: InternalRoom): void {
    const state = room.gameState;
    if (!state || state.turn.phase === 'GAME_OVER') {
      this.clearRoomTimers(room);
      room.deadlineMs = null;
      room.timerKind = null;
      return;
    }

    // 1. Authoritative Auction Timer
    if (state.turn.phase === 'AUCTION' && state.pending.auction) {
      if (room.turnTimer) {
        clearTimeout(room.turnTimer);
        room.turnTimer = null;
      }
      const auc = state.pending.auction;
      const sig = `${auc.tileIndex}:${auc.highestBid}:${auc.highestBidder ?? 'none'}`;
      if (sig !== room.lastAuctionSignature) {
        room.lastAuctionSignature = sig;
        if (room.auctionTimer) clearTimeout(room.auctionTimer);
        const durationMs = auc.highestBid > 0 ? 5000 : 8000;
        room.deadlineMs = Date.now() + durationMs;
        room.timerKind = 'auction';
        room.auctionTimer = setTimeout(() => {
          room.auctionTimer = null;
          if (room.gameState?.turn.phase === 'AUCTION') {
            this.applyAndBroadcast(room, { type: 'RESOLVE_AUCTION' });
          }
        }, durationMs);
        room.auctionTimer.unref?.();
      }
    } else {
      if (room.auctionTimer) {
        clearTimeout(room.auctionTimer);
        room.auctionTimer = null;
      }
      room.lastAuctionSignature = null;
    }

    // 2. Authoritative Bot Driver
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = null;
    }

    let botActorId: string | null = null;
    const pendingBotTrade = (state.activeTrades ?? []).find((tr) => {
      if (tr.status !== 'pending') return false;
      const recip = getPlayer(state, tr.to);
      return Boolean(recip && !recip.bankrupt && (recip.kind === 'bot' || recip.takenOverByBot));
    });

    if (pendingBotTrade) {
      botActorId = pendingBotTrade.to;
    } else if (state.turn.phase === 'DEBT' && state.pending.debt) {
      botActorId = state.pending.debt.debtor;
    } else if (state.turn.phase === 'TRADE_RESPONSE' && state.pending.trade) {
      botActorId = state.pending.trade.to;
    } else if (state.turn.phase === 'AUCTION' && state.pending.auction) {
      const auc = state.pending.auction;
      const candidate = auc.activeBidders.find((id) => {
        if (auc.passedPlayers.includes(id) || id === auc.highestBidder) return false;
        const p = getPlayer(state, id);
        return Boolean(p && !p.bankrupt && (p.kind === 'bot' || p.takenOverByBot));
      });
      if (candidate) botActorId = candidate;
    } else {
      botActorId = state.turn.player;
    }

    const botActor = botActorId ? getPlayer(state, botActorId) : undefined;
    const isBot = Boolean(botActor && !botActor.bankrupt && (botActor.kind === 'bot' || botActor.takenOverByBot));

    if (isBot && botActor) {
      const diff = botActor.takenOverByBot ? 'medium' : (botActor.difficulty ?? 'medium');
      const decision = decideBotAction(state, botActor.id, diff);
      if (decision) {
        const delayMs =
          state.turn.phase === 'AUCTION'
            ? Math.min(BOT_DELAY_MS[room.botSpeed], 900)
            : BOT_DELAY_MS[room.botSpeed];
        room.botTimer = setTimeout(() => {
          room.botTimer = null;
          if (!room.gameState || room.gameState.turn.phase === 'GAME_OVER') return;
          this.applyAndBroadcast(room, decision.action);
        }, delayMs);
        room.botTimer.unref?.();
      }
    }

    // 3. Authoritative Human Turn Timer
    if (state.turn.phase !== 'AUCTION') {
      const limitSec = state.config.houseRules.turnTimerSeconds;
      const turnActorId =
        state.turn.phase === 'DEBT' && state.pending.debt
          ? state.pending.debt.debtor
          : state.turn.phase === 'TRADE_RESPONSE' && state.pending.trade
            ? state.pending.trade.to
            : state.turn.player;
      const turnActor = getPlayer(state, turnActorId);
      const isHumanWait = Boolean(
        limitSec &&
          turnActor &&
          !turnActor.bankrupt &&
          turnActor.kind === 'human' &&
          !turnActor.takenOverByBot
      );

      if (isHumanWait && limitSec) {
        const turnSig = `${state.turn.turnNumber}:${state.turn.phase}:${turnActorId}`;
        if (turnSig !== room.lastTurnSignature) {
          room.lastTurnSignature = turnSig;
          if (room.turnTimer) clearTimeout(room.turnTimer);
          // Grant extra animation budget after a roll so dice tumble + token walk never eat turn time
          const animBudgetMs = state.turn.rolledThisTurn ? 1800 : 0;
          const totalMs = limitSec * 1000 + animBudgetMs;
          room.deadlineMs = Date.now() + totalMs;
          room.timerKind = 'turn';
          room.turnTimer = setTimeout(() => {
            room.turnTimer = null;
            if (room.gameState && room.gameState.turn.phase !== 'GAME_OVER' && room.gameState.turn.phase !== 'AUCTION') {
              this.applyAndBroadcast(room, { type: 'TIMEOUT' });
            }
          }, totalMs);
          room.turnTimer.unref?.();
        }
      } else {
        if (room.turnTimer) {
          clearTimeout(room.turnTimer);
          room.turnTimer = null;
        }
        room.lastTurnSignature = null;
        room.deadlineMs = null;
        room.timerKind = null;
      }
    }
  }

  private clearRoomTimers(room: InternalRoom): void {
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = null;
    }
    if (room.turnTimer) {
      clearTimeout(room.turnTimer);
      room.turnTimer = null;
    }
    if (room.auctionTimer) {
      clearTimeout(room.auctionTimer);
      room.auctionTimer = null;
    }
    for (const t of room.disconnectTimers.values()) {
      clearTimeout(t);
    }
    room.disconnectTimers.clear();
  }

  private buildMatchConfig(room: InternalRoom): MatchConfig {
    const slots: PlayerSlotConfig[] = room.members.map((m) => ({
      id: m.slotId,
      name: m.name,
      kind: m.kind,
      difficulty: m.difficulty,
      token: m.token,
      color: m.color,
    }));
    return {
      mapId: room.mapId,
      seed: room.seed,
      turnOrder: room.turnOrder,
      houseRules: { ...room.houseRules },
      slots,
    };
  }

  // ── Serialization & Broadcasts ──────────────────────────────────────────────

  private toPublicRoom(room: InternalRoom): PublicRoomState {
    return {
      code: room.code,
      name: room.name,
      maxPlayers: room.maxPlayers,
      mapId: room.mapId,
      turnOrder: room.turnOrder,
      houseRules: room.houseRules,
      botSpeed: room.botSpeed,
      phase: room.phase,
      members: room.members.map(({ reconnectToken: _rt, sinkId: _s, ...pub }) => pub),
      createdAt: room.createdAt,
    };
  }

  private broadcastRoomState(room: InternalRoom): void {
    const msg: ServerMessage = {
      type: 'ROOM_STATE',
      payload: { room: this.toPublicRoom(room) },
    };
    for (const m of room.members) {
      if (m.sinkId) this.sendToSink(m.sinkId, msg);
    }
  }

  private broadcastGameState(room: InternalRoom, events: GameEvent[]): void {
    if (!room.gameState) return;
    const msg: ServerMessage = {
      type: 'GAME_STATE',
      payload: {
        room: this.toPublicRoom(room),
        gameState: room.gameState,
        events,
        deadlineMs: room.deadlineMs,
        timerKind: room.timerKind,
      },
    };
    for (const m of room.members) {
      if (m.sinkId) this.sendToSink(m.sinkId, msg);
    }
    for (const ev of events) {
      if (ev.type === 'PlayerBankrupt') {
        const p = getPlayer(room.gameState, ev.playerId);
        if (p) this.pushSystemChat(room, `${p.name} went bankrupt!`);
      } else if (ev.type === 'TradeCompleted') {
        const pFrom = getPlayer(room.gameState, ev.from);
        const pTo = getPlayer(room.gameState, ev.to);
        if (pFrom && pTo) {
          this.pushSystemChat(room, `${pFrom.name} & ${pTo.name} completed a trade.`);
        }
      }
    }
  }

  // ── Room Chat & Reactions ───────────────────────────────────────────────────

  private isChatRateLimited(room: InternalRoom, memberId: string, now: number): boolean {
    const prev = room.chatTimestamps.get(memberId) ?? [];
    const recent = prev.filter((ts) => now - ts < CHAT_RATE_LIMIT_WINDOW_MS);
    if (recent.length >= CHAT_RATE_LIMIT_COUNT) {
      room.chatTimestamps.set(memberId, recent);
      return true;
    }
    recent.push(now);
    room.chatTimestamps.set(memberId, recent);
    return false;
  }

  private pushSystemChat(room: InternalRoom, text: string): void {
    const msg: ChatMessagePayload = {
      id: `chat_${this.seq++}`,
      playerId: 'SYSTEM',
      name: 'System',
      text: text.slice(0, CHAT_MAX_LEN),
      ts: Date.now(),
      kind: 'system',
    };
    room.chatHistory.push(msg);
    if (room.chatHistory.length > MAX_CHAT_HISTORY) {
      room.chatHistory.splice(0, room.chatHistory.length - MAX_CHAT_HISTORY);
    }
    const out: ServerMessage = { type: 'chat:message', payload: msg };
    for (const m of room.members) {
      if (m.sinkId) this.sendToSink(m.sinkId, out);
    }
  }

  private handleChatSend(sinkId: string, rawText: unknown): void {
    const ctx = this.getContext(sinkId);
    if (!ctx) return;
    const { room, member } = ctx;
    if (member.leftGame) return;

    if (typeof rawText !== 'string') return;
    // Strip ASCII control characters, collapse unsafe chars, trim, cap at 200
    // eslint-disable-next-line no-control-regex
    const cleaned = rawText.replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, CHAT_MAX_LEN);
    if (!cleaned) return;

    const now = Date.now();
    if (this.isChatRateLimited(room, member.id, now)) {
      this.sendToSink(sinkId, {
        type: 'chat:rate_limited',
        payload: { message: 'Slow down! Max 5 messages every 5 seconds.' },
      });
      return;
    }

    const msg: ChatMessagePayload = {
      id: `chat_${this.seq++}`,
      playerId: member.slotId,
      name: member.name,
      color: member.color,
      text: cleaned,
      ts: now,
      kind: 'user',
    };
    room.chatHistory.push(msg);
    if (room.chatHistory.length > MAX_CHAT_HISTORY) {
      room.chatHistory.splice(0, room.chatHistory.length - MAX_CHAT_HISTORY);
    }

    const out: ServerMessage = { type: 'chat:message', payload: msg };
    for (const m of room.members) {
      if (m.sinkId) this.sendToSink(m.sinkId, out);
    }
  }

  private handleChatTyping(sinkId: string, typing: boolean): void {
    const ctx = this.getContext(sinkId);
    if (!ctx) return;
    const { room, member } = ctx;
    if (member.leftGame) return;

    const out: ServerMessage = {
      type: 'chat:typing',
      payload: { playerId: member.slotId, name: member.name, typing },
    };
    for (const m of room.members) {
      if (m.sinkId && m.id !== member.id) {
        this.sendToSink(m.sinkId, out);
      }
    }
  }

  private handleChatReact(sinkId: string, rawEmoji: unknown): void {
    const ctx = this.getContext(sinkId);
    if (!ctx) return;
    const { room, member } = ctx;
    if (member.leftGame || typeof rawEmoji !== 'string') return;
    if (!ALLOWED_REACTION_EMOJIS.has(rawEmoji)) return;

    const now = Date.now();
    if (this.isChatRateLimited(room, member.id, now)) return;

    const out: ServerMessage = {
      type: 'chat:reaction',
      payload: {
        id: `react_${this.seq++}`,
        playerId: member.slotId,
        name: member.name,
        emoji: rawEmoji,
        ts: now,
      },
    };
    for (const m of room.members) {
      if (m.sinkId) this.sendToSink(m.sinkId, out);
    }
  }

  private sendToSink(sinkId: string, msg: ServerMessage): void {
    const sink = this.sinks.get(sinkId);
    if (sink) sink.send(msg);
  }

  private sendError(sinkId: string, code: string, message: string): void {
    this.sendToSink(sinkId, { type: 'ERROR', payload: { code, message } });
  }

  private cleanName(raw: string | undefined, fallback: string): string {
    const trimmed = (raw ?? '').trim().slice(0, 14);
    return trimmed || fallback;
  }

  private deduplicateName(room: InternalRoom, base: string, ignoreMemberId?: string): string {
    const existing = new Set(
      room.members
        .filter((m) => m.id !== ignoreMemberId)
        .map((m) => m.name.toLowerCase())
    );
    if (!existing.has(base.toLowerCase())) return base;
    for (let i = 2; i <= 16; i++) {
      const candidate = `${base.slice(0, 11)} ${i}`;
      if (!existing.has(candidate.toLowerCase())) return candidate;
    }
    return `${base.slice(0, 10)}_${Math.floor(Math.random() * 99)}`;
  }
}
