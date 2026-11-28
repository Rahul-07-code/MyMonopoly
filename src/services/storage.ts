import type { BotSpeed, GameState, MatchConfig } from '../engine/types';

export const SAVE_KEY = 'kmitcoons:save:v1';
export const SETTINGS_KEY = 'kmitcoons:settings:v1';

export const SAVE_SCHEMA_VERSION = 1 as const;
const MAX_PERSISTED_LOG_ENTRIES = 250;

export interface SavedMatchPayload {
  schemaVersion: 1;
  version: 1;
  savedAt: number;
  config: MatchConfig;
  state: GameState;
}

export interface UserSettings {
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  muted: boolean;
  ambientMusic: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  botSpeed: BotSpeed;
  uiScale: number; // 90..125
}

export function getDefaultSettings(): UserSettings {
  let prefersReduced = false;
  try {
    prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  } catch {
    prefersReduced = false;
  }
  return {
    masterVolume: 0.75,
    sfxVolume: 0.85,
    musicVolume: 0.35,
    muted: false,
    ambientMusic: false,
    reducedMotion: prefersReduced,
    highContrast: false,
    botSpeed: 'normal',
    uiScale: 100,
  };
}

export function isStorageAvailable(): boolean {
  try {
    const k = '__kmit_probe__';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

export function saveMatch(config: MatchConfig, state: GameState): boolean {
  try {
    const trimmedState: GameState =
      state.log.length > MAX_PERSISTED_LOG_ENTRIES
        ? { ...state, log: state.log.slice(-MAX_PERSISTED_LOG_ENTRIES) }
        : state;
    const payload: SavedMatchPayload = {
      schemaVersion: SAVE_SCHEMA_VERSION,
      version: 1,
      savedAt: Date.now(),
      config,
      state: trimmedState,
    };
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadMatch(): { payload: SavedMatchPayload | null; discardedReason?: string } {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return { payload: null };
    const parsed = JSON.parse(raw) as Partial<SavedMatchPayload>;
    const validSchema =
      parsed.schemaVersion === SAVE_SCHEMA_VERSION ||
      (parsed.schemaVersion === undefined && parsed.version === 1);
    if (!parsed || !validSchema || !parsed.state || parsed.state.version !== 1 || !parsed.config) {
      window.localStorage.removeItem(SAVE_KEY);
      return { payload: null, discardedReason: 'Incompatible save version was discarded.' };
    }
    return { payload: parsed as SavedMatchPayload };
  } catch {
    return { payload: null };
  }
}

export function clearSavedMatch(): void {
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore storage errors (TC-06)
  }
}

export function saveSettings(settings: UserSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors (TC-06)
  }
}

export function loadSettings(): UserSettings {
  const defaults = getDefaultSettings();
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}
