import {
  ArrowRightLeft,
  Building2,
  LogOut,
  Plus,
} from 'lucide-react';
import { getMapById } from '../data/maps';
import { getGroupById, getPlayer, getPlayerOwnedTiles } from '../engine/selectors';
import { useGameStore } from '../store/gameStore';
import { useRoomStore } from '../store/roomStore';
import { useUiStore } from '../store/uiStore';

export function RightPanel() {
  const gameState = useGameStore((s) => s.gameState);
  const animating = useGameStore((s) => s.animating);
  const room = useRoomStore((s) => s.room);
  const slotId = useRoomStore((s) => s.slotId);
  const openModal = useUiStore((s) => s.openModal);
  const setSelectedTile = useUiStore((s) => s.setSelectedTile);

  if (!gameState) return null;
  const map = getMapById(gameState.map);
  const isOnline = Boolean(room);
  const activePlayer = getPlayer(gameState, gameState.turn.player);
  const localPlayer =
    (isOnline && slotId ? getPlayer(gameState, slotId) : undefined) ??
    gameState.players.find((p) => !p.bankrupt && p.kind === 'human') ??
    activePlayer;
  const inspectPlayer = localPlayer ?? activePlayer;

  const isMySeatTurn = !isOnline || activePlayer?.id === slotId;
  const isHumanControlled = Boolean(
    activePlayer &&
      activePlayer.kind === 'human' &&
      !activePlayer.takenOverByBot &&
      isMySeatTurn
  );
  const phase = gameState.turn.phase;
  const canManage =
    isHumanControlled &&
    !animating &&
    (phase === 'AWAIT_ROLL' || phase === 'POST_ACTION' || phase === 'DEBT');

  const canTrade = Boolean(
    localPlayer &&
      !localPlayer.bankrupt &&
      !localPlayer.takenOverByBot &&
      phase !== 'GAME_OVER' &&
      gameState.players.filter((p) => !p.bankrupt).length >= 2
  );
  const incomingTradeCount = (gameState.activeTrades ?? []).filter(
    (tr) => tr.status === 'pending' && localPlayer && tr.to === localPlayer.id
  ).length;
  const totalPendingTrades = (gameState.activeTrades ?? []).filter((tr) => tr.status === 'pending').length;

  const ownedIndices = inspectPlayer ? getPlayerOwnedTiles(gameState, inspectPlayer.id) : [];

  return (
    <aside
      aria-label="Match controls and properties"
      className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden"
    >
      {/* Middle Section: Quick Controls & Trades */}
      <section className="hud-panel shrink-0 rounded-2xl border border-stone-200/90 bg-white p-3 shadow-xs">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
            Trades &amp; Controls
          </span>
          {(incomingTradeCount > 0 || totalPendingTrades > 0) && (
            <span
              data-testid="hud-trade-badge"
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-black text-white tabular-nums ${
                incomingTradeCount > 0 ? 'bg-rose-600 animate-pulse' : 'bg-stone-700'
              }`}
            >
              {incomingTradeCount > 0 ? `${incomingTradeCount} incoming` : `${totalPendingTrades} open`}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            data-testid="rightpanel-trade-btn"
            disabled={!canTrade}
            onClick={() => openModal('trade')}
            title="Create or inspect trade offers anytime [T]"
            className={`col-span-2 flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
              canTrade
                ? incomingTradeCount > 0
                  ? 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-xs'
                  : 'bg-stone-900 text-white hover:bg-stone-800 shadow-xs'
                : 'cursor-not-allowed bg-stone-100 text-stone-400'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            <ArrowRightLeft className="h-3.5 w-3.5" />
            <span>Create Trade</span>
          </button>

          <button
            type="button"
            disabled={!canManage}
            onClick={() => openModal('manage')}
            title="Build, sell, mortgage, or unmortgage [M]"
            className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
              canManage
                ? 'border-stone-200 bg-stone-50 text-stone-800 hover:bg-stone-100'
                : 'cursor-not-allowed border-stone-100 bg-stone-50/60 text-stone-400'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>Mortgage / Build</span>
          </button>

          {phase !== 'GAME_OVER' ? (
            <button
              type="button"
              data-testid="leave-game-btn"
              onClick={() => openModal('confirmLeave')}
              title="Bankrupt & leave current match"
              className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Leave Game</span>
            </button>
          ) : (
            <div className="flex items-center justify-center rounded-xl border border-stone-100 bg-stone-50 px-2.5 py-2 text-[11px] font-semibold text-stone-400">
              Match Ended
            </div>
          )}
        </div>

        {/* Compact Supply & Held Cards strip */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-stone-100 pt-2 text-[10px] text-stone-500 tabular-nums">
          <span>
            {map.structureNames.smallPlural}:{' '}
            <strong className="text-stone-800">
              {gameState.config.houseRules.limitedSupply ? gameState.supply.houses : '∞'}
            </strong>
          </span>
          <span>
            {map.structureNames.large}s:{' '}
            <strong className="text-stone-800">
              {gameState.config.houseRules.limitedSupply ? gameState.supply.hotels : '∞'}
            </strong>
          </span>
          {inspectPlayer && inspectPlayer.cards.length > 0 && (
            <span className="rounded-full bg-amber-100 px-1.5 py-0.5 font-bold text-amber-800">
              {inspectPlayer.cards.length} card{inspectPlayer.cards.length > 1 ? 's' : ''}
            </span>
          )}
        </div>
      </section>

      {/* Bottom Section: Always-Visible Scrollable My Properties Panel */}
      <section
        aria-label="My Properties"
        className="hud-panel flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-xs"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-stone-100 px-3.5 py-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-600">
            <Building2 className="h-3.5 w-3.5 text-stone-500" />
            <span>My Properties</span>
          </div>
          <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-bold text-stone-700 tabular-nums">
            {ownedIndices.length}
          </span>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3 kmit-scroll">
          {ownedIndices.length === 0 ? (
            <div className="flex h-full min-h-[72px] flex-col items-center justify-center text-center">
              <p className="text-xs font-medium text-stone-400">
                No properties owned yet.
              </p>
              <p className="mt-0.5 text-[10px] text-stone-400">
                {inspectPlayer ? `Tracking ${inspectPlayer.name}` : 'Buy tiles on the board'}
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {ownedIndices.map((idx) => {
                const tile = map.tiles[idx];
                const owned = gameState.tiles[idx];
                const group = tile.group ? getGroupById(map, tile.group) : undefined;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedTile(idx)}
                    className="flex w-full items-center justify-between rounded-xl border border-stone-200/80 bg-white px-3 py-2 text-left text-xs transition-colors hover:border-stone-300 hover:bg-stone-50"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-3 w-3 shrink-0 rounded-sm ring-1 ring-black/10"
                        style={{ backgroundColor: group?.color ?? '#78716C' }}
                      />
                      <span
                        className={`truncate font-semibold ${
                          owned.mortgaged ? 'text-stone-400 line-through' : 'text-stone-800'
                        }`}
                      >
                        {tile.name}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 text-[11px] tabular-nums">
                      {owned.mortgaged ? (
                        <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                          MTG
                        </span>
                      ) : owned.level === 5 ? (
                        <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                          {map.structureNames.large}
                        </span>
                      ) : owned.level > 0 ? (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                          Lv {owned.level}
                        </span>
                      ) : tile.price !== undefined ? (
                        <span className="text-[10px] font-semibold text-stone-400">
                          {map.currency}
                          {tile.price}
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </aside>
  );
}
