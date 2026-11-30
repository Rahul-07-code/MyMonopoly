import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Dices, Gift, HelpCircle, Sparkles } from 'lucide-react';
import { getMapById } from '../data/maps';
import { getGroupById, getPlayer, isTileFrozen } from '../engine/selectors';
import { getMapTheme, preloadMapThemeAssets } from '../mapThemes';
import { audioEngine } from '../services/audio';
import { useGameStore } from '../store/gameStore';
import { useRoomStore } from '../store/roomStore';
import { useUiStore } from '../store/uiStore';
import { BoardTile2D } from './BoardTile2D';
import { Dice2D } from './Dice2D';
import { TokenIcon } from './TokenIcon';
import { getTileGridPlacement, getTokenPercentPosition } from './board2dMath';

let pFadeSeq = 1;

export function Board2D() {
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
  const setSelectedTile = useUiStore((s) => s.setSelectedTile);
  const setHoveredTile = useUiStore((s) => s.setHoveredTile);
  const reducedMotion = useUiStore((s) => s.settings.reducedMotion);

  const [animStepIdx, setAnimStepIdx] = useState<number>(0);
  const [isResizing, setIsResizing] = useState<boolean>(false);
  const [fadingIds, setFadingIds] = useState<Record<string, number>>({});
  const rollClickLockRef = useRef<boolean>(false);
  const lastHopRef = useRef<{ animId: number; step: number }>({ animId: -1, step: -1 });
  const prevBankruptRef = useRef<Record<string, boolean>>({});

  useEffect(() => {
    rollClickLockRef.current = false;
  }, [gameState?.turn.turnNumber, gameState?.turn.phase, gameState?.turn.doubles]);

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

  // Isolated per-map CSS custom properties + board theme
  const boardCssVars = {
    '--tile-font-scale': String(layoutConfig.tileFontScale),
    '--corner-ratio': String(layoutConfig.cornerRatio),
    '--edge-ratio': String(layoutConfig.edgeTileRatio),
    '--board-padding': `${layoutConfig.boardPaddingPx}px`,
    '--tile-band-pct': `${layoutConfig.colorBandPct}%`,
    containerType: 'inline-size',
    backgroundColor: layoutConfig.boardTheme.frameBg,
    borderColor: layoutConfig.boardTheme.borderColor,
    padding: `${layoutConfig.boardPaddingPx}px`,
  } as CSSProperties;

  return (
    <div
      data-map-id={map.id}
      style={boardCssVars}
      className="relative aspect-square w-full max-w-[min(96vw,calc(100vh-170px))] lg:w-[min(calc(100vh-124px),calc(100vw-560px))] lg:min-w-[440px] lg:max-w-[920px] select-none rounded-2xl border shadow-[0_14px_44px_rgba(24,24,27,0.09)]"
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

        {/* Center Board Surface with atmospheric map landmark backdrop */}
        <div
          style={{
            gridRow: `2 / span ${n}`,
            gridColumn: `2 / span ${n}`,
            background: layoutConfig.boardTheme.centerBg,
          }}
          className="relative flex flex-col items-center justify-between overflow-hidden p-[4%] text-center"
        >
          {mapTheme && (
            <>
              <img
                src={mapTheme.backgroundPath}
                alt={`${map.name} scenic theme`}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.26] saturate-110"
              />
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background: `radial-gradient(circle at 50% 45%, ${mapTheme.backdropTint} 0%, ${mapTheme.backdropTint} 72%, rgba(255,255,255,0.88) 100%)`,
                }}
              />
            </>
          )}

          {/* Top Center: Map Emblem + Pool */}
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
          <div className="relative z-10 flex flex-col items-center gap-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-stone-300/80 bg-white/95 px-3 py-1 text-[10px] sm:text-xs font-bold uppercase tracking-wider text-stone-800 shadow-2xs">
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
          </div>

          {/* Middle: Active Turn Pill + 2D Dice + Central Roll Dice Control */}
          <div className="relative z-10 flex flex-col items-center gap-2.5">
            {activePlayer && (
              <div className="flex items-center gap-2 rounded-full border border-stone-200 bg-white/95 px-3.5 py-1.5 shadow-sm">
                <span
                  className="h-2.5 w-2.5 rounded-full ring-1 ring-black/15"
                  style={{ backgroundColor: activePlayer.color }}
                />
                <span className="text-xs sm:text-sm font-bold text-stone-900">
                  {activePlayer.name}
                </span>
                <span className="hidden sm:inline text-xs text-stone-400">·</span>
                <span className="hidden sm:inline text-xs font-medium text-stone-600">
                  {phaseHint}
                </span>
              </div>
            )}

            <Dice2D
              dice={displayedDice}
              rolling={Boolean(diceAnim)}
              rollId={diceAnim?.id ?? 0}
              durationMs={diceAnim?.durationMs ?? 960}
              doublesCount={gameState.turn.doubles}
              reducedMotion={reducedMotion}
            />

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

            {(() => {
              const isOnline = Boolean(room);
              const isMySeatTurn = !isOnline || activePlayer?.id === slotId;
              const isHumanControlled = Boolean(
                activePlayer &&
                  activePlayer.kind === 'human' &&
                  !activePlayer.takenOverByBot &&
                  isMySeatTurn
              );
              const rollPending = isOnline && pendingRollTurn === gameState.turn.turnNumber;
              const canRoll =
                isHumanControlled && !animating && !rollPending && gameState.turn.phase === 'AWAIT_ROLL';

              if (gameState.turn.phase === 'AWAIT_ROLL') {
                if (!isMySeatTurn && activePlayer) {
                  return (
                    <div
                      data-testid="center-waiting-status"
                      className="rounded-xl border border-stone-200/90 bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-stone-600 shadow-2xs"
                    >
                      Waiting for <strong className="text-stone-900">{activePlayer.name}</strong>…
                    </div>
                  );
                }
                return (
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
                );
              }
              return null;
            })()}
          </div>

          {/* Bottom Center: Decorative Deck Stacks */}
          <div className="relative z-10 flex items-center justify-center gap-3 sm:gap-5">
            <div className="flex items-center gap-1.5 rounded-xl border border-amber-300/90 bg-amber-50/95 px-2.5 py-1.5 text-[10px] sm:text-xs font-bold text-amber-900 shadow-2xs">
              <HelpCircle className="h-3.5 w-3.5 text-amber-600" />
              <span>{map.chanceDeckName}</span>
            </div>
            {map.decks.includes('chest') && (
              <div className="flex items-center gap-1.5 rounded-xl border border-sky-300/90 bg-sky-50/95 px-2.5 py-1.5 text-[10px] sm:text-xs font-bold text-sky-900 shadow-2xs">
                <Gift className="h-3.5 w-3.5 text-sky-600" />
                <span>{map.chestDeckName}</span>
              </div>
            )}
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
