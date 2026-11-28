import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  Copy,
  HelpCircle,
  Link,
  LogIn,
  MapPin,
  Play,
  Plus,
  RotateCcw,
  Settings,
  Trash2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { TokenIcon } from '../board/TokenIcon';
import {
  BOT_NAMES,
  createDefaultSlots,
  DEFAULT_HOUSE_RULES,
  PLAYER_COLORS,
  TOKENS,
} from '../data/constants';
import { getMapById, MAP_LIST } from '../data/maps';
import type {
  BotSpeed,
  Difficulty,
  HouseRules,
  MapId,
  MatchConfig,
  PlayerSlotConfig,
  SlotKind,
  TokenId,
  TurnOrderMode,
} from '../engine/types';
import {
  FALLBACK_IMAGE_PATH,
  getFeaturedLandmarksForMap,
  getMapTheme,
  preloadMapThemeAssets,
} from '../mapThemes';
import { getRoomCodeFromUrl, isValidRoomCode, normaliseRoomCode } from '../network/roomCode';
import { getTokenLabelForMap, KMIT_MAP_ID, KMIT_THEME_META } from '../kmit/kmitTheme';
import { isStorageAvailable } from '../services/storage';
import { t } from '../services/strings';
import { useGameStore } from '../store/gameStore';
import { clearSavedSession, loadSavedSession, useRoomStore } from '../store/roomStore';
import { useUiStore } from '../store/uiStore';
import { MapPreviewCanvas } from './MapPreviewCanvas';

type LobbyView = 'home' | 'create' | 'join' | 'solo';

