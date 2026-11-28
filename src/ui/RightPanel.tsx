import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Building2,
  Coins,
  Gavel,
  Hammer,
  LayoutGrid,
  Lock,
  ScrollText,
  Sparkles,
  Tag,
} from 'lucide-react';
import { getMapById } from '../data/maps';
import { getGroupById, getPlayer, getPlayerOwnedTiles } from '../engine/selectors';
import { t } from '../services/strings';
import { useGameStore } from '../store/gameStore';
import { useRoomStore } from '../store/roomStore';
import { useUiStore } from '../store/uiStore';

export function RightPanel() {
  const gameState = useGameStore((s) => s.gameState);
  const room = useRoomStore((s) => s.room);
  const slotId = useRoomStore((s) => s.slotId);
  const rightTab = useUiStore((s) => s.rightTab);
  const setRightTab = useUiStore((s) => s.setRightTab);
  const setSelectedTile = useUiStore((s) => s.setSelectedTile);

  const [logFilter, setLogFilter] = useState<string>('ALL');
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const prevLogLenRef = useRef<number>(gameState?.log.length ?? 0);

  useEffect(() => {
    const len = gameState?.log.length ?? 0;
    if (rightTab === 'log') {
      setUnreadCount(0);
    } else if (len > prevLogLenRef.current) {
      setUnreadCount((c) => c + (len - prevLogLenRef.current));
    }
    prevLogLenRef.current = len;
  }, [gameState?.log.length, rightTab]);

  if (!gameState) return null;
  const map = getMapById(gameState.map);
  const inspectPlayer =
    (room && slotId ? getPlayer(gameState, slotId) : undefined) ??
    getPlayer(gameState, gameState.turn.player);

  const filteredLog = gameState.log.filter((entry) => {
    if (logFilter === 'ALL') return true;
    return entry.from === logFilter || entry.to === logFilter;
  });

  const getCategoryMeta = (cat: string) => {
    switch (cat) {
      case 'rent':
      case 'salary':
        return { Icon: Coins, cls: 'bg-emerald-100 text-emerald-700' };
      case 'tax':
        return { Icon: AlertTriangle, cls: 'bg-rose-100 text-rose-700' };
      case 'trade':
        return { Icon: ArrowRightLeft, cls: 'bg-sky-100 text-sky-700' };
      case 'auction':
        return { Icon: Gavel, cls: 'bg-amber-100 text-amber-800' };
      case 'build':
        return { Icon: Hammer, cls: 'bg-indigo-100 text-indigo-700' };
      case 'mortgage':
        return { Icon: Tag, cls: 'bg-stone-200 text-stone-700' };
      case 'jail':
        return { Icon: Lock, cls: 'bg-orange-100 text-orange-700' };
      case 'card':
      case 'event':
        return { Icon: Sparkles, cls: 'bg-violet-100 text-violet-700' };
      default:
        return { Icon: ScrollText, cls: 'bg-stone-100 text-stone-600' };
    }
  };

  const ownedIndices = inspectPlayer ? getPlayerOwnedTiles(gameState, inspectPlayer.id) : [];

  return (
    <aside
      aria-label="Match inspector"
      className="hud-panel flex h-full max-h-[68vh] lg:max-h-[calc(100vh-84px)] flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-xs"
    >
      <div className="flex items-center gap-1 border-b border-stone-100 px-3 py-2.5" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={rightTab === 'log'}
          onClick={() => setRightTab('log')}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
            rightTab === 'log'
              ? 'bg-stone-900 text-white'
              : 'text-stone-500 hover:bg-stone-100 hover:text-stone-800'
          }`}
        >
          <ScrollText className="h-3.5 w-3.5" />
          <span>{t('tab.log')}</span>
          {unreadCount > 0 && rightTab !== 'log' && (
            <span className="rounded-full bg-rose-600 px-1.5 py-0.2 text-[10px] font-bold text-white">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={rightTab === 'properties'}
          onClick={() => setRightTab('properties')}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
            rightTab === 'properties'
              ? 'bg-stone-900 text-white'
              : 'text-stone-500 hover:bg-stone-100 hover:text-stone-800'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" />
          <span>{t('tab.properties')}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={rightTab === 'overview'}
          onClick={() => setRightTab('overview')}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
            rightTab === 'overview'
              ? 'bg-stone-900 text-white'
              : 'text-stone-500 hover:bg-stone-100 hover:text-stone-800'
          }`}
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          <span>{t('tab.actions')}</span>
        </button>
      </div>

      {rightTab === 'log' && (
        <div className="flex min-h-0 flex-1 flex-col" data-testid="activity-log-panel">
          <div className="flex items-center justify-between gap-2 border-b border-stone-100 px-3 py-2">
            <select
              aria-label="Filter log by player"
              value={logFilter}
              onChange={(e) => setLogFilter(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700 focus:border-stone-400 focus:outline-none"
            >
              <option value="ALL">{t('log.allPlayers')}</option>
              {gameState.players.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <span className="shrink-0 text-[10px] font-semibold text-stone-400 tabular-nums">
              {filteredLog.length} events
            </span>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs kmit-scroll">
            {[...filteredLog].reverse().map((entry) => {
              const { Icon, cls } = getCategoryMeta(entry.category);
              const actor = getPlayer(gameState, entry.from) ?? getPlayer(gameState, entry.to);
              return (
                <div
                  key={entry.id}
                  data-testid="activity-log-entry"
                  className="rounded-xl border border-stone-100 bg-stone-50/90 px-3 py-2 leading-snug"
                >
                  <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-semibold text-stone-400">
                    <span className="flex items-center gap-1.5">
                      {actor && (
                        <span
                          className="h-2 w-2 rounded-full ring-1 ring-black/15"
                          style={{ backgroundColor: actor.color }}
                        />
                      )}
                      <span className="tabular-nums">
                        R{entry.round} · T{entry.turn}
                      </span>
                    </span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${cls}`}>
                      <Icon className="h-2.5 w-2.5" />
                      <span>{entry.category}</span>
                    </span>
                  </div>
                  <p className="text-stone-700">{entry.message}</p>
                </div>
              );
            })}
            {filteredLog.length === 0 && (
              <p className="py-8 text-center text-xs text-stone-400">No activity recorded yet.</p>
            )}
          </div>
        </div>
      )}

      {rightTab === 'properties' && inspectPlayer && (
        <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5 kmit-scroll">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span className="font-bold text-stone-800">{inspectPlayer.name}&apos;s Properties</span>
            <span className="tabular-nums">{ownedIndices.length} owned</span>
          </div>
          {ownedIndices.length === 0 ? (
            <p className="py-8 text-center text-xs text-stone-400">No properties owned yet.</p>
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
                        className="h-3 w-3 shrink-0 rounded-sm"
                        style={{ backgroundColor: group?.color ?? '#78716C' }}
                      />
                      <span className={`truncate font-semibold ${owned.mortgaged ? 'text-stone-400 line-through' : 'text-stone-800'}`}>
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
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {rightTab === 'overview' && (
        <div className="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs text-stone-700 kmit-scroll">
          <div className="rounded-xl bg-stone-50 p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              Bank Supply
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 tabular-nums">
              <div className="rounded-lg bg-white p-2 border border-stone-200/70">
                <div className="text-[10px] text-stone-400">{map.structureNames.smallPlural}</div>
                <div className="text-sm font-bold text-stone-900">
                  {gameState.config.houseRules.limitedSupply ? gameState.supply.houses : '∞'}
                </div>
              </div>
              <div className="rounded-lg bg-white p-2 border border-stone-200/70">
                <div className="text-[10px] text-stone-400">{map.structureNames.large}s</div>
                <div className="text-sm font-bold text-stone-900">
                  {gameState.config.houseRules.limitedSupply ? gameState.supply.hotels : '∞'}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-stone-50 p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              Board Rules
            </div>
            <p className="mt-1 leading-relaxed text-stone-600">{map.mechanicSummary}</p>
          </div>

          {inspectPlayer && inspectPlayer.cards.length > 0 && (
            <div className="rounded-xl bg-amber-50/70 p-3 border border-amber-200/70">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                Held Cards ({inspectPlayer.name})
              </div>
              <div className="mt-1.5 space-y-1">
                {inspectPlayer.cards.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 border border-amber-200/60"
                  >
                    {c.label}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
