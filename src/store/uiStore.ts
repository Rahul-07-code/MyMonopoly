import { create } from 'zustand';
import { loadSettings, saveSettings, type UserSettings } from '../services/storage';

export type ActiveModal =
  | null
  | 'manage'
  | 'trade'
  | 'settings'
  | 'howToPlay'
  | 'confirmLeave'
  | 'property'
  | 'portfolio'
  | 'fastTravel';

export interface ToastItem {
  id: number;
  title: string;
  body?: string;
  tone: 'info' | 'success' | 'warning' | 'danger';
}

export interface FloatingDelta {
  id: number;
  playerId: string;
  amount: number;
  label: string;
  createdAt: number;
}

interface UiStore {
  settings: UserSettings;
  activeModal: ActiveModal;
  selectedTileIndex: number | null;
  hoveredTileIndex: number | null;
  portfolioPlayerId: string | null;
  rightTab: 'overview' | 'properties' | 'log';
  botThinkingText: string | null;
  ariaAnnouncement: string;
  toasts: ToastItem[];
  floatingDeltas: FloatingDelta[];

  updateSettings: (patch: Partial<UserSettings>) => void;
  openModal: (modal: ActiveModal) => void;
  closeModal: () => void;
  setSelectedTile: (idx: number | null) => void;
  setHoveredTile: (idx: number | null) => void;
  openPortfolio: (playerId: string) => void;
  setRightTab: (tab: 'overview' | 'properties' | 'log') => void;
  setBotThinking: (text: string | null) => void;
  announce: (text: string) => void;
  pushToast: (title: string, body?: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: number) => void;
  pushFloatingDelta: (playerId: string, amount: number, label: string) => void;
}

let nextToastId = 1;
let nextDeltaId = 1;

export const useUiStore = create<UiStore>((set) => ({
  settings: loadSettings(),
  activeModal: null,
  selectedTileIndex: null,
  hoveredTileIndex: null,
  portfolioPlayerId: null,
  rightTab: 'log',
  botThinkingText: null,
  ariaAnnouncement: '',
  toasts: [],
  floatingDeltas: [],

  updateSettings: (patch) =>
    set((s) => {
      const next = { ...s.settings, ...patch };
      saveSettings(next);
      return { settings: next };
    }),

  openModal: (activeModal) => set({ activeModal }),

  closeModal: () => set({ activeModal: null, selectedTileIndex: null, portfolioPlayerId: null }),

  setSelectedTile: (idx) =>
    set({
      selectedTileIndex: idx,
      activeModal: idx !== null ? 'property' : null,
    }),

  setHoveredTile: (hoveredTileIndex) => set({ hoveredTileIndex }),

  openPortfolio: (playerId) =>
    set({
      portfolioPlayerId: playerId,
      activeModal: 'portfolio',
    }),

  setRightTab: (rightTab) => set({ rightTab }),

  setBotThinking: (botThinkingText) => set({ botThinkingText }),

  announce: (ariaAnnouncement) => set({ ariaAnnouncement }),

  pushToast: (title, body, tone = 'info') => {
    const id = nextToastId++;
    set((s) => ({
      toasts: [...s.toasts.slice(-3), { id, title, body, tone }],
    }));
    window.setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3600);
  },

  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  pushFloatingDelta: (playerId, amount, label) => {
    const id = nextDeltaId++;
    set((s) => ({
      floatingDeltas: [
        ...s.floatingDeltas.slice(-6),
        { id, playerId, amount, label, createdAt: Date.now() },
      ],
    }));
    window.setTimeout(() => {
      set((s) => ({ floatingDeltas: s.floatingDeltas.filter((d) => d.id !== id) }));
    }, 1800);
  },
}));
