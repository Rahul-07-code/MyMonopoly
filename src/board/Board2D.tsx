import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  Check,
  Clock,
  Dices,
  FastForward,
  Flame,
  Gift,
  HelpCircle,
  KeyRound,
  ShoppingBag,
  Sparkles,
  TrainFront,
  UserCheck,
  X,
} from 'lucide-react';
import { JAIL_FINE } from '../data/constants';
import { getMapById } from '../data/maps';
import { canFastTravel, canPayJailFine, getGroupById, getPlayer, isTileFrozen } from '../engine/selectors';
import { KMIT_MAP_ID } from '../kmit/kmitTheme';
import { IPL_MAP_ID } from '../ipl/iplTheme';
import { getMapTheme, preloadMapThemeAssets } from '../mapThemes';
import { audioEngine } from '../services/audio';
import { t } from '../services/strings';
import { useGameStore } from '../store/gameStore';
import { useRoomStore } from '../store/roomStore';
import { useUiStore } from '../store/uiStore';
import { BoardTile2D } from './BoardTile2D';
import { Dice2D } from './Dice2D';
import { TokenIcon } from './TokenIcon';
import { getTileGridPlacement, getTokenPercentPosition } from './board2dMath';

let pFadeSeq = 1;

interface Board2DProps {
  secondsLeft?: number | null;
}

