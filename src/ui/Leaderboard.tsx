import { useEffect, useRef, useState } from 'react';
import { Crown, Lock, Skull, TrendingDown, TrendingUp } from 'lucide-react';
import { TokenIcon } from '../board/TokenIcon';
import { getMapById } from '../data/maps';
import { getNetWorth, getPlayerOwnedTiles } from '../engine/selectors';
import { t } from '../services/strings';
import { useGameStore } from '../store/gameStore';
import { useRoomStore } from '../store/roomStore';
import { useUiStore } from '../store/uiStore';

function AnimatedNumber({ value, currency, reduced }: { value: number; currency: string; reduced: boolean }) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const startVal = prevRef.current;
    prevRef.current = value;
    if (reduced || startVal === value) {
      setDisplay(value);
      return;
    }
    const start = performance.now();
    const duration = 450;
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(startVal + (value - startVal) * eased));
      if (p < 1) {
        raf = requestAnimationFrame(step);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, reduced]);

  return (
    <span className="tabular-nums">
      {currency}
      {display.toLocaleString()}
    </span>
  );
}

export function Leaderboard({ compact = false }: { compact?: boolean }) {
  const gameState = useGameStore((s) => s.gameState);
  const slotId = useRoomStore((s) => s.slotId);
  const room = useRoomStore((s) => s.room);
  const openPortfolio = useUiStore((s) => s.openPortfolio);
  const floatingDeltas = useUiStore((s) => s.floatingDeltas);
  const reducedMotion = useUiStore((s) => s.settings.reducedMotion);

  const prevWorthRef = useRef<Record<string, number>>({});
  const matchSignatureRef = useRef<string>('');
  const [deltas, setDeltas] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!gameState) return;
    const sig = `${gameState.map}:${gameState.config.seed}:${gameState.players.length}`;
    if (
      matchSignatureRef.current !== sig ||
      (gameState.turn.round === 1 && gameState.turn.turnNumber <= 1 && gameState.log.length <= 1)
    ) {
      matchSignatureRef.current = sig;
      prevWorthRef.current = {};
      setDeltas({});
    }
    const nextDeltas: Record<string, number> = {};
    let changed = false;
    for (const p of gameState.players) {
      const w = getNetWorth(gameState, p.id);
      const prev = prevWorthRef.current[p.id];
      if (prev !== undefined && prev !== w) {
        nextDeltas[p.id] = w - prev;
        changed = true;
      }
      prevWorthRef.current[p.id] = w;
    }
    if (changed) {
      setDeltas((cur) => ({ ...cur, ...nextDeltas }));
    }
  }, [gameState]);

  if (!gameState) return null;
  const map = getMapById(gameState.map);

  const ranked = [...gameState.players]
    .map((p) => ({
      player: p,
      worth: getNetWorth(gameState, p.id),
      ownedCount: getPlayerOwnedTiles(gameState, p.id).length,
    }))
    .sort((a, b) => {
      if (a.player.bankrupt !== b.player.bankrupt) return a.player.bankrupt ? 1 : -1;
      if (b.worth !== a.worth) return b.worth - a.worth;
      return a.player.index - b.player.index;
    });

  if (compact) {
    return (
      <div className="flex w-full gap-2 overflow-x-auto pb-1 kmit-scroll">
        {ranked.map(({ player, ownedCount }) => {
          const isTurn = gameState.turn.player === player.id && !player.bankrupt;
          const isYou = Boolean(room && slotId === player.id);
          return (
            <button
              key={player.id}
              type="button"
              onClick={() => openPortfolio(player.id)}
              className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-left transition-all ${
                isTurn
                  ? 'border-amber-400 bg-white shadow-sm ring-1 ring-amber-300/60'
                  : 'border-stone-200/80 bg-white/80'
              } ${player.bankrupt ? 'opacity-50' : ''}`}
            >
              <span
                className="flex h-6 w-6 items-center justify-center rounded-full text-white shadow-2xs"
                style={{ backgroundColor: player.color }}
              >
                <TokenIcon token={player.token} className="h-3.5 w-3.5" />
              </span>
              <div className="leading-tight">
                <div className="flex items-center gap-1 text-[11px] font-bold text-stone-900">
                  <span className="max-w-[80px] truncate">{player.name}</span>
                  {isYou && <span className="text-[9px] text-emerald-700 font-extrabold">YOU</span>}
                </div>
                <div className="text-[10px] font-semibold text-stone-500 tabular-nums">
                  {player.bankrupt ? 'Bankrupt' : `${map.currency}${player.cash} · ${ownedCount}p`}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <aside
      aria-label={t('leaderboard.title')}
      className="hud-panel flex flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-xs"
    >
      <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-600">
          <Crown className="h-3.5 w-3.5 text-amber-500" />
          <span>{t('leaderboard.title')}</span>
        </div>
        <span className="text-[11px] font-medium text-stone-400 tabular-nums">
          {gameState.players.filter((p) => !p.bankrupt).length}/{gameState.players.length}
        </span>
      </div>

      <div className="flex max-h-[38vh] flex-col divide-y divide-stone-100 overflow-y-auto kmit-scroll">
        {ranked.map(({ player, worth, ownedCount }, rankIdx) => {
          const isTurn = gameState.turn.player === player.id && !player.bankrupt;
          const isYou = Boolean(room && slotId === player.id);
          const worthDelta = deltas[player.id] ?? 0;
          const activeFloat = floatingDeltas.filter((d) => d.playerId === player.id).slice(-1)[0];

          return (
            <button
              key={player.id}
              type="button"
              onClick={() => openPortfolio(player.id)}
              className={`relative flex w-full flex-col gap-0.5 px-3.5 py-2.5 text-left transition-colors hover:bg-stone-50 ${
                isTurn ? 'bg-amber-50/75 ring-1 ring-inset ring-amber-300/80' : ''
              } ${player.bankrupt ? 'opacity-50' : ''}`}
              title={`Inspect ${player.name}'s portfolio`}
            >
              {isTurn && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-1.5 left-0 w-1 rounded-r-full"
                  style={{ backgroundColor: player.color }}
                />
              )}

              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="w-4 text-[11px] font-bold text-stone-400 tabular-nums">
                    #{rankIdx + 1}
                  </span>
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white shadow-2xs ${
                      isTurn ? 'ring-2 ring-amber-400 ring-offset-1' : ''
                    }`}
                    style={{ backgroundColor: player.color }}
                  >
                    <TokenIcon token={player.token} className="h-3.5 w-3.5" />
                  </span>
                  <span className="truncate text-xs font-bold text-stone-900">
                    {player.name}
                  </span>
                  {isYou && (
                    <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-800">
                      YOU
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {isTurn && (
                    <span
                      className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-amber-800"
                      title="Current turn"
                    >
                      <Crown className="h-2.5 w-2.5 text-amber-600" />
                      <span>Turn</span>
                    </span>
                  )}
                  {player.kind === 'bot' && (
                    <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-stone-500">
                      Bot
                    </span>
                  )}
                  {player.takenOverByBot && (
                    <span
                      className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-800"
                      title={t('hud.botTakeover')}
                    >
                      Auto
                    </span>
                  )}
                  {player.jail.in && !player.bankrupt && (
                    <Lock className="h-3 w-3 text-amber-600" aria-label={t('leaderboard.jailed')} />
                  )}
                  {player.bankrupt && (
                    <Skull className="h-3 w-3 text-rose-500" aria-label={t('leaderboard.bankrupt')} />
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pl-6 text-[11px]">
                <span className="font-bold text-stone-900">
                  {player.bankrupt ? (
                    <span className="text-rose-600">{t('leaderboard.bankrupt')}</span>
                  ) : (
                    <AnimatedNumber value={worth} currency={map.currency} reduced={reducedMotion} />
                  )}
                </span>
                {!player.bankrupt && (
                  <div className="flex items-center gap-2 text-stone-500 tabular-nums">
                    <span title="Liquid cash">
                      {map.currency}
                      {player.cash.toLocaleString()}
                    </span>
                    <span title="Owned properties">{ownedCount}p</span>
                    {worthDelta !== 0 && (
                      <span
                        className={`flex items-center ${
                          worthDelta > 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {worthDelta > 0 ? (
                          <TrendingUp className="h-3 w-3" />
                        ) : (
                          <TrendingDown className="h-3 w-3" />
                        )}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {activeFloat && (
                <div
                  className={`pointer-events-none absolute right-3 top-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums shadow-xs ${
                    activeFloat.amount >= 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {activeFloat.label}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </aside>
  );
}
