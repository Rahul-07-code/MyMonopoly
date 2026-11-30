import type {
  Action,
  BotSpeed,
  Difficulty,
  GameEvent,
  GameState,
  HouseRules,
  MapId,
  TokenId,
  TurnOrderMode,
} from '../engine/types';

export interface RoomMember {
  id: string;
  slotId: string;
  name: string;
  kind: 'human' | 'bot';
  difficulty: Difficulty;
  token: TokenId;
  color: string;
  ready: boolean;
  connected: boolean;
  isHost: boolean;
  leftGame?: boolean;
  joinedAt: number;
}

export interface PublicRoomState {
  code: string;
  name: string;
  maxPlayers: number;
  mapId: MapId;
  turnOrder: TurnOrderMode;
  houseRules: HouseRules;
  botSpeed: BotSpeed;
  phase: 'lobby' | 'playing' | 'gameover';
  members: RoomMember[];
  createdAt: number;
}

export interface LocalSession {
  roomCode: string;
  memberId: string;
  slotId: string;
  reconnectToken: string;
}

export interface ChatMessagePayload {
  id: string;
  playerId: string;
  name: string;
  color?: string;
  text: string;
  ts: number;
  kind?: 'user' | 'system';
}

export interface ChatReactionPayload {
  id: string;
  playerId: string;
  name: string;
  emoji: string;
  ts: number;
}

export type ClientMessage =
  | {
      type: 'CREATE_ROOM';
      payload: {
        roomName?: string;
        maxPlayers?: number;
        mapId?: MapId;
        houseRules?: Partial<HouseRules>;
        turnOrder?: TurnOrderMode;
        botSpeed?: BotSpeed;
        playerName: string;
        token?: TokenId;
        color?: string;
      };
    }
  | {
      type: 'JOIN_ROOM';
      payload: {
        roomCode: string;
        playerName: string;
        token?: TokenId;
        color?: string;
        reconnectToken?: string;
      };
    }
  | { type: 'LEAVE_ROOM'; payload: Record<string, never> }
  | {
      type: 'UPDATE_LOBBY';
      payload: {
        roomName?: string;
        maxPlayers?: number;
        mapId?: MapId;
        houseRules?: Partial<HouseRules>;
        turnOrder?: TurnOrderMode;
        botSpeed?: BotSpeed;
      };
    }
  | { type: 'ADD_BOT'; payload: { difficulty?: Difficulty } }
  | { type: 'REMOVE_MEMBER'; payload: { memberId: string } }
  | {
      type: 'UPDATE_SELF';
      payload: {
        name?: string;
        token?: TokenId;
        color?: string;
        ready?: boolean;
      };
    }
  | { type: 'START_GAME'; payload: Record<string, never> }
  | { type: 'GAME_ACTION'; payload: { action: Action } }
  | { type: 'LEAVE_GAME'; payload: Record<string, never> }
  | { type: 'player:leave_game'; payload: Record<string, never> }
  | { type: 'PLAY_AGAIN'; payload: Record<string, never> }
  | { type: 'RETURN_TO_LOBBY'; payload: Record<string, never> }
  | { type: 'chat:send'; payload: { text: string } }
  | { type: 'chat:typing'; payload: { typing: boolean } }
  | { type: 'chat:react'; payload: { emoji: string } }
  | { type: 'PING'; payload: { ts: number } };

export type ServerMessage =
  | {
      type: 'ROOM_JOINED';
      payload: {
        room: PublicRoomState;
        memberId: string;
        slotId: string;
        reconnectToken: string;
        gameState: GameState | null;
      };
    }
  | { type: 'ROOM_STATE'; payload: { room: PublicRoomState } }
  | {
      type: 'GAME_STATE';
      payload: {
        room: PublicRoomState;
        gameState: GameState;
        events: GameEvent[];
        deadlineMs?: number | null;
        timerKind?: 'turn' | 'auction' | null;
      };
    }
  | {
      type: 'TIMER_SYNC';
      payload: {
        deadlineMs: number | null;
        kind: 'turn' | 'auction' | null;
      };
    }
  | { type: 'chat:message'; payload: ChatMessagePayload }
  | { type: 'chat:history'; payload: { messages: ChatMessagePayload[] } }
  | { type: 'chat:typing'; payload: { playerId: string; name: string; typing: boolean } }
  | { type: 'chat:reaction'; payload: ChatReactionPayload }
  | { type: 'chat:rate_limited'; payload: { message: string } }
  | { type: 'ERROR'; payload: { code: string; message: string } }
  | { type: 'LEFT_GAME'; payload: { roomCode: string } }
  | { type: 'KICKED'; payload: { reason: string } }
  | { type: 'PONG'; payload: { ts: number } };

export interface ServerHealthInfo {
  ok: boolean;
  port: number;
  lanIps: string[];
  roomsCount: number;
}
