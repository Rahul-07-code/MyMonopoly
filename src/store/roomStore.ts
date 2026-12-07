import { create } from 'zustand';
import type {
  BotSpeed,
  Difficulty,
  HouseRules,
  MapId,
  TokenId,
  TurnOrderMode,
} from '../engine/types';
import {
  buildInviteUrl,
  clearRoomCodeFromUrl,
  normaliseRoomCode,
  pushRoomCodeToUrl,
} from '../network/roomCode';
import type {
  ChatMessagePayload,
  ChatReactionPayload,
  LocalSession,
  PublicRoomState,
  ServerMessage,
} from '../network/types';
import { fetchServerHealth, wsClient, type WsStatus } from '../network/wsClient';
import { useGameStore } from './gameStore';
import { useUiStore } from './uiStore';

const SESSION_KEY = 'kmitcoons:mp_session:v2';

function saveSession(session: LocalSession): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage restriction
  }
}

export function loadSavedSession(): LocalSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as LocalSession) : null;
  } catch {
    return null;
  }
}

export function clearSavedSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore
  }
}

interface RoomStore {
  connectionStatus: WsStatus;
  room: PublicRoomState | null;
  memberId: string | null;
  slotId: string | null;
  reconnectToken: string | null;
  joining: boolean;
  error: string | null;
  lanIps: string[];
  serverDeadlineMs: number | null;
  serverTimerKind: 'turn' | 'auction' | null;
  copiedCode: boolean;
  copiedLink: boolean;
  initialized: boolean;
  chatMessages: ChatMessagePayload[];
  chatNotice: string | null;
  typingPlayers: Record<string, string>;
  activeReactions: ChatReactionPayload[];

  initSocket: () => void;
  refreshHealth: () => Promise<void>;
  clearError: () => void;
  sendChatMessage: (text: string) => void;
  sendChatTyping: (typing: boolean) => void;
  sendReaction: (emoji: string) => void;

  createRoom: (opts: {
    roomName?: string;
    maxPlayers?: number;
    mapId?: MapId;
    houseRules?: Partial<HouseRules>;
    turnOrder?: TurnOrderMode;
    botSpeed?: BotSpeed;
    playerName: string;
    token?: TokenId;
    color?: string;
  }) => void;

  joinRoom: (opts: {
    roomCode: string;
    playerName: string;
    token?: TokenId;
    color?: string;
    reconnectToken?: string;
  }) => void;

  tryAutoReconnect: () => boolean;
  leaveRoom: () => void;
  leaveActiveGame: () => void;
  updateLobby: (patch: {
    roomName?: string;
    maxPlayers?: number;
    mapId?: MapId;
    houseRules?: Partial<HouseRules>;
    turnOrder?: TurnOrderMode;
    botSpeed?: BotSpeed;
  }) => void;
  addBot: (difficulty: Difficulty) => void;
  removeMember: (memberId: string) => void;
  updateSelf: (patch: { name?: string; token?: TokenId; color?: string; ready?: boolean }) => void;
  startGame: () => void;
  playAgain: () => void;
  returnToRoomLobby: () => void;
  copyRoomCode: () => void;
  copyInviteLink: () => void;
}

let chatNoticeTimer: number | null = null;
const typingTimers = new Map<string, number>();

