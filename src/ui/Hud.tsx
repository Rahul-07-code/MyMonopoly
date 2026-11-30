import { useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  Clock,
  Copy,
  Flame,
  HelpCircle,
  Home,
  LogOut,
  MessageCircle,
  PanelRightOpen,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { Board2D } from '../board/Board2D';
import { getMapById } from '../data/maps';
import { getGroupById, getPlayer } from '../engine/selectors';
import { KMIT_MAP_ID, KMIT_THEME_META } from '../kmit/kmitTheme';
import { IPL_MAP_ID } from '../ipl/iplTheme';
import { FALLBACK_IMAGE_PATH, getMapTheme } from '../mapThemes';
import { t } from '../services/strings';
import { useGameStore } from '../store/gameStore';
import { useRoomStore } from '../store/roomStore';
import { useUiStore } from '../store/uiStore';
import { ActionBar } from './ActionBar';
import { DebugOverlay } from './DebugOverlay';
import { GameChat } from './GameChat';
import { Leaderboard } from './Leaderboard';
import { RightPanel } from './RightPanel';

interface HudProps {
  secondsLeft: number | null;
  totalSeconds: number | null;
  debugMode: boolean;
}

export function Hud({ secondsLeft, totalSeconds, debugMode }: HudProps) {
  const gameState = useGameStore((s) => s.gameState);
  const returnToLobby = useGameStore((s) => s.returnToLobby);
  const room = useRoomStore((s) => s.room);
  const slotId = useRoomStore((s) => s.slotId);
  const connectionStatus = useRoomStore((s) => s.connectionStatus);
  const leaveRoom = useRoomStore((s) => s.leaveRoom);
  const copyRoomCode = useRoomStore((s) => s.copyRoomCode);
  const copiedCode = useRoomStore((s) => s.copiedCode);
  const openModal = useUiStore((s) => s.openModal);
  const hoveredTileIndex = useUiStore((s) => s.hoveredTileIndex);
  const botThinkingText = useUiStore((s) => s.botThinkingText);
  const toasts = useUiStore((s) => s.toasts);
  const dismissToast = useUiStore((s) => s.dismissToast);
  const ariaAnnouncement = useUiStore((s) => s.ariaAnnouncement);

  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);

  if (!gameState) return null;
  const map = getMapById(gameState.map);
  const mapTheme = getMapTheme(map.id);
  const hoveredTile = hoveredTileIndex !== null ? map.tiles[hoveredTileIndex] : null;
  const hoveredOwned = hoveredTileIndex !== null ? gameState.tiles[hoveredTileIndex] : undefined;
  const hoveredOwner = hoveredOwned?.owner ? getPlayer(gameState, hoveredOwned.owner) : undefined;
  const hoveredGroup = hoveredTile?.group ? getGroupById(map, hoveredTile.group) : undefined;

  const activePlayersCount = gameState.players.filter((p) => !p.bankrupt).length;
  const localViewerId = room && slotId ? slotId : gameState.players.find((p) => !p.bankrupt && p.kind === 'human')?.id;
  const localViewer = localViewerId ? getPlayer(gameState, localViewerId) : undefined;
  const canTradeAnytime = Boolean(
    gameState.turn.phase !== 'GAME_OVER' &&
      activePlayersCount >= 2 &&
      localViewer &&
      !localViewer.bankrupt
  );
  const incomingTradeCount = (gameState.activeTrades ?? []).filter(
    (tr) => tr.status === 'pending' && localViewerId && tr.to === localViewerId
  ).length;
  const totalPendingTrades = (gameState.activeTrades ?? []).filter((tr) => tr.status === 'pending').length;

  const handleExit = () => {
    if (gameState.turn.phase !== 'GAME_OVER') {
      openModal('confirmLeave');
      return;
    }
    if (room) leaveRoom();
    else returnToLobby();
  };

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#F6F5F1] text-stone-900">
      {/* Map-specific genuine landscape photo backdrop behind entire arena */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          src={mapTheme.backgroundPath}
          alt=""
          aria-hidden="true"
          onError={(e) => {
            if (e.currentTarget.src !== FALLBACK_IMAGE_PATH) {
              e.currentTarget.src = FALLBACK_IMAGE_PATH;
            }
          }}
          className="h-full w-full object-cover scale-105 opacity-25 saturate-110"
        />
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(180deg, rgba(246,245,241,0.78) 0%, rgba(246,245,241,0.72) 50%, rgba(246,245,241,0.85) 100%)`,
          }}
        />
      </div>

      {/* ARIA live region */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {ariaAnnouncement}
      </div>

      {/* Top Navigation Bar */}
      <header className="relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-stone-200/80 bg-white/92 px-3 py-1.5 backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExit}
            className="flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            title={room ? 'Leave active match and return to Lobby' : 'Return to Lobby'}
          >
            <Home className="h-3.5 w-3.5" />
            <span>Lobby</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="text-sm font-extrabold tracking-tight text-stone-900">
              {map.shortName}
            </span>
            <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-bold text-stone-700 tabular-nums">
              {gameState.config.houseRules.roundLimit
                ? t('hud.roundLimit', {
                    round: gameState.turn.round,
                    limit: gameState.config.houseRules.roundLimit,
                  })
                : t('hud.round', { round: gameState.turn.round })}
            </span>
          </div>

          {room && (
            <button
              type="button"
              onClick={copyRoomCode}
              className="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
              title="Copy room code"
            >
              {connectionStatus === 'connected' ? (
                <Wifi className="h-3 w-3 text-emerald-600" />
              ) : (
                <WifiOff className="h-3 w-3 text-rose-500" />
              )}
              <span className="tracking-wider">{room.code}</span>
              {copiedCode ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3 opacity-70" />}
            </button>
          )}

          {secondsLeft !== null && (
            <span
              className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                secondsLeft <= 10
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-stone-100 text-stone-700'
              }`}
            >
              <Clock className="h-3 w-3" />
              <span>{secondsLeft}s</span>
            </span>
          )}

          {/* Active KMIT Chaos Modifiers & Shields */}
          {gameState.map === KMIT_MAP_ID && gameState.kmitChaos?.rentMultiplier && (
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-bold text-violet-900">
              <Flame className="h-3 w-3 text-violet-600" />
              <span>
                {gameState.kmitChaos.rentMultiplier.label} ×{gameState.kmitChaos.rentMultiplier.factor} ({gameState.kmitChaos.rentMultiplier.roundsLeft}r)
              </span>
            </span>
          )}
          {gameState.map === KMIT_MAP_ID && gameState.kmitChaos?.frozenTile && (
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-900">
              <ShieldAlert className="h-3 w-3 text-sky-600" />
              <span>
                Marks Frozen: {map.tiles[gameState.kmitChaos.frozenTile.tileIndex]?.name} ({gameState.kmitChaos.frozenTile.roundsLeft}r)
              </span>
            </span>
          )}
          {gameState.map === KMIT_MAP_ID && (
            <span
              className="hidden md:inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-violet-800"
              title={KMIT_THEME_META.motto}
            >
              <span>Chaos Mode</span>
            </span>
          )}

          {/* Active IPL Cricket Universe Modifiers */}
          {gameState.map === IPL_MAP_ID && gameState.iplState?.matchdayBanner && (
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
              <Sparkles className="h-3 w-3 text-amber-600" />
              <span>
                {gameState.iplState.matchdayBanner.label} ×{gameState.iplState.matchdayBanner.multiplier} ({gameState.iplState.matchdayBanner.roundsLeft}r)
              </span>
            </span>
          )}
          {gameState.map === IPL_MAP_ID && (
            <span className="hidden md:inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
              <span>IPL Season</span>
            </span>
          )}

          {/* Active Map Modifiers */}
          {gameState.modifiers.map((mod) => {
            if (mod.kind === 'startup_boom') {
              const g = getGroupById(map, mod.groupId);
              return (
                <span
                  key={mod.id}
                  className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Boom: {g?.name ?? mod.groupId} ({mod.roundsLeft}r)</span>
                </span>
              );
            }
            if (mod.kind === 'monsoon_tax') {
              return (
                <span
                  key={mod.id}
                  className="hidden sm:inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800"
                >
                  <Flame className="h-3 w-3" />
                  <span>Monsoon Tax ({mod.roundsLeft}r)</span>
                </span>
              );
            }
            if (mod.kind === 'peak_season') {
              const g = getGroupById(map, mod.groupId);
              return (
                <span
                  key={mod.id}
                  className="hidden sm:inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800"
                >
                  <Sun className="h-3 w-3" />
                  <span>Peak: {g?.name ?? mod.groupId}</span>
                </span>
              );
            }
            if (mod.kind === 'hack_freeze' || mod.kind === 'hack_siphon') {
              const target = getPlayer(gameState, mod.targetId);
              return (
                <span
                  key={mod.id}
                  className="hidden sm:inline-flex items-center gap-1 rounded-full bg-fuchsia-100 px-2.5 py-0.5 text-[11px] font-semibold text-fuchsia-800"
                >
                  <ShieldAlert className="h-3 w-3" />
                  <span>{mod.kind === 'hack_freeze' ? 'Freeze' : 'Siphon'} → {target?.name ?? 'Rival'}</span>
                </span>
              );
            }
            return null;
          })}
        </div>

        <div className="flex items-center gap-1.5">
          {hoveredTile && (
            <div className="hidden xl:flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] text-stone-700">
              {hoveredGroup && (
                <span
                  className="h-2 w-2 rounded-sm shrink-0"
                  style={{ backgroundColor: hoveredGroup.color }}
                />
              )}
              <span className="font-bold text-stone-900">{hoveredTile.name}</span>
              {hoveredTile.price !== undefined && (
                <span className="font-semibold text-stone-600 tabular-nums">
                  {map.currency}
                  {hoveredTile.price}
                </span>
              )}
              {hoveredOwner ? (
                <span className="text-stone-500">· {hoveredOwner.name}</span>
              ) : hoveredTile.price ? (
                <span className="font-medium text-emerald-700">· Open</span>
              ) : null}
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileChatOpen((v) => !v)}
            className="flex lg:hidden items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            aria-label="Toggle mobile chat"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>Chat</span>
          </button>

          <button
            type="button"
            onClick={() => setMobilePanelOpen((v) => !v)}
            className="flex lg:hidden items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            <PanelRightOpen className="h-3.5 w-3.5" />
            <span>Activity</span>
          </button>

          {canTradeAnytime && (
            <button
              type="button"
              data-testid="hud-trade-btn"
              onClick={() => openModal('trade')}
              title="Open Anytime Trade Hub [T]"
              className={`relative flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-bold transition-colors ${
                incomingTradeCount > 0
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                  : 'border-stone-200 bg-white text-stone-800 hover:bg-stone-50'
              }`}
            >
              <ArrowRightLeft className="h-3.5 w-3.5 text-emerald-600" />
              <span>Trade</span>
              {(incomingTradeCount > 0 || totalPendingTrades > 0) && (
                <span
                  data-testid="hud-trade-badge"
                  className={`inline-flex min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-black text-white ${
                    incomingTradeCount > 0 ? 'bg-rose-600 animate-pulse' : 'bg-stone-700'
                  }`}
                >
                  {incomingTradeCount > 0 ? incomingTradeCount : totalPendingTrades}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => openModal('howToPlay')}
            className="flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            title="How to Play"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Rules</span>
          </button>

          <button
            type="button"
            onClick={() => openModal('settings')}
            className="flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            title="Settings & Keyboard Controls"
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Settings</span>
          </button>

          {gameState.turn.phase !== 'GAME_OVER' && (
            <button
              type="button"
              data-testid="leave-game-btn"
              onClick={() => openModal('confirmLeave')}
              className="flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              title="Forfeit and leave current match"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Leave Game</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Responsive Arena */}
      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto lg:overflow-hidden p-2 lg:px-3 lg:py-2 kmit-scroll">
        <div className="mx-auto flex h-full max-w-[1520px] flex-col gap-2.5 lg:grid lg:grid-cols-[248px_minmax(0,1fr)_280px] lg:items-center lg:gap-3">
          {/* Mobile Compact Standings Strip */}
          <div className="lg:hidden">
            <Leaderboard compact />
          </div>

          {/* Desktop Left Column: Standings */}
          <div className="hidden lg:block self-start">
            <Leaderboard />
            <GameChat />
          </div>

          {/* Center Column: Maximized 2D Monopoly Board + Compact Action Bar */}
          <div className="relative flex flex-col items-center justify-center gap-2 min-h-0">
            <Board2D />
            <ActionBar secondsLeft={secondsLeft} totalSeconds={totalSeconds} />
          </div>

          {/* Desktop Right Column: Activity / Properties / Overview */}
          <div className="hidden lg:block h-full self-start">
            <RightPanel />
          </div>
        </div>

        {/* Mobile Slide-Over / Drawer for Activity & Properties */}
        {mobilePanelOpen && (
          <div className="fixed inset-0 z-30 flex justify-end bg-stone-950/35 lg:hidden">
            <div className="flex h-full w-full max-w-sm flex-col bg-[#F6F5F1] p-3 shadow-2xl">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-600">
                  Match Inspector
                </span>
                <button
                  type="button"
                  onClick={() => setMobilePanelOpen(false)}
                  className="rounded-lg bg-white p-1.5 text-stone-600 border border-stone-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0">
                <RightPanel />
              </div>
            </div>
          </div>
        )}

        {/* Mobile Non-Blocking Chat Drawer */}
        {mobileChatOpen && (
          <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden">
            <div className="rounded-2xl bg-white/95 shadow-2xl backdrop-blur-xs">
              <GameChat defaultOpen onCloseExternal={() => setMobileChatOpen(false)} />
            </div>
          </div>
        )}
      </main>

      {/* Non-Blocking Floating Notifications (Bot Thinking + Toasts) */}
      <div className="pointer-events-none fixed top-16 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-1.5">
        {botThinkingText && (
          <div className="rounded-full border border-stone-200 bg-white/95 px-4 py-1.5 text-xs font-semibold text-stone-700 shadow-md">
            {botThinkingText}
          </div>
        )}
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center gap-3 rounded-xl border px-3.5 py-2 text-xs shadow-lg ${
              toast.tone === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : toast.tone === 'warning'
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : toast.tone === 'danger'
                    ? 'border-rose-200 bg-rose-50 text-rose-900'
                    : 'border-stone-200 bg-white text-stone-800'
            }`}
          >
            <div>
              <div className="font-bold">{toast.title}</div>
              {toast.body && <div className="text-[11px] opacity-85">{toast.body}</div>}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="rounded p-0.5 opacity-60 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      {debugMode && <DebugOverlay />}
    </div>
  );
}