export function Lobby() {
  const startMatch = useGameStore((s) => s.startMatch);
  const resumeMatch = useGameStore((s) => s.resumeMatch);
  const hasSavedMatch = useGameStore((s) => s.hasSavedMatch);
  const checkSavedMatch = useGameStore((s) => s.checkSavedMatch);

  const openModal = useUiStore((s) => s.openModal);
  const botSpeed = useUiStore((s) => s.settings.botSpeed);
  const updateSettings = useUiStore((s) => s.updateSettings);

  const {
    room,
    memberId,
    joining,
    error: roomError,
    lanIps,
    connectionStatus,
    copiedCode,
    copiedLink,
    createRoom,
    joinRoom,
    leaveRoom,
    updateLobby,
    addBot,
    removeMember,
    updateSelf,
    startGame,
    copyRoomCode,
    copyInviteLink,
    tryAutoReconnect,
    clearError,
  } = useRoomStore();

  const [recoverableRoom, setRecoverableRoom] = useState<{ code: string; name?: string } | null>(null);

  useEffect(() => {
    if (room) {
      setRecoverableRoom(null);
      return;
    }
    const saved = loadSavedSession();
    if (!saved || !saved.roomCode || !saved.reconnectToken) {
      setRecoverableRoom(null);
      return;
    }
    let cancelled = false;
    fetch(`/api/rooms/${encodeURIComponent(saved.roomCode)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.exists && data.phase !== 'gameover') {
          setRecoverableRoom({ code: data.code ?? saved.roomCode, name: data.name });
        } else {
          clearSavedSession();
          setRecoverableRoom(null);
        }
      })
      .catch(() => {
        if (!cancelled) setRecoverableRoom({ code: saved.roomCode });
      });
    return () => {
      cancelled = true;
    };
  }, [room]);

  const [view, setView] = useState<LobbyView>(() => (getRoomCodeFromUrl() ? 'join' : 'home'));

  // Shared player profile for Create / Join
  const [playerName, setPlayerName] = useState('Player 1');
  const [playerToken, setPlayerToken] = useState<TokenId>(TOKENS[0].id);
  const [playerColor, setPlayerColor] = useState<string>(PLAYER_COLORS[0].hex);

  // Create Room fields
  const [roomName, setRoomName] = useState('Game Night');
  const [maxPlayers, setMaxPlayers] = useState<number>(4);

  // Join Room fields
  const [joinCode, setJoinCode] = useState<string>(() => getRoomCodeFromUrl() ?? '');
  const [joinBotDiff, setJoinBotDiff] = useState<Difficulty>('medium');

  // Solo / Map / House Rules config
  const [mapId, setMapId] = useState<MapId>('metros');
  const [slots, setSlots] = useState<PlayerSlotConfig[]>(() => createDefaultSlots());
  const [houseRules, setHouseRules] = useState<HouseRules>(() => ({ ...DEFAULT_HOUSE_RULES }));
  const [turnOrder, setTurnOrder] = useState<TurnOrderMode>('random');
  const [fillTarget, setFillTarget] = useState<number>(4);
  const [fillDiff, setFillDiff] = useState<Difficulty>('medium');
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);

  const storageOk = useMemo(() => isStorageAvailable(), []);
  const selectedMap = getMapById(mapId);

  useEffect(() => {
    document.body.dataset.state = 'title';
    checkSavedMatch();
  }, [checkSavedMatch]);

  useEffect(() => {
    preloadMapThemeAssets(mapId);
  }, [mapId]);

  useEffect(() => {
    if (room?.mapId) preloadMapThemeAssets(room.mapId);
  }, [room?.mapId]);

  const applySelectedMap = (nextId: MapId) => {
    setMapId(nextId);
    const m = getMapById(nextId);
    setHouseRules((prev) => ({
      ...prev,
      startingCash: m.defaultStartingCash,
      salary: m.defaultSalary,
      roundLimit: m.defaultRoundLimit,
    }));
  };

  const handleSelectMap = (nextId: MapId) => {
    applySelectedMap(nextId);
  };

  const resetHouseRules = () => {
    setHouseRules({
      ...DEFAULT_HOUSE_RULES,
      startingCash: selectedMap.defaultStartingCash,
      salary: selectedMap.defaultSalary,
      roundLimit: selectedMap.defaultRoundLimit,
    });
  };

  // Solo validation
  const filledSlots = slots.filter((s) => s.kind !== 'empty');
  const soloValidationError = useMemo(() => {
    if (filledSlots.length < 2) return t('lobby.needTwoPlayers');
    const tokens = new Set<TokenId>();
    const colors = new Set<string>();
    for (const s of filledSlots) {
      if (tokens.has(s.token)) return t('lobby.dupToken');
      tokens.add(s.token);
      if (colors.has(s.color)) return t('lobby.dupColor');
      colors.add(s.color);
    }
    return null;
  }, [filledSlots]);

  const updateSlot = (idx: number, patch: Partial<PlayerSlotConfig>) => {
    setSlots((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const handleFillWithBots = () => {
    setSlots((prev) => {
      const next = [...prev];
      let filled = next.filter((s) => s.kind !== 'empty').length;
      for (let i = 0; i < next.length && filled < fillTarget; i++) {
        if (next[i].kind === 'empty') {
          next[i] = {
            ...next[i],
            kind: 'bot',
            difficulty: fillDiff,
            name: BOT_NAMES[i] ?? `Bot ${i + 1}`,
          };
          filled++;
        }
      }
      return next;
    });
  };

  const launchSoloGame = (bypassConfirm = false) => {
    if (soloValidationError) return;
    if (hasSavedMatch && storageOk && !bypassConfirm) {
      setConfirmOverwrite(true);
      return;
    }
    const config: MatchConfig = {
      mapId,
      seed: Math.floor(Date.now() % 1000000) || 4242,
      turnOrder,
      houseRules,
      slots,
    };
    setConfirmOverwrite(false);
    startMatch(config);
  };

  const handleCreateRoom = () => {
    clearError();
    createRoom({
      roomName,
      maxPlayers,
      mapId,
      houseRules,
      turnOrder,
      botSpeed,
      playerName: playerName.trim() || 'Host',
      token: playerToken,
      color: playerColor,
    });
  };

  const handleJoinRoom = () => {
    clearError();
    const norm = normaliseRoomCode(joinCode);
    if (!isValidRoomCode(norm)) return;
    joinRoom({
      roomCode: norm,
      playerName: playerName.trim() || 'Player',
      token: playerToken,
      color: playerColor,
    });
  };

  // ── Shared Top Navigation Header ──────────────────────────────────────────
  const renderHeader = (subtitle: string, backAction?: () => void) => (
    <header className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-stone-200/80">
      <div className="flex items-center gap-3.5">
        {backAction && (
          <button
            type="button"
            onClick={backAction}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
            aria-label="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
        )}
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-stone-900 text-white shadow-sm">
          <span className="text-lg font-black tracking-tighter">K</span>
        </div>
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-stone-900 leading-tight">
            {t('app.title')}
          </h1>
          <p className="text-xs text-stone-500">{subtitle}</p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => openModal('howToPlay')}
          className="flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
        >
          <HelpCircle className="h-3.5 w-3.5" />
          <span>How to Play</span>
        </button>
        <button
          type="button"
          onClick={() => openModal('settings')}
          className="flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
        >
          <Settings className="h-3.5 w-3.5" />
          <span>Settings</span>
        </button>
      </div>
    </header>
  );

  // ── View: Live Multiplayer Room Lobby ─────────────────────────────────────
  if (room) {
    const me = room.members.find((m) => m.id === memberId);
    const isHost = Boolean(me?.isHost);
    const roomMap = getMapById(room.mapId);
    const allHumansReady = room.members
      .filter((m) => m.kind === 'human' && !m.isHost)
      .every((m) => m.ready);
    const canStart = isHost && room.members.length >= 2 && allHumansReady;

    const shareHost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
      lanIps.length > 0
        ? `${window.location.protocol}//${lanIps[0]}:${window.location.port || '3000'}/?room=${room.code}`
        : typeof window !== 'undefined'
          ? `${window.location.origin}/?room=${room.code}`
          : '';

    return (
      <div className="h-full w-full overflow-y-auto bg-[#F6F5F1] text-stone-900 kmit-scroll">
        <div className="mx-auto max-w-6xl px-5 py-6 space-y-6">
          {renderHeader(`${room.name} · Multiplayer Room`, leaveRoom)}

          {/* Prominent Room Code Banner */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-stone-400">
                <span>Room Code</span>
                {connectionStatus === 'connected' ? (
                  <span className="inline-flex items-center gap-1 text-emerald-600">
                    <Wifi className="h-3 w-3" /> Connected
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-600">
                    <WifiOff className="h-3 w-3" /> {connectionStatus}
                  </span>
                )}
              </div>
              <div className="text-3xl font-black tracking-[0.22em] text-stone-900" data-testid="room-code-display">
                {room.code}
              </div>
              {shareHost && (
                <p className="text-xs text-stone-500">
                  Wi-Fi / LAN URL: <code className="rounded bg-stone-100 px-1.5 py-0.5 text-stone-800">{shareHost}</code>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={copyRoomCode}
                className="flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-4 py-2.5 text-xs font-bold text-stone-800 hover:bg-stone-100"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedCode ? 'Copied Code!' : 'Copy Code'}</span>
              </button>
              <button
                type="button"
                onClick={copyInviteLink}
                className="flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-4 py-2.5 text-xs font-bold text-stone-800 hover:bg-stone-100"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Link className="h-3.5 w-3.5" />}
                <span>{copiedLink ? 'Copied Link!' : 'Copy Invite Link'}</span>
              </button>
              {isHost ? (
                <button
                  type="button"
                  disabled={!canStart}
                  onClick={startGame}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-400"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>
                    {room.members.length < 2
                      ? 'Need 2+ Players'
                      : !allHumansReady
                        ? 'Waiting for Ready…'
                        : 'Start Game'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => updateSelf({ ready: !me?.ready })}
                  className={`flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold transition-colors ${
                    me?.ready
                      ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                      : 'bg-stone-900 text-white hover:bg-stone-800'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>{me?.ready ? 'Ready!' : 'Mark Ready'}</span>
                </button>
              )}
            </div>
          </div>

          {roomError && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
              {roomError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            {/* Left: Player Roster & Self Setup */}
            <section className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-stone-900">
                  Players ({room.members.length}/{room.maxPlayers})
                </h2>

                {isHost && room.members.length < room.maxPlayers && (
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Bot difficulty"
                      value={joinBotDiff}
                      onChange={(e) => setJoinBotDiff(e.target.value as Difficulty)}
                      className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700"
                    >
                      <option value="easy">Easy Bot</option>
                      <option value="medium">Medium Bot</option>
                      <option value="hard">Hard Bot</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => addBot(joinBotDiff)}
                      className="flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                    >
                      <Bot className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Add Bot</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="divide-y divide-stone-100 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
                {room.members.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white shadow-2xs"
                        style={{ backgroundColor: m.color }}
                      >
                        <TokenIcon token={m.token} className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-stone-900">{m.name}</span>
                          {m.isHost && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              HOST
                            </span>
                          )}
                          {m.id === memberId && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              YOU
                            </span>
                          )}
                          {m.kind === 'bot' && (
                            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-bold uppercase text-stone-600">
                              {m.difficulty} AI
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-stone-400">
                          {m.kind === 'bot'
                            ? 'Automated player'
                            : m.connected
                              ? 'Online'
                              : 'Disconnected (waiting to reconnect)'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          m.ready
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-stone-100 text-stone-500'
                        }`}
                      >
                        {m.ready ? 'Ready' : 'Not Ready'}
                      </span>
                      {isHost && m.id !== memberId && (
                        <button
                          type="button"
                          onClick={() => removeMember(m.id)}
                          className="rounded-lg p-1.5 text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                          title={`Remove ${m.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Customize Your Seat */}
              {me && (
                <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3 shadow-xs">
                  <div className="text-xs font-bold uppercase tracking-wider text-stone-500">
                    Your Player Profile
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <label className="flex flex-col gap-1">
                      <span className="text-stone-500">Display Name</span>
                      <input
                        type="text"
                        maxLength={14}
                        defaultValue={me.name}
                        onBlur={(e) => {
                          const v = e.target.value.trim();
                          if (v && v !== me.name) updateSelf({ name: v });
                        }}
                        className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-stone-900 font-semibold"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-stone-500">Board Token</span>
                      <select
                        value={me.token}
                        onChange={(e) => updateSelf({ token: e.target.value as TokenId })}
                        className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-2 text-stone-900 font-semibold"
                      >
                        {TOKENS.map((tk) => (
                          <option key={tk.id} value={tk.id}>
                            {getTokenLabelForMap(tk.id, room.mapId, tk.label)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-stone-500">Color</span>
                      <select
                        value={me.color}
                        onChange={(e) => updateSelf({ color: e.target.value })}
                        className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-2 text-stone-900 font-semibold"
                      >
                        {PLAYER_COLORS.map((c) => (
                          <option key={c.id} value={c.hex}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              )}
            </section>

            {/* Right: Board & Rules Settings */}
            <section className="lg:col-span-5 space-y-4">
              <h2 className="text-sm font-bold text-stone-900">Match Configuration</h2>
              <div className="rounded-2xl border border-stone-200 bg-white overflow-hidden shadow-xs text-xs">
                {(() => {
                  const roomTheme = getMapTheme(roomMap.id);
                  const roomLandmarks = getFeaturedLandmarksForMap(roomMap.id).slice(0, 3);
                  return (
                    <div className="relative h-32 w-full overflow-hidden bg-stone-900">
                      <img
                        src={roomTheme.backgroundPath}
                        alt={roomMap.name}
                        onError={(e) => {
                          if (e.currentTarget.src !== FALLBACK_IMAGE_PATH) {
                            e.currentTarget.src = FALLBACK_IMAGE_PATH;
                          }
                        }}
                        className="h-full w-full object-cover opacity-80"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-stone-950/90 via-stone-950/35 to-transparent" />
                      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3.5 text-white">
                        <div className="min-w-0">
                          <div className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span>{roomTheme.geoRegion}</span>
                          </div>
                          <div className="font-extrabold text-sm leading-tight truncate">{roomMap.name}</div>
                        </div>
                        <div className="hidden sm:flex shrink-0 -space-x-2">
                          {roomLandmarks.map((lm) => (
                            <img
                              key={lm.tileIndex}
                              src={lm.imagePath}
                              alt={lm.title}
                              title={`${lm.title} (${lm.locationLabel})`}
                              className="h-8 w-8 rounded-full border-2 border-white object-cover shadow-xs"
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })()}
                <div className="p-4 space-y-4">
                  <div className="flex items-center gap-3.5">
                    <MapPreviewCanvas map={roomMap} size={72} />
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-stone-900">{getMapTheme(roomMap.id).tagline}</div>
                      <p className="mt-0.5 text-stone-500 leading-snug">{roomMap.mechanicSummary}</p>
                    </div>
                  </div>

                {isHost ? (
                  <>
                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-stone-100">
                      <label className="flex flex-col gap-1">
                        <span className="text-stone-500">Board Map</span>
                        <select
                          value={room.mapId}
                          onChange={(e) => {
                            const nextId = e.target.value as MapId;
                            updateLobby({ mapId: nextId });
                          }}
                          className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 font-semibold text-stone-900"
                        >
                          {MAP_LIST.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-stone-500">Max Players</span>
                        <select
                          value={room.maxPlayers}
                          onChange={(e) => updateLobby({ maxPlayers: Number(e.target.value) })}
                          className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 font-semibold text-stone-900"
                        >
                          {[2, 3, 4, 5, 6, 7, 8]
                            .filter((n) => n >= room.members.length)
                            .map((n) => (
                              <option key={n} value={n}>
                                {n} Players
                              </option>
                            ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-stone-500">Starting Cash</span>
                        <select
                          value={room.houseRules.startingCash}
                          onChange={(e) =>
                            updateLobby({ houseRules: { startingCash: Number(e.target.value) } })
                          }
                          className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 font-semibold text-stone-900 tabular-nums"
                        >
                          {[500, 1000, 1500, 2000, 2500].map((v) => (
                            <option key={v} value={v}>
                              {roomMap.currency}
                              {v}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-stone-500">Turn Timer</span>
                        <select
                          value={room.houseRules.turnTimerSeconds ?? 'off'}
                          onChange={(e) =>
                            updateLobby({
                              houseRules: {
                                turnTimerSeconds:
                                  e.target.value === 'off' ? null : Number(e.target.value),
                              },
                            })
                          }
                          className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 font-semibold text-stone-900"
                        >
                          <option value="off">Off</option>
                          <option value="30">30s</option>
                          <option value="60">60s</option>
                          <option value="90">90s</option>
                        </select>
                      </label>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-stone-100">
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="text-stone-700">Free Parking Jackpot</span>
                        <input
                          type="checkbox"
                          checked={room.houseRules.freeParkingJackpot}
                          onChange={(e) =>
                            updateLobby({ houseRules: { freeParkingJackpot: e.target.checked } })
                          }
                          className="h-4 w-4 accent-emerald-600"
                        />
                      </label>
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="text-stone-700">Live Auctions on Decline</span>
                        <input
                          type="checkbox"
                          checked={room.houseRules.auctions}
                          onChange={(e) =>
                            updateLobby({ houseRules: { auctions: e.target.checked } })
                          }
                          className="h-4 w-4 accent-emerald-600"
                        />
                      </label>
                    </div>
                  </>
                ) : (
                  <div className="grid grid-cols-2 gap-2 border-t border-stone-100 pt-3 text-stone-600 tabular-nums">
                    <div>Starting Cash: <strong>{roomMap.currency}{room.houseRules.startingCash}</strong></div>
                    <div>Salary: <strong>{roomMap.currency}{room.houseRules.salary}</strong></div>
                    <div>Timer: <strong>{room.houseRules.turnTimerSeconds ? `${room.houseRules.turnTimerSeconds}s` : 'Off'}</strong></div>
                    <div>Auctions: <strong>{room.houseRules.auctions ? 'On' : 'Off'}</strong></div>
                  </div>
                )}
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    );
  }

  // ── View: Home / Main Menu ────────────────────────────────────────────────
  if (view === 'home') {
    return (
      <div className="h-full w-full overflow-y-auto bg-[#F6F5F1] text-stone-900 kmit-scroll">
        <div className="mx-auto flex min-h-full max-w-5xl flex-col justify-between px-6 py-8">
          {renderHeader('2D Property-Trading Board Game · Online LAN & Solo')}

          <div className="my-10 space-y-8">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-stone-900">
                Roll, trade, and build empires with friends.
              </h2>
              <p className="text-sm text-stone-600 leading-relaxed">
                Play together over local Wi-Fi using a room code, or challenge smart AI opponents across four distinct boards.
              </p>
            </div>

            {recoverableRoom && (
              <div
                data-testid="rejoin-banner"
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sky-200 bg-sky-50/80 px-5 py-3.5"
              >
                <div>
                  <div className="text-xs font-bold text-sky-950">
                    Active Multiplayer Match Found ({recoverableRoom.code})
                  </div>
                  <div className="text-xs text-sky-800">
                    Reconnect to {recoverableRoom.name ?? `Room ${recoverableRoom.code}`} with your previous seat &amp; balance.
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="rejoin-previous-game"
                  onClick={() => tryAutoReconnect()}
                  className="flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-500"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Rejoin Previous Game</span>
                </button>
              </div>
            )}

            {storageOk && hasSavedMatch && (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-5 py-3.5">
                <div>
                  <div className="text-xs font-bold text-emerald-900">Saved Solo Match Found</div>
                  <div className="text-xs text-emerald-700">Continue right where you left off.</div>
                </div>
                <button
                  type="button"
                  onClick={() => resumeMatch()}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t('lobby.resumeMatch')}</span>
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <button
                type="button"
                onClick={() => {
                  clearError();
                  setView('create');
                }}
                className="group flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-6 text-left shadow-xs transition-all hover:border-emerald-400 hover:shadow-md"
              >
                <div className="space-y-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                    <Plus className="h-5 w-5" />
                  </div>
                  <h3 className="text-lg font-extrabold text-stone-900">Create Room</h3>
                  <p className="text-xs text-stone-500 leading-relaxed">
                    Start an authoritative multiplayer room and share a room code with friends on your Wi-Fi.
                  </p>
                </div>
                <span className="mt-5 text-xs font-bold text-emerald-700">Host a match →</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  clearError();
                  setView('join');
                }}
                className="group flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-6 text-left shadow-xs transition-all hover:border-sky-400 hover:shadow-md"
              >
                <div className="space-y-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-100 text-sky-700 group-hover:bg-sky-600 group-hover:text-white transition-colors">
                    <LogIn className="h-5 w-5" />
                  </div>
                  <h3 className="text-lg font-extrabold text-stone-900">Join Room</h3>
                  <p className="text-xs text-stone-500 leading-relaxed">
                    Enter your friend&apos;s room code to hop right into their lobby and pick your token.
                  </p>
                </div>
                <span className="mt-5 text-xs font-bold text-sky-700">Enter room code →</span>
              </button>

              <button
                type="button"
                onClick={() => setView('solo')}
                className="group flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-6 text-left shadow-xs transition-all hover:border-stone-400 hover:shadow-md"
              >
                <div className="space-y-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-stone-100 text-stone-700 group-hover:bg-stone-900 group-hover:text-white transition-colors">
                    <Users className="h-5 w-5" />
                  </div>
                  <h3 className="text-lg font-extrabold text-stone-900">Play Solo / Local</h3>
                  <p className="text-xs text-stone-500 leading-relaxed">
                    Play offline against Easy, Medium, or Hard AI opponents with full custom rules.
                  </p>
                </div>
                <span className="mt-5 text-xs font-bold text-stone-800">Configure match →</span>
              </button>
            </div>
          </div>

          <footer className="border-t border-stone-200/80 pt-4 text-xs text-stone-400 flex flex-wrap justify-between gap-2">
            <span>6 Playable Maps · Classic 40-Space Board · Authoritative LAN Sync</span>
            <span>Shortcuts: Space Roll · B Buy · E End Turn · M Manage · T Trade</span>
          </footer>
        </div>
      </div>
    );
  }

  // ── View: Join Room ───────────────────────────────────────────────────────
  if (view === 'join') {
    const cleanCode = normaliseRoomCode(joinCode);
    const codeReady = isValidRoomCode(cleanCode);

    return (
      <div className="h-full w-full overflow-y-auto bg-[#F6F5F1] text-stone-900 kmit-scroll">
        <div className="mx-auto max-w-4xl px-6 py-6 space-y-6">
          {renderHeader('Join a Friend’s Room', () => setView('home'))}

          <div className="mx-auto max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-xs space-y-5">
            <div>
              <h2 className="text-lg font-extrabold text-stone-900">Enter Room Code</h2>
              <p className="mt-0.5 text-xs text-stone-500">
                Codes are case-insensitive (e.g. KMIT42).
              </p>
            </div>

            {roomError && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                {roomError}
              </div>
            )}

            <div className="space-y-4 text-xs">
              <label className="flex flex-col gap-1.5">
                <span className="font-semibold text-stone-700">Room Code</span>
                <input
                  type="text"
                  maxLength={10}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="KMIT42"
                  className="rounded-xl border border-stone-300 bg-stone-50 px-4 py-3 text-center text-xl font-black tracking-[0.25em] text-stone-900 uppercase focus:border-stone-900 focus:bg-white focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-semibold text-stone-700">Your Name</span>
                <input
                  type="text"
                  maxLength={14}
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="Enter your name"
                  className="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm font-semibold text-stone-900 focus:border-stone-900 focus:bg-white focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-semibold text-stone-700">Token</span>
                  <select
                    value={playerToken}
                    onChange={(e) => setPlayerToken(e.target.value as TokenId)}
                    className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-900"
                  >
                    {TOKENS.map((tk) => (
                      <option key={tk.id} value={tk.id}>
                        {tk.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-semibold text-stone-700">Color</span>
                  <select
                    value={playerColor}
                    onChange={(e) => setPlayerColor(e.target.value)}
                    className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-900"
                  >
                    {PLAYER_COLORS.map((c) => (
                      <option key={c.id} value={c.hex}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <button
              type="button"
              disabled={!codeReady || joining}
              onClick={() => handleJoinRoom()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-stone-900 py-3 text-sm font-bold text-white hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-400"
            >
              <LogIn className="h-4 w-4" />
              <span>{joining ? 'Joining Room…' : 'Join Room'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Shared Map Picker + House Rules (used by Create Room & Solo) ──────────
  const isCreate = view === 'create';

  return (
    <div className="h-full w-full overflow-y-auto bg-[#F6F5F1] text-stone-900 kmit-scroll">
      <div className="mx-auto max-w-6xl px-6 py-6 space-y-6">
        {renderHeader(
          isCreate ? 'Create Multiplayer Room' : 'Solo / Local Match Setup',
          () => setView('home')
        )}

        {roomError && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
            {roomError}
          </div>
        )}

        {confirmOverwrite && (
          <div
            role="alert"
            className="flex items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950"
          >
            <span>{t('lobby.overwriteConfirm')}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmOverwrite(false)}
                className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 font-semibold text-stone-700"
              >
                {t('action.cancel')}
              </button>
              <button
                type="button"
                onClick={() => launchSoloGame(true)}
                className="rounded-lg bg-amber-500 px-3 py-1.5 font-bold text-white"
              >
                {t('action.confirm')}
              </button>
            </div>
          </div>
        )}

        {/* Map Picker */}
        <section className="space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-bold text-stone-900">{t('lobby.maps')}</h2>
            <span className="text-xs text-stone-500 tabular-nums">
              {selectedMap.name} · {selectedMap.tileCount} spaces · {selectedMap.currency}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {MAP_LIST.map((m) => {
              const active = m.id === mapId;
              const isKmit = m.id === KMIT_MAP_ID;
              const theme = getMapTheme(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`map-card-${m.id}`}
                  onClick={() => handleSelectMap(m.id)}
                  className={`group flex flex-col overflow-hidden rounded-2xl border text-left transition-all ${
                    active
                      ? isKmit
                        ? 'border-violet-600 bg-white ring-2 ring-violet-500/30 shadow-md'
                        : 'border-emerald-500 bg-white ring-2 ring-emerald-500/25 shadow-md'
                      : isKmit
                        ? 'border-violet-300/80 bg-white/90 hover:border-violet-500 hover:bg-white hover:shadow-sm'
                        : 'border-stone-200 bg-white/85 hover:border-stone-300 hover:bg-white hover:shadow-sm'
                  }`}
                >
                  <div className="relative h-28 w-full overflow-hidden bg-stone-800">
                    <img
                      src={theme.thumbnailPath}
                      alt={m.name}
                      loading="eager"
                      onError={(e) => {
                        if (e.currentTarget.src !== FALLBACK_IMAGE_PATH) {
                          e.currentTarget.src = FALLBACK_IMAGE_PATH;
                        }
                      }}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-stone-950/90 via-stone-950/25 to-transparent" />
                    {isKmit && (
                      <div className="absolute top-2 left-2">
                        <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[9px] font-black tracking-wider text-stone-950 shadow-xs">
                          {KMIT_THEME_META.badge}
                        </span>
                      </div>
                    )}
                    <div className="absolute top-2 right-2 flex items-center gap-1.5">
                      <span className="rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs tabular-nums">
                        {m.tileCount} spaces · {m.currency}{m.defaultStartingCash}
                      </span>
                    </div>
                    <div className="absolute inset-x-0 bottom-0 p-2.5 text-white">
                      <div className="text-[10px] font-semibold text-amber-300 truncate">{theme.geoRegion}</div>
                      <div className="text-sm font-extrabold leading-tight truncate">{m.name}</div>
                      {isKmit && (
                        <div className="text-[10px] font-medium text-violet-200 truncate">{m.subtitle}</div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-1 items-center gap-2.5 p-3">
                    <MapPreviewCanvas map={m} size={56} />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-[11px] font-bold text-stone-800 truncate">{theme.tagline}</div>
                      <p className="text-[11px] text-stone-500 leading-snug line-clamp-2">
                        {theme.description}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Expanded Selected-Map Preview Banner & Featured Landmarks */}
          {(() => {
            const activeTheme = getMapTheme(selectedMap.id);
            const featured = getFeaturedLandmarksForMap(selectedMap.id);
            return (
              <div
                data-testid="selected-map-preview"
                className="relative overflow-hidden rounded-2xl border border-stone-200 bg-stone-900 text-white shadow-sm"
              >
                <img
                  src={activeTheme.backgroundPath}
                  alt={selectedMap.name}
                  onError={(e) => {
                    if (e.currentTarget.src !== FALLBACK_IMAGE_PATH) {
                      e.currentTarget.src = FALLBACK_IMAGE_PATH;
                    }
                  }}
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-stone-950/92 via-stone-950/75 to-stone-950/60" />

                <div className="relative z-10 flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="max-w-xl space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300 backdrop-blur-xs">
                      <MapPin className="h-3 w-3" />
                      <span>{activeTheme.geoRegion}</span>
                    </div>
                    <h3 className="text-lg font-extrabold tracking-tight">{selectedMap.name}</h3>
                    <p className="text-xs text-stone-200 leading-relaxed">{selectedMap.mechanicSummary}</p>
                  </div>

                  {featured.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
                      {featured.map((lm) => (
                        <div
                          key={lm.tileIndex}
                          className="group relative h-20 w-28 sm:w-32 overflow-hidden rounded-xl border border-white/20 bg-stone-800 shadow-xs"
                        >
                          <img
                            src={lm.imagePath}
                            alt={lm.title}
                            loading="lazy"
                            onError={(e) => {
                              if (e.currentTarget.src !== FALLBACK_IMAGE_PATH) {
                                e.currentTarget.src = FALLBACK_IMAGE_PATH;
                              }
                            }}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                          <div className="absolute inset-x-0 bottom-0 p-1.5">
                            <div className="truncate text-[11px] font-bold leading-tight text-white">
                              {lm.title}
                            </div>
                            <div className="truncate text-[9px] text-stone-300">
                              {lm.locationLabel}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Left Column: Room Host Settings OR Solo Player Slots */}
          {isCreate ? (
            <section className="lg:col-span-7 rounded-2xl border border-stone-200 bg-white p-5 space-y-4 shadow-xs text-xs">
              <h2 className="text-sm font-bold text-stone-900">Room &amp; Host Profile</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-stone-600">Room Name</span>
                  <input
                    type="text"
                    maxLength={32}
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder="Friday Game Night"
                    className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm font-semibold text-stone-900"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-stone-600">Maximum Players</span>
                  <select
                    value={maxPlayers}
                    onChange={(e) => setMaxPlayers(Number(e.target.value))}
                    className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm font-semibold text-stone-900"
                  >
                    {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>
                        {n} Players
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-stone-600">Your Name</span>
                  <input
                    type="text"
                    maxLength={14}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm font-semibold text-stone-900"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-stone-600">Token</span>
                    <select
                      value={playerToken}
                      onChange={(e) => setPlayerToken(e.target.value as TokenId)}
                      className="rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-2 font-semibold text-stone-900"
                    >
                      {TOKENS.map((tk) => (
                        <option key={tk.id} value={tk.id}>
                          {getTokenLabelForMap(tk.id, mapId, tk.label)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-stone-600">Color</span>
                    <select
                      value={playerColor}
                      onChange={(e) => setPlayerColor(e.target.value)}
                      className="rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-2 font-semibold text-stone-900"
                    >
                      {PLAYER_COLORS.map((c) => (
                        <option key={c.id} value={c.hex}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  disabled={joining}
                  onClick={() => handleCreateRoom()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-xs hover:bg-emerald-500 disabled:opacity-60"
                >
                  <Plus className="h-4 w-4" />
                  <span>{joining ? 'Creating Room…' : 'Create Room & Open Lobby'}</span>
                </button>
              </div>
            </section>
          ) : (
            <section className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-stone-900">
                  {t('lobby.players')} ({filledSlots.length}/8)
                </h2>
                <div className="flex items-center gap-2 text-xs">
                  <select
                    aria-label="Target players"
                    value={fillTarget}
                    onChange={(e) => setFillTarget(Number(e.target.value))}
                    className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-stone-700"
                  >
                    {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>
                        {n} seats
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Fill bot difficulty"
                    value={fillDiff}
                    onChange={(e) => setFillDiff(e.target.value as Difficulty)}
                    className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-stone-700"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleFillWithBots}
                    className="rounded-lg border border-stone-200 bg-white px-3 py-1 font-semibold text-stone-800 hover:bg-stone-50"
                  >
                    {t('lobby.fillBots')}
                  </button>
                </div>
              </div>

              {soloValidationError && (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800">
                  {soloValidationError}
                </div>
              )}

              <div className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white shadow-xs overflow-hidden">
                {slots.map((slot, idx) => {
                  const isEmpty = slot.kind === 'empty';
                  return (
                    <div
                      key={slot.id}
                      className={`grid grid-cols-12 items-center gap-2 px-3.5 py-2.5 ${isEmpty ? 'opacity-50' : ''}`}
                    >
                      <div className="col-span-1 text-xs font-bold text-stone-400 tabular-nums">#{idx + 1}</div>
                      <div className="col-span-3">
                        <select
                          value={slot.kind === 'bot' ? `bot:${slot.difficulty}` : slot.kind}
                          onChange={(e) => {
                            const v = e.target.value;
                            if (v === 'human' || v === 'empty') {
                              updateSlot(idx, { kind: v as SlotKind });
                            } else {
                              updateSlot(idx, { kind: 'bot', difficulty: v.split(':')[1] as Difficulty });
                            }
                          }}
                          className="w-full rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 text-xs font-medium text-stone-800"
                        >
                          <option value="human">Human</option>
                          <option value="bot:easy">Bot · Easy</option>
                          <option value="bot:medium">Bot · Medium</option>
                          <option value="bot:hard">Bot · Hard</option>
                          <option value="empty">Empty</option>
                        </select>
                      </div>
                      <div className="col-span-3">
                        <input
                          type="text"
                          maxLength={12}
                          disabled={isEmpty}
                          value={slot.name}
                          onChange={(e) => updateSlot(idx, { name: e.target.value.slice(0, 12) })}
                          className="w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-semibold text-stone-900 disabled:opacity-50"
                        />
                      </div>
                      <div className="col-span-2">
                        <select
                          disabled={isEmpty}
                          value={slot.token}
                          onChange={(e) => updateSlot(idx, { token: e.target.value as TokenId })}
                          className="w-full rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 text-xs text-stone-800 disabled:opacity-50"
                        >
                          {TOKENS.map((tk) => (
                            <option key={tk.id} value={tk.id}>
                              {tk.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-3 flex items-center gap-1.5">
                        <span
                          className="h-4 w-4 shrink-0 rounded-full border border-black/15"
                          style={{ backgroundColor: slot.color }}
                        />
                        <select
                          disabled={isEmpty}
                          value={slot.color}
                          onChange={(e) => updateSlot(idx, { color: e.target.value })}
                          className="w-full rounded-lg border border-stone-200 bg-stone-50 px-1.5 py-1.5 text-xs text-stone-800 disabled:opacity-50"
                        >
                          {PLAYER_COLORS.map((c) => (
                            <option key={c.id} value={c.hex}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                data-start="true"
                disabled={Boolean(soloValidationError)}
                onClick={() => launchSoloGame(false)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-stone-900 py-3 text-sm font-bold text-white hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-400"
              >
                <Play className="h-4 w-4" />
                <span>{t('lobby.startMatch')}</span>
              </button>
            </section>
          )}

          {/* Right Column: House Rules */}
          <section className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-stone-900">{t('lobby.houseRules')}</h2>
              <button
                type="button"
                onClick={resetHouseRules}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-600"
              >
                {t('lobby.resetDefaults')}
              </button>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3.5 text-xs shadow-xs">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-stone-500">Starting Cash</span>
                  <select
                    value={houseRules.startingCash}
                    onChange={(e) => setHouseRules((h) => ({ ...h, startingCash: Number(e.target.value) }))}
                    className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 font-semibold text-stone-900 tabular-nums"
                  >
                    {[500, 1000, 1500, 2000, 2500].map((v) => (
                      <option key={v} value={v}>
                        {selectedMap.currency}
                        {v}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-stone-500">Salary on GO</span>
                  <select
                    value={houseRules.salary}
                    onChange={(e) => setHouseRules((h) => ({ ...h, salary: Number(e.target.value) }))}
                    className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 font-semibold text-stone-900 tabular-nums"
                  >
                    {[100, 150, 200, 300].map((v) => (
                      <option key={v} value={v}>
                        {selectedMap.currency}
                        {v}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-stone-500">Human Turn Timer</span>
                  <select
                    value={houseRules.turnTimerSeconds ?? 'off'}
                    onChange={(e) =>
                      setHouseRules((h) => ({
                        ...h,
                        turnTimerSeconds: e.target.value === 'off' ? null : Number(e.target.value),
                      }))
                    }
                    className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 font-semibold text-stone-900"
                  >
                    <option value="off">Off</option>
                    <option value="30">30 seconds</option>
                    <option value="60">60 seconds</option>
                    <option value="90">90 seconds</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-stone-500">Round Limit</span>
                  <select
                    value={houseRules.roundLimit ?? 'off'}
                    onChange={(e) =>
                      setHouseRules((h) => ({
                        ...h,
                        roundLimit: e.target.value === 'off' ? null : Number(e.target.value),
                      }))
                    }
                    className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 font-semibold text-stone-900"
                  >
                    <option value="off">Off (Last Standing)</option>
                    <option value="30">30 Rounds</option>
                    <option value="50">50 Rounds</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-stone-500">{t('lobby.turnOrder')}</span>
                  <select
                    value={turnOrder}
                    onChange={(e) => setTurnOrder(e.target.value as TurnOrderMode)}
                    className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 font-semibold text-stone-900"
                  >
                    <option value="random">{t('lobby.turnOrderRandom')}</option>
                    <option value="highestRoll">{t('lobby.turnOrderHighest')}</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-stone-500">{t('lobby.botSpeed')}</span>
                  <select
                    value={botSpeed}
                    onChange={(e) => updateSettings({ botSpeed: e.target.value as BotSpeed })}
                    className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 font-semibold text-stone-900"
                  >
                    <option value="normal">Normal</option>
                    <option value="fast">Fast</option>
                    <option value="instant">Instant</option>
                  </select>
                </label>
              </div>

              <div className="space-y-2.5 border-t border-stone-100 pt-3">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-stone-700">Free Parking Jackpot Pool</span>
                  <input
                    type="checkbox"
                    checked={houseRules.freeParkingJackpot}
                    onChange={(e) => setHouseRules((h) => ({ ...h, freeParkingJackpot: e.target.checked }))}
                    className="h-4 w-4 accent-emerald-600"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-stone-700">Double Rent on Full Color Set</span>
                  <input
                    type="checkbox"
                    checked={houseRules.doubleRentFullSet}
                    onChange={(e) => setHouseRules((h) => ({ ...h, doubleRentFullSet: e.target.checked }))}
                    className="h-4 w-4 accent-emerald-600"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-stone-700">Live Auctions on Decline</span>
                  <input
                    type="checkbox"
                    checked={houseRules.auctions}
                    onChange={(e) => setHouseRules((h) => ({ ...h, auctions: e.target.checked }))}
                    className="h-4 w-4 accent-emerald-600"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-stone-700">Limited Structure Supply (32 + 12)</span>
                  <input
                    type="checkbox"
                    checked={houseRules.limitedSupply}
                    onChange={(e) => setHouseRules((h) => ({ ...h, limitedSupply: e.target.checked }))}
                    className="h-4 w-4 accent-emerald-600"
                  />
                </label>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