export const useRoomStore = create<RoomStore>((set, get) => {
  const handleServerMessage = (msg: ServerMessage) => {
    switch (msg.type) {
      case 'ROOM_JOINED': {
        const { room, memberId, slotId, reconnectToken, gameState } = msg.payload;
        const prevRoomCode = get().room?.code;
        saveSession({ roomCode: room.code, memberId, slotId, reconnectToken });
        pushRoomCodeToUrl(room.code);
        set((s) => ({
          room,
          memberId,
          slotId,
          reconnectToken,
          joining: false,
          error: null,
          chatMessages: prevRoomCode && prevRoomCode !== room.code ? [] : s.chatMessages,
          typingPlayers: {},
        }));
        if (gameState) {
          useGameStore.getState().ingestServerState(gameState, []);
        } else {
          useGameStore.getState().returnToLobby();
        }
        return;
      }

      case 'ROOM_STATE': {
        const { room } = msg.payload;
        set({ room, joining: false });
        if (room.phase === 'lobby' && useGameStore.getState().screen === 'playing') {
          useGameStore.getState().returnToLobby();
        }
        return;
      }

      case 'GAME_STATE': {
        const { room, gameState, events, deadlineMs, timerKind } = msg.payload;
        set({
          room,
          serverDeadlineMs: deadlineMs ?? null,
          serverTimerKind: timerKind ?? null,
        });
        useGameStore.getState().ingestServerState(gameState, events);
        return;
      }

      case 'TIMER_SYNC': {
        set({
          serverDeadlineMs: msg.payload.deadlineMs,
          serverTimerKind: msg.payload.kind,
        });
        return;
      }

      case 'ERROR': {
        const { code, message } = msg.payload;
        set({ joining: false, error: message });
        useGameStore.getState().clearPendingRoll();
        if (code === 'ROOM_NOT_FOUND' || code === 'MATCH_STARTED' || code === 'ROOM_FULL') {
          clearSavedSession();
        }
        useUiStore.getState().pushToast('Notice', message, 'danger');
        return;
      }

      case 'LEFT_GAME': {
        wsClient.disconnect();
        return;
      }

      case 'KICKED': {
        clearSavedSession();
        clearRoomCodeFromUrl();
        wsClient.disconnect();
        set({
          room: null,
          memberId: null,
          slotId: null,
          reconnectToken: null,
          joining: false,
          error: msg.payload.reason,
          serverDeadlineMs: null,
          serverTimerKind: null,
          chatMessages: [],
          chatNotice: null,
          typingPlayers: {},
          activeReactions: [],
        });
        useGameStore.getState().returnToLobby();
        useUiStore.getState().pushToast('Removed', msg.payload.reason, 'warning');
        return;
      }

      case 'chat:history': {
        set({
          chatMessages: msg.payload.messages.filter((m) => m.kind === 'user').slice(-100),
        });
        return;
      }

      case 'chat:message': {
        const incoming = msg.payload;
        if (incoming.kind !== 'user') return;
        set((s) => {
          if (s.chatMessages.some((m) => m.id === incoming.id)) return s;
          return { chatMessages: [...s.chatMessages, incoming].slice(-100) };
        });
        return;
      }

      case 'chat:rate_limited': {
        if (chatNoticeTimer !== null) window.clearTimeout(chatNoticeTimer);
        set({ chatNotice: msg.payload.message });
        chatNoticeTimer = window.setTimeout(() => {
          chatNoticeTimer = null;
          set({ chatNotice: null });
        }, 3200);
        return;
      }

      case 'chat:typing': {
        const { playerId, name, typing } = msg.payload;
        const prevTimer = typingTimers.get(playerId);
        if (prevTimer !== undefined) {
          window.clearTimeout(prevTimer);
          typingTimers.delete(playerId);
        }
        if (!typing) {
          set((s) => {
            const next = { ...s.typingPlayers };
            delete next[playerId];
            return { typingPlayers: next };
          });
          return;
        }
        set((s) => ({
          typingPlayers: { ...s.typingPlayers, [playerId]: name },
        }));
        const tid = window.setTimeout(() => {
          typingTimers.delete(playerId);
          set((s) => {
            const next = { ...s.typingPlayers };
            delete next[playerId];
            return { typingPlayers: next };
          });
        }, 3000);
        typingTimers.set(playerId, tid);
        return;
      }

      case 'chat:reaction': {
        const r = msg.payload;
        set((s) => ({
          activeReactions: [...s.activeReactions.slice(-12), r],
        }));
        window.setTimeout(() => {
          set((s) => ({
            activeReactions: s.activeReactions.filter((item) => item.id !== r.id),
          }));
        }, 2000);
        return;
      }

      case 'PONG':
        return;
    }
  };

  return {
    connectionStatus: wsClient.getStatus(),
    room: null,
    memberId: null,
    slotId: null,
    reconnectToken: null,
    joining: false,
    error: null,
    lanIps: [],
    serverDeadlineMs: null,
    serverTimerKind: null,
    copiedCode: false,
    copiedLink: false,
    initialized: false,
    chatMessages: [],
    chatNotice: null,
    typingPlayers: {},
    activeReactions: [],

    initSocket: () => {
      if (get().initialized) return;
      set({ initialized: true });

      wsClient.onStatus((status) => {
        set({ connectionStatus: status });
        if (status === 'connected') {
          const st = get();
          if (st.room && st.reconnectToken) {
            const me = st.room.members.find((m) => m.id === st.memberId);
            wsClient.send({
              type: 'JOIN_ROOM',
              payload: {
                roomCode: st.room.code,
                playerName: me?.name ?? 'Player',
                reconnectToken: st.reconnectToken,
              },
            });
          }
        }
      });

      wsClient.onMessage(handleServerMessage);
      void get().refreshHealth();
    },

    refreshHealth: async () => {
      const info = await fetchServerHealth();
      if (info?.lanIps) {
        set({ lanIps: info.lanIps });
      }
    },

    clearError: () => set({ error: null }),

    sendChatMessage: (text: string) => {
      wsClient.send({ type: 'chat:send', payload: { text } });
    },

    sendChatTyping: (typing: boolean) => {
      if (!get().room) return;
      wsClient.send({ type: 'chat:typing', payload: { typing } });
    },

    sendReaction: (emoji: string) => {
      if (!get().room) return;
      wsClient.send({ type: 'chat:react', payload: { emoji } });
    },

    createRoom: (opts) => {
      get().initSocket();
      set({ joining: true, error: null });
      wsClient.connect();
      wsClient.send({ type: 'CREATE_ROOM', payload: opts });
    },

    joinRoom: (opts) => {
      get().initSocket();
      const norm = normaliseRoomCode(opts.roomCode);
      set({ joining: true, error: null });
      wsClient.connect();
      wsClient.send({
        type: 'JOIN_ROOM',
        payload: { ...opts, roomCode: norm },
      });
    },

    tryAutoReconnect: () => {
      const saved = loadSavedSession();
      if (!saved) return false;
      get().initSocket();
      set({ joining: true, error: null });
      wsClient.connect();
      wsClient.send({
        type: 'JOIN_ROOM',
        payload: {
          roomCode: saved.roomCode,
          playerName: 'Player',
          reconnectToken: saved.reconnectToken,
        },
      });
      return true;
    },

    leaveRoom: () => {
      if (get().room) {
        wsClient.send({ type: 'LEAVE_ROOM', payload: {} });
      }
      clearSavedSession();
      clearRoomCodeFromUrl();
      window.setTimeout(() => wsClient.disconnect(), 120);
      set({
        room: null,
        memberId: null,
        slotId: null,
        reconnectToken: null,
        joining: false,
        error: null,
        serverDeadlineMs: null,
        serverTimerKind: null,
        chatMessages: [],
        chatNotice: null,
        typingPlayers: {},
        activeReactions: [],
      });
      useGameStore.getState().returnToLobby();
    },

    leaveActiveGame: () => {
      if (get().room) {
        wsClient.send({ type: 'LEAVE_GAME', payload: {} });
      }
      clearSavedSession();
      clearRoomCodeFromUrl();
      // Disconnect cleanly once server acknowledges LEFT_GAME (with 450ms fallback)
      window.setTimeout(() => {
        if (!get().room) wsClient.disconnect();
      }, 450);
      set({
        room: null,
        memberId: null,
        slotId: null,
        reconnectToken: null,
        joining: false,
        error: null,
        serverDeadlineMs: null,
        serverTimerKind: null,
        chatMessages: [],
        chatNotice: null,
        typingPlayers: {},
        activeReactions: [],
      });
      useGameStore.getState().returnToLobby();
    },

    updateLobby: (patch) => {
      wsClient.send({ type: 'UPDATE_LOBBY', payload: patch });
    },

    addBot: (difficulty) => {
      wsClient.send({ type: 'ADD_BOT', payload: { difficulty } });
    },

    removeMember: (memberId) => {
      wsClient.send({ type: 'REMOVE_MEMBER', payload: { memberId } });
    },

    updateSelf: (patch) => {
      wsClient.send({ type: 'UPDATE_SELF', payload: patch });
    },

    startGame: () => {
      wsClient.send({ type: 'START_GAME', payload: {} });
    },

    playAgain: () => {
      wsClient.send({ type: 'PLAY_AGAIN', payload: {} });
    },

    returnToRoomLobby: () => {
      wsClient.send({ type: 'RETURN_TO_LOBBY', payload: {} });
    },

    copyRoomCode: () => {
      const code = get().room?.code;
      if (!code) return;
      navigator.clipboard?.writeText(code).catch(() => {});
      set({ copiedCode: true });
      window.setTimeout(() => set({ copiedCode: false }), 2000);
    },

    copyInviteLink: () => {
      const code = get().room?.code;
      if (!code) return;
      const ips = get().lanIps;
      let invite = buildInviteUrl(code);
      if (
        typeof window !== 'undefined' &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
        ips.length > 0
      ) {
        const u = new URL(invite);
        u.hostname = ips[0];
        invite = u.toString();
      }
      navigator.clipboard?.writeText(invite).catch(() => {});
      set({ copiedLink: true });
      window.setTimeout(() => set({ copiedLink: false }), 2000);
    },
  };
});
