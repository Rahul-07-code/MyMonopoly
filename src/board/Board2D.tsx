import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Dices, Gift, HelpCircle, Sparkles } from 'lucide-react';
import { getMapById } from '../data/maps';
import { getGroupById, getPlayer, isTileFrozen } from '../engine/selectors';
import { getMapTheme, preloadMapThemeAssets } from '../mapThemes';
import { useGameStore } from '../store/gameStore';
import { useRoomStore } from '../store/roomStore';
import { useUiStore } from '../store/uiStore';
import { BoardTile2D } from './BoardTile2D';
import { Dice2D } from './Dice2D';
import { TokenIcon } from './TokenIcon';
import { getTileGridPlacement, getTokenPercentPosition } from './board2dMath';

export function Board2D() {
  const gameState = useGameStore((s) => s.gameState);
  const diceAnim = useGameStore((s) => s.diceAnim);
  const moveAnim = useGameStore((s) => s.moveAnim);
  const animating = useGameStore((s) => s.animating);
  const dispatch = useGameStore((s) => s.dispatch);
  const room = useRoomStore((s) => s.room);
  const slotId = useRoomStore((s) => s.slotId);
  const setSelectedTile = useUiStore((s) => s.setSelectedTile);
  const setHoveredTile = useUiStore((s) => s.setHoveredTile);
  const reducedMotion = useUiStore((s) => s.settings.reducedMotion);

  const [animStepIdx, setAnimStepIdx] = useState<number>(0);
  const rollClickLockRef = useRef<boolean>(false);

  useEffect(() => {
    rollClickLockRef.current = false;
  }, [gameState?.turn.turnNumber, gameState?.turn.phase, gameState?.turn.doubles]);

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

  const activePlayers = gameState.players.filter((p) => !p.bankrupt);
  const renderedPositions = activePlayers.map((p) => {
    const pos =
      moveAnim && moveAnim.playerId === p.id
        ? moveAnim.path[Math.min(animStepIdx, moveAnim.path.length - 1)]
        : p.position;
    return { player: p, pos };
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

            <Dice2D dice={displayedDice} rolling={Boolean(diceAnim)} />

            {(() => {
              const isOnline = Boolean(room);
              const isMySeatTurn = !isOnline || activePlayer?.id === slotId;
              const isHumanControlled = Boolean(
                activePlayer &&
                  activePlayer.kind === 'human' &&
                  !activePlayer.takenOverByBot &&
                  isMySeatTurn
              );
              const canRoll = isHumanControlled && !animating && gameState.turn.phase === 'AWAIT_ROLL';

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
                    <span>{diceAnim ? 'Rolling…' : 'Roll Dice'}</span>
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
        {renderedPositions.map(({ player, pos }) => {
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

          return (
            <div
              key={player.id}
              data-testid={`token-${player.id}`}
              title={`${player.name} (${map.currency}${player.cash})`}
              style={{
                left: `${leftPct}%`,
                top: `${topPct}%`,
                transitionProperty: reducedMotion ? 'none' : 'left, top, transform',
                transitionDuration: isMoving
                  ? `${Math.max(80, moveAnim.stepDurationMs)}ms`
                  : '240ms',
                transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 ${
                isTurn ? 'z-20 scale-110' : 'z-10'
              }`}
            >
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
