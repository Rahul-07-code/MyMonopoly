import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Check,
  Gavel,
  Home,
  Lock,
  MapPin,
  TrainFront,
  Unlock,
} from 'lucide-react';
import { getMapById } from '../../data/maps';
import { getTierBuildCost } from '../../data/tiers';
import {
  canBuild,
  canFastTravel,
  canMortgage,
  canSell,
  canUnmortgage,
  getGroupById,
  getIslandZoneMultiplier,
  getMortgageValue,
  getNetWorth,
  getPlayer,
  getPlayerOwnedTiles,
  getTileRentLadder,
  getUnmortgageCost,
  isPeakSeason,
  isTileFrozen,
  ownsFullGroup,
} from '../../engine/selectors';
import {
  FALLBACK_IMAGE_PATH,
  getContrastBadgeClasses,
  getContrastTextColor,
  getPropertyVisual,
} from '../../mapThemes';
import { t } from '../../services/strings';
import { useGameStore } from '../../store/gameStore';
import { useRoomStore } from '../../store/roomStore';
import { useUiStore } from '../../store/uiStore';
import { ModalShell } from './ModalShell';

export function PropertyModal() {
  const gameState = useGameStore((s) => s.gameState);
  const animating = useGameStore((s) => useGameStore.getState().animating);
  const dispatch = useGameStore((s) => s.dispatch);
  const room = useRoomStore((s) => s.room);
  const slotId = useRoomStore((s) => s.slotId);
  const activeModal = useUiStore((s) => s.activeModal);
  const selectedTileIndex = useUiStore((s) => s.selectedTileIndex);
  const portfolioPlayerId = useUiStore((s) => s.portfolioPlayerId);
  const setSelectedTile = useUiStore((s) => s.setSelectedTile);
  const closeModal = useUiStore((s) => s.closeModal);

  const lastBuyPromptKeyRef = useRef<string | null>(null);
  const autoOpenedTileRef = useRef<number | null>(null);
  const [imgErrorKey, setImgErrorKey] = useState<string | null>(null);

  const activeTurnPlayer = gameState ? getPlayer(gameState, gameState.turn.player) : undefined;
  const isLocalHumanTurn = Boolean(
    activeTurnPlayer &&
      activeTurnPlayer.kind === 'human' &&
      !activeTurnPlayer.takenOverByBot &&
      (!room || !slotId || activeTurnPlayer.id === slotId)
  );

  // Automatically present the Property Detail Card when landing on an unowned buyable tile
  useEffect(() => {
    if (!gameState) return;
    if (gameState.turn.phase !== 'AWAIT_BUY_DECISION') {
      if (autoOpenedTileRef.current !== null) {
        if (activeModal === 'property' && selectedTileIndex === autoOpenedTileRef.current) {
          closeModal();
        }
        autoOpenedTileRef.current = null;
      }
      return;
    }

    if (animating || !isLocalHumanTurn || !activeTurnPlayer) return;
    const key = `${gameState.turn.round}:${gameState.turn.turnNumber}:${activeTurnPlayer.id}:${activeTurnPlayer.position}`;
    if (lastBuyPromptKeyRef.current === key) return;

    if (activeModal === null) {
      lastBuyPromptKeyRef.current = key;
      autoOpenedTileRef.current = activeTurnPlayer.position;
      setSelectedTile(activeTurnPlayer.position);
    }
  }, [
    gameState?.turn.phase,
    gameState?.turn.round,
    gameState?.turn.turnNumber,
    activeTurnPlayer?.id,
    activeTurnPlayer?.position,
    animating,
    isLocalHumanTurn,
    activeModal,
    selectedTileIndex,
    setSelectedTile,
    closeModal,
  ]);

  useEffect(() => {
    setImgErrorKey(null);
  }, [selectedTileIndex, gameState?.map]);

  if (!gameState) return null;
  const map = getMapById(gameState.map);

  // 1. Single Tile Travel-Inspired Deed Inspector + Contextual Landing Actions
  if (activeModal === 'property' && selectedTileIndex !== null) {
    const tile = map.tiles[selectedTileIndex];
    const owned = gameState.tiles[selectedTileIndex];
    if (!tile) return null;
    const owner = owned?.owner ? getPlayer(gameState, owned.owner) : undefined;
    const group = tile.group ? getGroupById(map, tile.group) : undefined;
    const ladder = getTileRentLadder(map, tile);
    const buildCost = tile.tier ? getTierBuildCost(tile.tier) : 0;
    const frozen = isTileFrozen(gameState, selectedTileIndex);
    const islandMult =
      gameState.map === 'island' && tile.group
        ? getIslandZoneMultiplier(gameState, tile.group)
        : null;
    const visual = getPropertyVisual(map.id, tile);
    const visualKey = `${map.id}:${tile.index}`;
    const imgSrc = imgErrorKey === visualKey ? FALLBACK_IMAGE_PATH : visual.imagePath;

    const groupContrast = group ? getContrastBadgeClasses(group.color) : null;
    const isLandingDecision =
      isLocalHumanTurn &&
      !animating &&
      gameState.turn.phase === 'AWAIT_BUY_DECISION' &&
      activeTurnPlayer?.position === selectedTileIndex &&
      !owned?.owner;
    const canAffordBuy = Boolean(
      isLandingDecision && activeTurnPlayer && tile.price !== undefined && activeTurnPlayer.cash >= tile.price
    );

    const canManageThisOwnedTile = Boolean(
      isLocalHumanTurn &&
        !animating &&
        activeTurnPlayer &&
        owned?.owner === activeTurnPlayer.id &&
        (gameState.turn.phase === 'AWAIT_ROLL' ||
          gameState.turn.phase === 'POST_ACTION' ||
          gameState.turn.phase === 'DEBT')
    );

    const bCheck =
      canManageThisOwnedTile && tile.kind === 'property' && activeTurnPlayer
        ? canBuild(gameState, activeTurnPlayer.id, selectedTileIndex)
        : null;
    const sCheck =
      canManageThisOwnedTile && tile.kind === 'property' && activeTurnPlayer
        ? canSell(gameState, activeTurnPlayer.id, selectedTileIndex)
        : null;
    const mCheck =
      canManageThisOwnedTile && activeTurnPlayer
        ? canMortgage(gameState, activeTurnPlayer.id, selectedTileIndex)
        : null;
    const uCheck =
      canManageThisOwnedTile && activeTurnPlayer
        ? canUnmortgage(gameState, activeTurnPlayer.id, selectedTileIndex)
        : null;

    return (
      <ModalShell
        title={tile.name}
        subtitle={`${visual.locationLabel} · ${tile.kind.toUpperCase()} #${tile.index}`}
        onClose={closeModal}
        maxWidthClass="max-w-lg"
      >
        {/* Prominent Upper Travel Photograph */}
        <div className="relative mb-4 h-48 sm:h-52 w-full overflow-hidden rounded-xl border border-stone-200 bg-stone-100 shadow-xs">
          <img
            src={imgSrc}
            alt={visual.landmarkCaption}
            loading="lazy"
            decoding="async"
            onError={() => setImgErrorKey(visualKey)}
            style={{ objectPosition: visual.objectPosition ?? 'center' }}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-stone-950/20 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3.5 text-white">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-0.5 text-[10px] font-semibold backdrop-blur-xs">
                <MapPin className="h-3 w-3 text-amber-300 shrink-0" />
                <span className="truncate">{visual.locationLabel}</span>
              </div>
              <div className="mt-1 truncate text-xs font-bold text-white drop-shadow-xs">
                {visual.landmarkCaption}
              </div>
            </div>
            {visual.attribution && (
              <span
                className="shrink-0 rounded bg-black/45 px-1.5 py-0.5 text-[9px] text-white/85"
                title={`${visual.attribution.artist} · ${visual.attribution.license}`}
              >
                {visual.attribution.license}
              </span>
            )}
          </div>
        </div>

        {/* Color Group Header with automatic luminance contrast */}
        {group && groupContrast && (
          <div
            className="mb-4 flex items-center justify-between rounded-xl px-4 py-2.5 shadow-xs"
            style={{
              backgroundColor: group.color,
              color: groupContrast.textColor,
            }}
          >
            <span className="text-xs font-extrabold uppercase tracking-wider">{group.name}</span>
            <span
              className="rounded-md px-2 py-0.5 text-[11px] font-bold"
              style={{ backgroundColor: groupContrast.badgeBg }}
            >
              {tile.tier}
            </span>
          </div>
        )}

        {/* Decision Actions When Landing On Unowned Space */}
        {isLandingDecision && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/75 p-3">
            <div className="text-xs">
              <div className="font-bold text-emerald-950">You landed on {tile.name}</div>
              <div className="text-[11px] text-emerald-800">
                {canAffordBuy
                  ? `Available to purchase for ${map.currency}${tile.price}.`
                  : `Need ${map.currency}${tile.price} to buy directly (Auction available).`}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!canAffordBuy}
                onClick={() => {
                  dispatch({ type: 'BUY' });
                  closeModal();
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-xs transition-all ${
                  canAffordBuy
                    ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                    : 'cursor-not-allowed bg-stone-200 text-stone-400'
                }`}
              >
                <Check className="h-3.5 w-3.5" />
                <span>Buy {map.currency}{tile.price}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  dispatch({ type: 'DECLINE' });
                  closeModal();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                <Gavel className="h-3.5 w-3.5 text-amber-600" />
                <span>{gameState.config.houseRules.auctions ? 'Auction' : 'Pass'}</span>
              </button>
            </div>
          </div>
        )}

        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl bg-stone-50 p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">Owner</div>
              <div className="mt-1 flex items-center gap-1.5 font-bold text-stone-900">
                {owner ? (
                  <>
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/15"
                      style={{ backgroundColor: owner.color }}
                    />
                    <span className="truncate">{owner.name}</span>
                  </>
                ) : (
                  <span className="text-emerald-700">Unowned</span>
                )}
              </div>
            </div>
            <div className="rounded-xl bg-stone-50 p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">Price</div>
              <div className="mt-1 font-bold text-stone-900 tabular-nums">
                {tile.price ? `${map.currency}${tile.price}` : '—'}
              </div>
            </div>
            <div className="rounded-xl bg-stone-50 p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">Development</div>
              <div className="mt-1 flex items-center gap-1 font-bold text-stone-900">
                <Home className="h-3.5 w-3.5 text-stone-500" />
                <span>
                  {owned?.mortgaged
                    ? 'Mortgaged'
                    : owned?.level === 5
                      ? map.structureNames.large
                      : owned && owned.level > 0
                        ? `${owned.level} ${owned.level === 1 ? map.structureNames.small : map.structureNames.smallPlural}`
                        : tile.kind === 'property'
                          ? 'Undeveloped'
                          : 'Active'}
                </span>
              </div>
            </div>
          </div>

          {owned?.mortgaged && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 font-semibold text-rose-800">
              Mortgaged — Collects 0 rent until unmortgaged ({map.currency}
              {getUnmortgageCost(tile)}).
            </div>
          )}

          {frozen && (
            <div className="rounded-xl border border-fuchsia-200 bg-fuchsia-50 px-3.5 py-2.5 font-semibold text-fuchsia-800">
              Frozen by Hack ({frozen.roundsLeft} rounds left) — Collects 0 rent.
            </div>
          )}

          {islandMult !== null && tile.group && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-amber-900">
              Zone Crowd Multiplier: <strong className="tabular-nums">×{islandMult.toFixed(2)}</strong>
              {isPeakSeason(gameState, tile.group) ? ' (Peak Season +0.25 active)' : ''}
            </div>
          )}

          {tile.kind === 'property' && ladder.length > 0 && (
            <div className="rounded-xl border border-stone-200 bg-stone-50/60 p-3.5">
              <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-stone-500">
                <span>Rent Schedule</span>
                <span className="tabular-nums">
                  Build: {map.currency}
                  {buildCost}
                </span>
              </div>
              <div className="space-y-1 tabular-nums">
                {[
                  { label: 'Base Rent', lv: 0, val: ladder[0] },
                  { label: `1 ${map.structureNames.small}`, lv: 1, val: ladder[1] },
                  { label: `2 ${map.structureNames.smallPlural}`, lv: 2, val: ladder[2] },
                  { label: `3 ${map.structureNames.smallPlural}`, lv: 3, val: ladder[3] },
                  { label: `4 ${map.structureNames.smallPlural}`, lv: 4, val: ladder[4] },
                  { label: map.structureNames.large, lv: 5, val: ladder[5] },
                ].map((row) => {
                  const isCurrent = owned?.owner && !owned.mortgaged && owned.level === row.lv;
                  return (
                    <div
                      key={row.lv}
                      className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 ${
                        isCurrent ? 'bg-emerald-100 font-bold text-emerald-900' : 'text-stone-700'
                      }`}
                    >
                      <span>{row.label}</span>
                      <span>
                        {map.currency}
                        {row.val}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-2.5 flex items-center justify-between border-t border-stone-200 pt-2.5 text-[11px] text-stone-500 tabular-nums">
                <span>Mortgage Value: {map.currency}{getMortgageValue(tile)}</span>
                <span>Unmortgage: {map.currency}{getUnmortgageCost(tile)}</span>
              </div>
            </div>
          )}

          {tile.kind === 'transport' && (
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-stone-700">
              <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Transit Rent ({tile.flags?.includes('bulletTrain') ? 'Bullet Train ×1.5' : 'Standard'})
              </div>
              <div className="grid grid-cols-2 gap-1.5 tabular-nums">
                {[1, 2, 3, 4].map((n) => {
                  let r = 25 * Math.pow(2, n - 1);
                  if (tile.flags?.includes('bulletTrain')) r = Math.ceil(r * 1.5);
                  if (map.id === 'neotokyo') r = Math.ceil((r * 1.5) / 5) * 5;
                  return (
                    <div key={n} className="flex justify-between rounded-lg bg-white px-2.5 py-1.5 border border-stone-200/70">
                      <span>{n} owned</span>
                      <span className="font-bold text-stone-900">
                        {map.currency}
                        {r}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tile.kind === 'utility' && (
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-stone-700">
              <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-stone-500">Utility Rent</div>
              <p>1 Utility owned: 4× dice roll</p>
              <p>2 Utilities owned: 10× dice roll</p>
            </div>
          )}

          {/* Direct Owner Management Controls inside Property Card */}
          {canManageThisOwnedTile && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-stone-50/90 p-3">
              {bCheck && (
                <button
                  type="button"
                  disabled={!bCheck.ok}
                  onClick={() => dispatch({ type: 'BUILD', tile: selectedTileIndex })}
                  title={bCheck.ok ? `Build upgrade (${map.currency}${bCheck.cost})` : bCheck.reason}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold tabular-nums ${
                    bCheck.ok ? 'bg-emerald-600 text-white hover:bg-emerald-500' : 'cursor-not-allowed bg-stone-200 text-stone-400'
                  }`}
                >
                  <ArrowUp className="h-3 w-3" />
                  <span>Build{bCheck.cost ? ` ${map.currency}${bCheck.cost}` : ''}</span>
                </button>
              )}
              {sCheck && (
                <button
                  type="button"
                  disabled={!sCheck.ok}
                  onClick={() => dispatch({ type: 'SELL', tile: selectedTileIndex })}
                  title={sCheck.ok ? `Sell upgrade (+${map.currency}${sCheck.refund})` : sCheck.reason}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold tabular-nums ${
                    sCheck.ok ? 'bg-amber-600 text-white hover:bg-amber-500' : 'cursor-not-allowed bg-stone-200 text-stone-400'
                  }`}
                >
                  <ArrowDown className="h-3 w-3" />
                  <span>Sell{sCheck.refund ? ` +${map.currency}${sCheck.refund}` : ''}</span>
                </button>
              )}
              {!owned?.mortgaged && mCheck && (
                <button
                  type="button"
                  disabled={!mCheck.ok}
                  onClick={() => dispatch({ type: 'MORTGAGE', tile: selectedTileIndex })}
                  title={mCheck.ok ? `Mortgage (+${map.currency}${mCheck.payout})` : mCheck.reason}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold tabular-nums ${
                    mCheck.ok ? 'bg-stone-800 text-white hover:bg-stone-700' : 'cursor-not-allowed bg-stone-200 text-stone-400'
                  }`}
                >
                  <Lock className="h-3 w-3" />
                  <span>Mortgage +{map.currency}{getMortgageValue(tile)}</span>
                </button>
              )}
              {owned?.mortgaged && uCheck && (
                <button
                  type="button"
                  disabled={!uCheck.ok}
                  onClick={() => dispatch({ type: 'UNMORTGAGE', tile: selectedTileIndex })}
                  title={uCheck.ok ? `Unmortgage (${map.currency}${uCheck.cost})` : uCheck.reason}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold tabular-nums ${
                    uCheck.ok ? 'bg-sky-600 text-white hover:bg-sky-500' : 'cursor-not-allowed bg-stone-200 text-stone-400'
                  }`}
                >
                  <Unlock className="h-3 w-3" />
                  <span>Unmortgage {map.currency}{getUnmortgageCost(tile)}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </ModalShell>
    );
  }

  // 2. Player Portfolio Modal
  if (activeModal === 'portfolio' && portfolioPlayerId) {
    const target = getPlayer(gameState, portfolioPlayerId);
    if (!target) return null;
    const ownedIndices = getPlayerOwnedTiles(gameState, target.id);
    const worth = getNetWorth(gameState, target.id);

    return (
      <ModalShell
        title={target.name}
        subtitle={`${target.kind === 'bot' ? `AI Bot (${target.difficulty})` : 'Human Player'} · Net Worth ${map.currency}${worth.toLocaleString()}`}
        onClose={closeModal}
        maxWidthClass="max-w-lg"
      >
        <div className="grid grid-cols-3 gap-2.5 text-center text-xs tabular-nums">
          <div className="rounded-xl bg-stone-50 p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">Cash</div>
            <div className="mt-1 text-sm font-bold text-stone-900">
              {map.currency}
              {target.cash.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50/70 p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">Rent Collected</div>
            <div className="mt-1 text-sm font-bold text-emerald-800">
              {map.currency}
              {target.stats.rentCollected.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-rose-50/70 p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-rose-700">Rent Paid</div>
            <div className="mt-1 text-sm font-bold text-rose-800">
              {map.currency}
              {target.stats.rentPaid.toLocaleString()}
            </div>
          </div>
        </div>

        <h3 className="mb-2 mt-4 text-xs font-bold uppercase tracking-wider text-stone-500">
          Owned Properties ({ownedIndices.length})
        </h3>
        {ownedIndices.length === 0 ? (
          <p className="rounded-xl bg-stone-50 py-6 text-center text-xs text-stone-400">
            No properties owned.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {ownedIndices.map((idx) => {
              const tile = map.tiles[idx];
              const owned = gameState.tiles[idx];
              const group = tile.group ? getGroupById(map, tile.group) : undefined;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedTile(idx)}
                  className="flex items-center justify-between rounded-xl border border-stone-200 bg-white px-3 py-2 text-left text-xs transition-colors hover:border-stone-300 hover:bg-stone-50"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm"
                      style={{ backgroundColor: group?.color ?? '#78716C' }}
                    />
                    <span className="truncate font-semibold text-stone-800">{tile.name}</span>
                  </div>
                  <span className="ml-2 shrink-0 text-[11px] font-bold text-stone-500">
                    {owned.mortgaged ? 'MTG' : owned.level > 0 ? `Lv ${owned.level}` : '—'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </ModalShell>
    );
  }

  // 3. Map 2 Hub Fast-Travel Modal
  if (activeModal === 'fastTravel') {
    const activePlayer = getPlayer(gameState, gameState.turn.player);
    if (!activePlayer) return null;
    const check = canFastTravel(gameState, activePlayer.id);
    return (
      <ModalShell
        title="Transit Hub Fast-Travel"
        subtitle="Pay ₹50 to travel directly to another Transit Hub before rolling."
        onClose={closeModal}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-2">
          {check.destinations.map((destIdx) => {
            const tile = map.tiles[destIdx];
            return (
              <button
                key={destIdx}
                type="button"
                onClick={() => {
                  dispatch({ type: 'FAST_TRAVEL', to: destIdx });
                  closeModal();
                }}
                className="flex w-full items-center justify-between rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-left text-sm font-semibold text-stone-900 hover:border-emerald-400 hover:bg-emerald-50/40"
              >
                <span className="flex items-center gap-2">
                  <TrainFront className="h-4 w-4 text-emerald-600" />
                  <span>{tile.name}</span>
                </span>
                <span className="text-xs font-bold text-emerald-700 tabular-nums">₹50</span>
              </button>
            );
          })}
        </div>
      </ModalShell>
    );
  }

  // 4. Manage Properties Modal
  if (activeModal === 'manage') {
    const actorId =
      gameState.turn.phase === 'DEBT' && gameState.pending.debt
        ? gameState.pending.debt.debtor
        : gameState.turn.player;
    if (room && slotId && actorId !== slotId) return null;
    const player = getPlayer(gameState, actorId);
    if (!player) return null;
    const ownedIndices = getPlayerOwnedTiles(gameState, player.id);

    const groupedSets = map.groups
      .map((g) => ({
        group: g,
        ownedInGroup: g.tileIndices.filter((idx) => gameState.tiles[idx]?.owner === player.id),
      }))
      .filter((entry) => entry.ownedInGroup.length > 0);

    const specialOwned = ownedIndices.filter((idx) => !map.tiles[idx].group);

    return (
      <ModalShell
        title={t('modal.manage.title')}
        subtitle={`${player.name} · Cash ${map.currency}${player.cash.toLocaleString()} · Supply: ${
          gameState.config.houseRules.limitedSupply
            ? `${gameState.supply.houses} ${map.structureNames.smallPlural}, ${gameState.supply.hotels} ${map.structureNames.large}s`
            : 'Unlimited'
        }`}
        onClose={closeModal}
        maxWidthClass="max-w-2xl"
      >
        {ownedIndices.length === 0 ? (
          <p className="py-10 text-center text-sm text-stone-500">
            You do not own any properties yet.
          </p>
        ) : (
          <div className="space-y-4">
            {groupedSets.map(({ group, ownedInGroup }) => {
              const full = ownsFullGroup(gameState, player.id, group.id);
              return (
                <div
                  key={group.id}
                  className="overflow-hidden rounded-xl border border-stone-200 bg-white"
                >
                  <div className="flex items-center justify-between border-b border-stone-200/80 bg-stone-50/70 px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3.5 w-3.5 rounded-sm"
                        style={{ backgroundColor: group.color }}
                      />
                      <span className="text-xs font-bold text-stone-900">{group.name}</span>
                      <span className="text-[11px] text-stone-500 tabular-nums">
                        ({ownedInGroup.length}/{group.tileIndices.length})
                      </span>
                    </div>
                    {full && (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                        Full Set
                      </span>
                    )}
                  </div>

                  <div className="divide-y divide-stone-100">
                    {ownedInGroup.map((idx) => {
                      const tile = map.tiles[idx];
                      const owned = gameState.tiles[idx];
                      const bCheck = canBuild(gameState, player.id, idx);
                      const sCheck = canSell(gameState, player.id, idx);
                      const mCheck = canMortgage(gameState, player.id, idx);
                      const uCheck = canUnmortgage(gameState, player.id, idx);

                      return (
                        <div
                          key={idx}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-semibold ${
                                owned.mortgaged ? 'text-stone-400 line-through' : 'text-stone-900'
                              }`}
                            >
                              {tile.name}
                            </span>
                            <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-600 tabular-nums">
                              {owned.mortgaged
                                ? 'Mortgaged'
                                : owned.level === 5
                                  ? map.structureNames.large
                                  : `${owned.level} ${
                                      owned.level === 1
                                        ? map.structureNames.small
                                        : map.structureNames.smallPlural
                                    }`}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={!bCheck.ok}
                              onClick={() => dispatch({ type: 'BUILD', tile: idx })}
                              title={bCheck.ok ? `Build (+1 level) for ${map.currency}${bCheck.cost}` : bCheck.reason}
                              className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold tabular-nums ${
                                bCheck.ok
                                  ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                                  : 'cursor-not-allowed bg-stone-100 text-stone-400'
                              }`}
                            >
                              <ArrowUp className="h-3 w-3" />
                              <span>Build{bCheck.cost ? ` ${map.currency}${bCheck.cost}` : ''}</span>
                            </button>

                            <button
                              type="button"
                              disabled={!sCheck.ok}
                              onClick={() => dispatch({ type: 'SELL', tile: idx })}
                              title={sCheck.ok ? `Sell structure for +${map.currency}${sCheck.refund}` : sCheck.reason}
                              className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold tabular-nums ${
                                sCheck.ok
                                  ? 'bg-amber-600 text-white hover:bg-amber-500'
                                  : 'cursor-not-allowed bg-stone-100 text-stone-400'
                              }`}
                            >
                              <ArrowDown className="h-3 w-3" />
                              <span>Sell{sCheck.refund ? ` +${map.currency}${sCheck.refund}` : ''}</span>
                            </button>

                            {!owned.mortgaged ? (
                              <button
                                type="button"
                                disabled={!mCheck.ok}
                                onClick={() => dispatch({ type: 'MORTGAGE', tile: idx })}
                                title={mCheck.ok ? `Mortgage for +${map.currency}${mCheck.payout}` : mCheck.reason}
                                className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold tabular-nums ${
                                  mCheck.ok
                                    ? 'bg-stone-800 text-white hover:bg-stone-700'
                                    : 'cursor-not-allowed bg-stone-100 text-stone-400'
                                }`}
                              >
                                <Lock className="h-3 w-3" />
                                <span>Mortgage +{map.currency}{getMortgageValue(tile)}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={!uCheck.ok}
                                onClick={() => dispatch({ type: 'UNMORTGAGE', tile: idx })}
                                title={uCheck.ok ? `Unmortgage for ${map.currency}${uCheck.cost}` : uCheck.reason}
                                className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold tabular-nums ${
                                  uCheck.ok
                                    ? 'bg-sky-600 text-white hover:bg-sky-500'
                                    : 'cursor-not-allowed bg-stone-100 text-stone-400'
                                }`}
                              >
                                <Unlock className="h-3 w-3" />
                                <span>Unmortgage {map.currency}{getUnmortgageCost(tile)}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {specialOwned.length > 0 && (
              <div className="overflow-hidden rounded-xl border border-stone-200 bg-white">
                <div className="flex items-center gap-2 border-b border-stone-200/80 bg-stone-50/70 px-4 py-2.5 text-xs font-bold text-stone-900">
                  <Building2 className="h-3.5 w-3.5 text-stone-500" />
                  <span>Transports &amp; Utilities</span>
                </div>
                <div className="divide-y divide-stone-100">
                  {specialOwned.map((idx) => {
                    const tile = map.tiles[idx];
                    const owned = gameState.tiles[idx];
                    const mCheck = canMortgage(gameState, player.id, idx);
                    const uCheck = canUnmortgage(gameState, player.id, idx);
                    return (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs"
                      >
                        <span
                          className={`font-semibold ${
                            owned.mortgaged ? 'text-stone-400 line-through' : 'text-stone-900'
                          }`}
                        >
                          {tile.name}
                        </span>
                        {!owned.mortgaged ? (
                          <button
                            type="button"
                            disabled={!mCheck.ok}
                            onClick={() => dispatch({ type: 'MORTGAGE', tile: idx })}
                            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold tabular-nums ${
                              mCheck.ok
                                ? 'bg-stone-800 text-white hover:bg-stone-700'
                                : 'cursor-not-allowed bg-stone-100 text-stone-400'
                            }`}
                          >
                            Mortgage +{map.currency}{getMortgageValue(tile)}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!uCheck.ok}
                            onClick={() => dispatch({ type: 'UNMORTGAGE', tile: idx })}
                            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold tabular-nums ${
                              uCheck.ok
                                ? 'bg-sky-600 text-white hover:bg-sky-500'
                                : 'cursor-not-allowed bg-stone-100 text-stone-400'
                            }`}
                          >
                            Unmortgage {map.currency}{getUnmortgageCost(tile)}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </ModalShell>
    );
  }

  return null;
}