export function Board2D({ secondsLeft = null }: Board2DProps) {
  const gameState = useGameStore((s) => s.gameState);
  const diceAnim = useGameStore((s) => s.diceAnim);
  const moveAnim = useGameStore((s) => s.moveAnim);
  const animating = useGameStore((s) => s.animating);
  const pendingRollTurn = useGameStore((s) => s.pendingRollTurn);
  const recentRolls = useGameStore((s) => s.recentRolls);
  const confettiBurstId = useGameStore((s) => s.confettiBurstId);
  const dispatch = useGameStore((s) => s.dispatch);
  const skipAnimations = useGameStore((s) => s.skipAnimations);
  const room = useRoomStore((s) => s.room);
  const slotId = useRoomStore((s) => s.slotId);
  const activeReactions = useRoomStore((s) => s.activeReactions);
  const openModal = useUiStore((s) => s.openModal);
  const setSelectedTile = useUiStore((s) => s.setSelectedTile);
  const setHoveredTile = useUiStore((s) => s.setHoveredTile);
  const reducedMotion = useUiStore((s) => s.settings.reducedMotion);

  const [animStepIdx, setAnimStepIdx] = useState<number>(0);
  const [isResizing, setIsResizing] = useState<boolean>(false);
  const [fadingIds, setFadingIds] = useState<Record<string, number>>({});
  const rollClickLockRef = useRef<boolean>(false);
  const lastHopRef = useRef<{ animId: number; step: number }>({ animId: -1, step: -1 });
  const prevBankruptRef = useRef<Record<string, boolean>>({});
  const centerLogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    rollClickLockRef.current = false;
  }, [gameState?.turn.turnNumber, gameState?.turn.phase, gameState?.turn.doubles]);

  useEffect(() => {
    const el = centerLogRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [gameState?.log.length]);

  // Snap animations cleanly if tab goes hidden or returns stale, and suppress CSS lag on window resize
  useEffect(() => {
    let resizeTimer: number | null = null;
    const onResize = () => {
      setIsResizing(true);
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => setIsResizing(false), 140);
    };
    const onVisibility = () => {
      if (document.hidden && (useGameStore.getState().diceAnim || useGameStore.getState().moveAnim)) {
        skipAnimations();
      }
    };
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
    };
  }, [skipAnimations]);

  // Short fade-out tracking when a player goes bankrupt or leaves
  useEffect(() => {
    if (!gameState) return;
    const newlyGone: string[] = [];
    const nextMap: Record<string, boolean> = {};
    for (const p of gameState.players) {
      nextMap[p.id] = p.bankrupt;
      if (p.bankrupt && prevBankruptRef.current[p.id] === false) {
        newlyGone.push(p.id);
      }
    }
    prevBankruptRef.current = nextMap;
    if (newlyGone.length === 0) return;

    setFadingIds((prev) => {
      const updated = { ...prev };
      for (const id of newlyGone) updated[id] = pFadeSeq++;
      return updated;
    });
    const timer = window.setTimeout(() => {
      setFadingIds((prev) => {
        const updated = { ...prev };
        for (const id of newlyGone) delete updated[id];
        return updated;
      });
    }, 420);
    return () => window.clearTimeout(timer);
  }, [gameState?.players]);

  useEffect(() => {
    if (!moveAnim) {
      setAnimStepIdx(0);
      return;
    }
    if (reducedMotion || moveAnim.path.length <= 1) {
      setAnimStepIdx(Math.max(0, moveAnim.path.length - 1));
      return;
    }
    setAnimStepIdx(0);

    let rafId = 0;
    const tick = () => {
      const elapsed = performance.now() - moveAnim.startedAt;
      const idx = Math.min(
        moveAnim.path.length - 1,
        Math.floor(elapsed / Math.max(30, moveAnim.stepDurationMs))
      );
      setAnimStepIdx(idx);
      if (
        !moveAnim.teleport &&
        (lastHopRef.current.animId !== moveAnim.id || lastHopRef.current.step !== idx)
      ) {
        lastHopRef.current = { animId: moveAnim.id, step: idx };
        audioEngine.play('hop', idx);
      }
      if (idx < moveAnim.path.length - 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);

    return () => window.cancelAnimationFrame(rafId);
  }, [moveAnim, reducedMotion]);

  const map = gameState ? getMapById(gameState.map) : null;
  const mapTheme = map ? getMapTheme(map.id) : null;

  useEffect(() => {
    if (map) preloadMapThemeAssets(map.id);
  }, [map?.id]);

  const placements = useMemo(() => {
    if (!map) return [];
    return map.tiles.map((tile) => ({
      tile,
      ...getTileGridPlacement(tile.index, map),
    }));
  }, [map]);

  if (!gameState || !map) return null;

  const { layoutConfig } = map;
  const n = map.sideInteriorCount;
  const gridTrack = `${layoutConfig.cornerRatio}fr repeat(${n}, ${layoutConfig.edgeTileRatio}fr) ${layoutConfig.cornerRatio}fr`;
  const activePlayer = getPlayer(gameState, gameState.turn.player);
  const activePos =
    moveAnim && moveAnim.playerId === activePlayer?.id
      ? moveAnim.path[Math.min(animStepIdx, moveAnim.path.length - 1)]
      : activePlayer?.position;

  const visiblePlayers = gameState.players.filter((p) => !p.bankrupt || Boolean(fadingIds[p.id]));
  const renderedPositions = visiblePlayers.map((p) => {
    const pos =
      moveAnim && moveAnim.playerId === p.id
        ? moveAnim.path[Math.min(animStepIdx, moveAnim.path.length - 1)]
        : p.position;
    return { player: p, pos, fading: p.bankrupt };
  });

  const occupantBuckets = new Map<string, string[]>();
  for (const item of renderedPositions) {
    const isJailTile = map.tiles[item.pos]?.kind === 'jail';
    const key = isJailTile ? `${item.pos}:${item.player.jail.in ? 'in' : 'vis'}` : `${item.pos}`;
    const list = occupantBuckets.get(key) ?? [];
    list.push(item.player.id);
    occupantBuckets.set(key, list);
  }

  const displayedDice = diceAnim ? diceAnim.dice : gameState.turn.lastRoll;

  const phaseHint =
    gameState.turn.phase === 'AWAIT_ROLL'
      ? 'Ready to roll'
      : gameState.turn.phase === 'AWAIT_BUY_DECISION'
        ? `Buy ${map.tiles[activePlayer?.position ?? 0]?.name ?? 'property'}?`
        : gameState.turn.phase === 'AUCTION'
          ? 'Live auction in progress'
          : gameState.turn.phase === 'TRADE_RESPONSE'
            ? 'Reviewing trade offer'
            : gameState.turn.phase === 'DEBT'
              ? 'Resolving debt'
              : gameState.turn.phase === 'GAME_OVER'
                ? 'Match finished'
                : 'Manage properties or end turn';

  // Isolated per-map CSS custom properties + strict square locking via Center Stage size container
  const boardCssVars = {
    '--tile-font-scale': String(layoutConfig.tileFontScale),
    '--corner-ratio': String(layoutConfig.cornerRatio),
    '--edge-ratio': String(layoutConfig.edgeTileRatio),
    '--board-padding': `${layoutConfig.boardPaddingPx}px`,
    '--tile-band-pct': `${layoutConfig.colorBandPct}%`,
    containerType: 'inline-size',
    width: 'min(100cqw, 100cqh)',
    height: 'min(100cqw, 100cqh)',
    backgroundColor: layoutConfig.boardTheme.frameBg,
    borderColor: layoutConfig.boardTheme.borderColor,
    padding: `${layoutConfig.boardPaddingPx}px`,
  } as CSSProperties;

  return (
    <div
      data-map-id={map.id}
      style={boardCssVars}
      className="relative aspect-square shrink-0 max-h-full max-w-full overflow-hidden select-none rounded-2xl border shadow-[0_14px_44px_rgba(24,24,27,0.09)]"
    >
      {/* 2D Square CSS Grid driven by this map's layoutConfig */}
      <div
        className="grid h-full w-full overflow-hidden rounded-xl border"
        style={{
          gridTemplateColumns: gridTrack,
          gridTemplateRows: gridTrack,
          backgroundColor: layoutConfig.boardTheme.boardBg,
          borderColor: layoutConfig.boardTheme.borderColor,
        }}
      >
        {placements.map(({ tile, row, col, side, isCorner }) => {
          const owned = gameState.tiles[tile.index];
          const owner = owned?.owner ? getPlayer(gameState, owned.owner) : undefined;
          const group = tile.group ? getGroupById(map, tile.group) : undefined;
          const frozen = Boolean(isTileFrozen(gameState, tile.index));

          return (
            <BoardTile2D
              key={tile.index}
              tile={tile}
              map={map}
              salary={gameState.config.houseRules.salary}
              owned={owned}
              owner={owner}
              group={group}
              side={side}
              isCorner={isCorner}
              row={row}
              col={col}
              isActiveLanding={activePos === tile.index}
              isFrozen={frozen}
              onSelect={setSelectedTile}
              onHover={setHoveredTile}
            />
          );
        })}

        {/* Center Board Surface: absolutely locked inside grid span so inner events/logs NEVER stretch board */}
        <div
          style={{
            gridRow: `2 / span ${n}`,
            gridColumn: `2 / span ${n}`,
            background: layoutConfig.boardTheme.centerBg,
          }}
          className="relative min-h-0 min-w-0 overflow-hidden"
        >
          <div className="absolute inset-0 flex min-h-0 min-w-0 flex-col items-center justify-between gap-1.5 overflow-hidden p-[3%] text-center">
          {mapTheme && (
            <>
              <img
                src={mapTheme.backgroundPath}
                alt={`${map.name} scenic theme`}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.22] saturate-110"
              />
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background: `radial-gradient(circle at 50% 42%, ${mapTheme.backdropTint} 0%, ${mapTheme.backdropTint} 72%, rgba(255,255,255,0.88) 100%)`,
                }}
              />
            </>
          )}

          {/* Top Center: Map Emblem + Jackpot + Compact Card Decks */}
          {confettiBurstId > 0 && !reducedMotion && (
            <div
              key={confettiBurstId}
              data-testid="confetti-burst"
              className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center gap-2 text-base animate-bounce opacity-90"
              aria-hidden="true"
            >
              <span>🎊</span>
              <span>✨</span>
              <span>🎉</span>
            </div>
          )}
          <div className="relative z-10 flex w-full flex-wrap items-center justify-center gap-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-stone-300/80 bg-white/95 px-2.5 py-0.5 text-[10px] sm:text-xs font-bold uppercase tracking-wider text-stone-800 shadow-2xs">
              <span>{map.name}</span>
              <span className="text-stone-400">·</span>
              <span style={{ color: layoutConfig.boardTheme.accentColor }}>R{gameState.turn.round}</span>
            </div>

            {gameState.config.houseRules.freeParkingJackpot && (
              <div className="inline-flex items-center gap-1 rounded-full bg-emerald-100/95 px-2.5 py-0.5 text-[10px] sm:text-xs font-bold text-emerald-800 tabular-nums shadow-2xs">
                <Sparkles className="h-3 w-3" />
                <span>
                  Jackpot {map.currency}
                  {gameState.pool.toLocaleString()}
                </span>
              </div>
            )}

            <div className="hidden sm:inline-flex items-center gap-1 rounded-full border border-amber-300/80 bg-amber-50/95 px-2 py-0.5 text-[10px] font-bold text-amber-900 shadow-2xs">
              <HelpCircle className="h-3 w-3 text-amber-600" />
              <span>{map.chanceDeckName}</span>
            </div>
            {map.decks.includes('chest') && (
              <div className="hidden sm:inline-flex items-center gap-1 rounded-full border border-sky-300/80 bg-sky-50/95 px-2 py-0.5 text-[10px] font-bold text-sky-900 shadow-2xs">
                <Gift className="h-3 w-3 text-sky-600" />
                <span>{map.chestDeckName}</span>
              </div>
            )}

            {/* Active Round Modifiers live inside locked Center Hub so sidebar height never jumps */}
            {gameState.map === KMIT_MAP_ID && gameState.kmitChaos?.rentMultiplier && (
              <div className="inline-flex items-center gap-1 rounded-full bg-violet-100/95 px-2 py-0.5 text-[10px] font-bold text-violet-900 shadow-2xs">
                <Flame className="h-2.5 w-2.5 text-violet-600" />
                <span>
                  {gameState.kmitChaos.rentMultiplier.label} ×{gameState.kmitChaos.rentMultiplier.factor} ({gameState.kmitChaos.rentMultiplier.roundsLeft}r)
                </span>
              </div>
            )}
            {gameState.map === IPL_MAP_ID && gameState.iplState?.matchdayBanner && (
              <div className="inline-flex items-center gap-1 rounded-full bg-amber-100/95 px-2 py-0.5 text-[10px] font-bold text-amber-900 shadow-2xs">
                <Sparkles className="h-2.5 w-2.5 text-amber-600" />
                <span>
                  {gameState.iplState.matchdayBanner.label} ×{gameState.iplState.matchdayBanner.multiplier} ({gameState.iplState.matchdayBanner.roundsLeft}r)
                </span>
              </div>
            )}
            {gameState.modifiers.slice(0, 2).map((mod) => {
              if (mod.kind === 'startup_boom') {
                const g = getGroupById(map, mod.groupId);
                return (
                  <div
                    key={mod.id}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-100/95 px-2 py-0.5 text-[10px] font-bold text-emerald-900 shadow-2xs"
                  >
                    <Sparkles className="h-2.5 w-2.5" />
                    <span>Boom: {g?.name ?? mod.groupId} ({mod.roundsLeft}r)</span>
                  </div>
                );
              }
              if (mod.kind === 'monsoon_tax') {
                return (
                  <div
                    key={mod.id}
                    className="inline-flex items-center gap-1 rounded-full bg-sky-100/95 px-2 py-0.5 text-[10px] font-bold text-sky-900 shadow-2xs"
                  >
                    <Flame className="h-2.5 w-2.5" />
                    <span>Monsoon Tax ({mod.roundsLeft}r)</span>
                  </div>
                );
              }
              if (mod.kind === 'peak_season') {
                const g = getGroupById(map, mod.groupId);
                return (
                  <div
                    key={mod.id}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-100/95 px-2 py-0.5 text-[10px] font-bold text-amber-900 shadow-2xs"
                  >
                    <Sparkles className="h-2.5 w-2.5" />
                    <span>Peak: {g?.name ?? mod.groupId} ({mod.roundsLeft}r)</span>
                  </div>
                );
              }
              return null;
            })}
          </div>

          {/* Upper-Center: Prominent 2D/3D Dice + Turn Status + Contextual Main Action */}
          <div className="relative z-10 flex w-full max-w-[92%] flex-col items-center gap-2">
            <Dice2D
              dice={displayedDice}
              rolling={Boolean(diceAnim)}
              rollId={diceAnim?.id ?? 0}
              durationMs={diceAnim?.durationMs ?? 960}
              doublesCount={gameState.turn.doubles}
              reducedMotion={reducedMotion}
            />

            {activePlayer && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-stone-200/90 bg-white/95 px-3 py-1 shadow-xs">
                <span
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-white ring-1 ring-black/15"
                  style={{ backgroundColor: activePlayer.color }}
                >
                  <TokenIcon token={activePlayer.token} className="h-2.5 w-2.5" />
                </span>
                <span className="text-xs font-bold text-stone-900">
                  {activePlayer.name}
                </span>
                <span className="text-[11px] font-medium text-stone-600">
                  {gameState.turn.phase === 'GAME_OVER' ? '· Match over' : 'is playing…'}
                </span>
                <span className="hidden sm:inline text-[11px] text-stone-400">·</span>
                <span className="hidden sm:inline text-[11px] font-semibold text-stone-700">
                  {phaseHint}
                </span>
                {secondsLeft !== null && (
                  <span
                    className={`ml-0.5 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                      secondsLeft <= 10 ? 'bg-rose-100 text-rose-700' : 'bg-stone-100 text-stone-700'
                    }`}
                  >
                    <Clock className="h-2.5 w-2.5" />
                    {secondsLeft}s
                  </span>
                )}
              </div>
            )}

            {activePlayer && (recentRolls[activePlayer.id]?.length ?? 0) > 0 && (
              <div
                data-testid="dice-history-chip"
                className="inline-flex items-center gap-1 rounded-full border border-stone-200/80 bg-white/85 px-2.5 py-0.5 text-[10px] font-semibold text-stone-500 tabular-nums"
                title={`Last rolls for ${activePlayer.name}`}
              >
                <span>Recent:</span>
                <span className="font-bold text-stone-800">
                  {recentRolls[activePlayer.id].join(' · ')}
                </span>
              </div>
            )}

            {/* Main Contextual Action Row right below status */}
            {(() => {
              const isOnline = Boolean(room);
              const myPlayer = isOnline && slotId ? getPlayer(gameState, slotId) : null;
              const isMySeatTurn = !isOnline || activePlayer?.id === slotId;
              const isHumanControlled = Boolean(
                activePlayer &&
                  activePlayer.kind === 'human' &&
                  !activePlayer.takenOverByBot &&
                  isMySeatTurn
              );
              const takenOverHumans = isOnline
                ? myPlayer && myPlayer.takenOverByBot && !myPlayer.bankrupt
                  ? [myPlayer]
                  : []
                : gameState.players.filter((p) => p.takenOverByBot && !p.bankrupt);

              const phase = gameState.turn.phase;
              const currentTile = activePlayer ? map.tiles[activePlayer.position] : undefined;
              const tilePrice = currentTile?.price ?? 0;
              const rollPending = isOnline && pendingRollTurn === gameState.turn.turnNumber;
              const canRoll =
                isHumanControlled && !animating && !rollPending && phase === 'AWAIT_ROLL';
              const canBuyPhase = isHumanControlled && !animating && phase === 'AWAIT_BUY_DECISION';
              const canAffordBuy = Boolean(canBuyPhase && activePlayer && activePlayer.cash >= tilePrice);
              const canEndTurn = isHumanControlled && !animating && phase === 'POST_ACTION';

              const jailFineOk = Boolean(
                isHumanControlled && !animating && activePlayer && canPayJailFine(gameState, activePlayer.id)
              );
              const goojCard = activePlayer?.cards.find((c) => c.kind === 'gooj');
              const canUseGooj = Boolean(
                isHumanControlled && !animating && activePlayer?.jail.in && phase === 'AWAIT_ROLL' && goojCard
              );
              const fastTravelCheck = activePlayer
                ? canFastTravel(gameState, activePlayer.id)
                : { ok: false };
              const showFastTravel = Boolean(isHumanControlled && !animating && fastTravelCheck.ok);

              return (
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {takenOverHumans.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => dispatch({ type: 'TAKE_BACK_CONTROL', playerId: p.id })}
                      className="flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900 shadow-xs hover:bg-amber-100"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>{t('hud.takeControl')} ({p.name})</span>
                    </button>
                  ))}

                  {animating && (
                    <button
                      type="button"
                      onClick={skipAnimations}
                      className="flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white/95 px-3 py-1.5 text-xs font-bold text-stone-800 shadow-xs hover:bg-stone-100"
                    >
                      <FastForward className="h-3.5 w-3.5 text-amber-600" />
                      <span>{t('hud.skipAnim')}</span>
                    </button>
                  )}

                  {!isMySeatTurn && activePlayer && phase !== 'GAME_OVER' && !animating && (
                    <div
                      data-testid="center-waiting-status"
                      className="rounded-xl border border-stone-200/90 bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-stone-600 shadow-2xs"
                    >
                      Waiting for <strong className="text-stone-900">{activePlayer.name}</strong>…
                    </div>
                  )}

                  {phase === 'AWAIT_ROLL' && isMySeatTurn && (
                    <>
                      <button
                        type="button"
                        data-action="roll"
                        data-testid="center-roll-btn"
                        disabled={!canRoll}
                        onClick={() => {
                          if (!canRoll || rollClickLockRef.current) return;
                          rollClickLockRef.current = true;
                          dispatch({ type: 'ROLL' });
                        }}
                        className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold shadow-md transition-all ${
                          canRoll
                            ? 'bg-stone-900 text-white hover:bg-stone-800 active:scale-[0.98]'
                            : 'cursor-not-allowed bg-stone-200 text-stone-500 shadow-none'
                        }`}
                      >
                        <Dices className="h-4 w-4 text-emerald-400" />
                        <span>{diceAnim || rollPending ? 'Rolling…' : 'Roll Dice'}</span>
                      </button>

                      {activePlayer?.jail.in && (
                        <>
                          <button
                            type="button"
                            disabled={!jailFineOk}
                            onClick={() => dispatch({ type: 'PAY_JAIL' })}
                            className={`flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                              jailFineOk
                                ? 'bg-sky-600 text-white hover:bg-sky-500 shadow-xs'
                                : 'cursor-not-allowed bg-stone-100 text-stone-400'
                            }`}
                          >
                            <span>{t('action.payJail', { fine: `${map.currency}${JAIL_FINE}` })}</span>
                          </button>

                          {goojCard && (
                            <button
                              type="button"
                              disabled={!canUseGooj}
                              onClick={() => dispatch({ type: 'USE_CARD', cardId: goojCard.id })}
                              className={`flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                                canUseGooj
                                  ? 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-xs'
                                  : 'cursor-not-allowed bg-stone-100 text-stone-400'
                              }`}
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              <span>{t('action.useCard')}</span>
                            </button>
                          )}
                        </>
                      )}
                    </>
                  )}

                  {phase === 'AWAIT_BUY_DECISION' && currentTile && isMySeatTurn && (
                    <>
                      <button
                        type="button"
                        data-action="buy"
                        disabled={!canAffordBuy}
                        onClick={() => dispatch({ type: 'BUY' })}
                        className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold shadow-sm ${
                          canAffordBuy
                            ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                            : 'cursor-not-allowed bg-stone-200 text-stone-500'
                        }`}
                      >
                        <ShoppingBag className="h-4 w-4" />
                        <span>{t('action.buy', { price: `${map.currency}${tilePrice}` })}</span>
                      </button>

                      <button
                        type="button"
                        data-action="decline"
                        disabled={!canBuyPhase}
                        onClick={() => dispatch({ type: 'DECLINE' })}
                        className={`flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold ${
                          canBuyPhase
                            ? 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50 shadow-2xs'
                            : 'cursor-not-allowed bg-stone-100 text-stone-400'
                        }`}
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>{gameState.config.houseRules.auctions ? 'Auction' : t('action.decline')}</span>
                      </button>
                    </>
                  )}

                  {phase === 'POST_ACTION' && isMySeatTurn && (
                    <button
                      type="button"
                      data-action="end-turn"
                      disabled={!canEndTurn}
                      onClick={() => dispatch({ type: 'END_TURN' })}
                      className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold shadow-sm ${
                        canEndTurn
                          ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                          : 'cursor-not-allowed bg-stone-200 text-stone-500'
                      }`}
                    >
                      <Check className="h-4 w-4" />
                      <span>{t('action.endTurn')}</span>
                    </button>
                  )}

                  {showFastTravel && (
                    <button
                      type="button"
                      onClick={() => openModal('fastTravel')}
                      className="flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-500 shadow-xs"
                    >
                      <TrainFront className="h-3.5 w-3.5" />
                      <span>{t('action.fastTravel')}</span>
                    </button>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Lower-Center: Compact Centered Auto-Scrolling Game Log */}
          <div
            data-testid="activity-log-panel"
            className="relative z-10 flex w-full max-w-[92%] min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-stone-200/80 bg-white/88 shadow-2xs backdrop-blur-2xs"
          >
            <div
              ref={centerLogRef}
              className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-2 text-left text-[11px] kmit-scroll"
            >
              {(() => {
                const visibleLog = gameState.log.slice(-30);
                const len = visibleLog.length;
                if (len === 0) {
                  return (
                    <p className="py-2 text-center text-[11px] text-stone-400">
                      Waiting for first roll…
                    </p>
                  );
                }
                return visibleLog.map((entry, idx) => {
                  const distFromEnd = len - 1 - idx;
                  const fadeClass =
                    distFromEnd <= 2
                      ? 'opacity-100'
                      : distFromEnd <= 5
                        ? 'opacity-80'
                        : 'opacity-55 hover:opacity-100 transition-opacity';
                  const actor = getPlayer(gameState, entry.from) ?? getPlayer(gameState, entry.to);
                  return (
                    <div
                      key={entry.id}
                      data-testid="activity-log-entry"
                      className={`flex items-baseline gap-1.5 leading-snug ${fadeClass}`}
                    >
                      {actor && (
                        <span
                          className="h-1.5 w-1.5 shrink-0 translate-y-[-1px] rounded-full ring-1 ring-black/15"
                          style={{ backgroundColor: actor.color }}
                        />
                      )}
                      <span className="shrink-0 text-[10px] font-semibold text-stone-400 tabular-nums">
                        R{entry.round}
                      </span>
                      <span className="min-w-0 text-stone-700">{entry.message}</span>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
          </div>
        </div>
      </div>

      {/* Animated Player Tokens Overlay */}
      <div
        className="pointer-events-none absolute"
        style={{ inset: `${layoutConfig.boardPaddingPx}px` }}
      >
        {renderedPositions.map(({ player, pos, fading }) => {
          const isJailTile = map.tiles[pos]?.kind === 'jail';
          const bucketKey = isJailTile ? `${pos}:${player.jail.in ? 'in' : 'vis'}` : `${pos}`;
          const bucket = occupantBuckets.get(bucketKey) ?? [player.id];
          const slotIndex = Math.max(0, bucket.indexOf(player.id));

          const { leftPct, topPct } = getTokenPercentPosition(
            pos,
            slotIndex,
            bucket.length,
            player.jail.in,
            isJailTile,
            map
          );

          const isTurn = gameState.turn.player === player.id;
          const isMoving = moveAnim?.playerId === player.id;
          const isTeleporting = Boolean(isMoving && moveAnim?.teleport);
          const passedGoCue = Boolean(isMoving && moveAnim?.passedStart && pos === 0);

          return (
            <div
              key={player.id}
              data-testid={`token-${player.id}`}
              data-position={pos}
              title={`${player.name} (${map.currency}${player.cash})`}
              style={{
                left: `${leftPct}%`,
                top: `${topPct}%`,
                transitionProperty: reducedMotion || isResizing ? 'none' : 'left, top, transform, opacity',
                transitionDuration:
                  reducedMotion || isResizing
                    ? '0ms'
                    : isTeleporting
                      ? '300ms'
                      : isMoving
                        ? `${Math.max(45, moveAnim!.stepDurationMs - 15)}ms`
                        : '220ms',
                transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 ${
                fading
                  ? 'z-0 scale-50 opacity-0'
                  : isTeleporting
                    ? 'z-30 scale-125 -translate-y-2'
                    : isTurn
                      ? 'z-20 scale-110'
                      : 'z-10'
              }`}
            >
              {passedGoCue && (
                <span className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] font-black text-white shadow-sm">
                  +{map.currency}{gameState.config.houseRules.salary}
                </span>
              )}
              {!reducedMotion &&
                activeReactions
                  .filter((r) => r.playerId === player.id)
                  .slice(-1)
                  .map((r) => (
                    <span
                      key={r.id}
                      data-testid="token-reaction"
                      className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 animate-bounce text-base drop-shadow-sm"
                    >
                      {r.emoji}
                    </span>
                  ))}
              <div
                className={`relative flex h-[2.8cqw] w-[2.8cqw] min-h-[18px] min-w-[18px] max-h-[26px] max-w-[26px] items-center justify-center rounded-full border-2 border-white text-white shadow-md ${
                  isTurn ? 'ring-2 ring-amber-400 ring-offset-1 ring-offset-white/70' : ''
                }`}
                style={{ backgroundColor: player.color }}
              >
                <TokenIcon token={player.token} className="h-[1.5cqw] w-[1.5cqw] min-h-[10px] min-w-[10px] drop-shadow-xs" />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
