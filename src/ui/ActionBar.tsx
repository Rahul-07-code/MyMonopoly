import {
  ArrowRightLeft,
  Building2,
  Check,
  Dices,
  FastForward,
  KeyRound,
  ShoppingBag,
  TrainFront,
  UserCheck,
  X,
} from 'lucide-react';
import { JAIL_FINE } from '../data/constants';
import { getMapById } from '../data/maps';
import { canFastTravel, canPayJailFine, getPlayer } from '../engine/selectors';
import { t } from '../services/strings';
import { useGameStore } from '../store/gameStore';
import { useRoomStore } from '../store/roomStore';
import { useUiStore } from '../store/uiStore';

interface ActionBarProps {
  secondsLeft: number | null;
  totalSeconds: number | null;
}

export function ActionBar({ secondsLeft, totalSeconds }: ActionBarProps) {
  const gameState = useGameStore((s) => s.gameState);
  const animating = useGameStore((s) => s.animating);
  const dispatch = useGameStore((s) => s.dispatch);
  const skipAnimations = useGameStore((s) => s.skipAnimations);
  const room = useRoomStore((s) => s.room);
  const slotId = useRoomStore((s) => s.slotId);
  const openModal = useUiStore((s) => s.openModal);

  if (!gameState || gameState.turn.phase === 'GAME_OVER') return null;
  const map = getMapById(gameState.map);
  const activePlayer = getPlayer(gameState, gameState.turn.player);
  if (!activePlayer) return null;

  const isOnline = Boolean(room);
  const isMySeatTurn = !isOnline || activePlayer.id === slotId;
  const myPlayer = isOnline && slotId ? getPlayer(gameState, slotId) : null;

  const takenOverHumans = isOnline
    ? myPlayer && myPlayer.takenOverByBot && !myPlayer.bankrupt
      ? [myPlayer]
      : []
    : gameState.players.filter((p) => p.takenOverByBot && !p.bankrupt);

  const isHumanControlled =
    activePlayer.kind === 'human' && !activePlayer.takenOverByBot && isMySeatTurn;

  const phase = gameState.turn.phase;
  const currentTile = map.tiles[activePlayer.position];

  const canRoll = isHumanControlled && !animating && phase === 'AWAIT_ROLL';
  const canBuyPhase = isHumanControlled && !animating && phase === 'AWAIT_BUY_DECISION';
  const tilePrice = currentTile?.price ?? 0;
  const canAffordBuy = canBuyPhase && activePlayer.cash >= tilePrice;
  const canEndTurn = isHumanControlled && !animating && phase === 'POST_ACTION';

  const canManage =
    isHumanControlled &&
    !animating &&
    (phase === 'AWAIT_ROLL' || phase === 'POST_ACTION' || phase === 'DEBT');

  // Out-of-turn Trade button remains accessible at ALL times regardless of active turn or animation
  const localTradeActor = isOnline
    ? myPlayer
    : gameState.players.find((p) => !p.bankrupt && p.kind === 'human');
  const canTrade = Boolean(
    localTradeActor &&
      !localTradeActor.bankrupt &&
      !localTradeActor.takenOverByBot &&
      gameState.players.filter((p) => !p.bankrupt).length >= 2
  );
  const incomingTradeCount = (gameState.activeTrades ?? []).filter(
    (tr) => tr.status === 'pending' && localTradeActor && tr.to === localTradeActor.id
  ).length;

  const jailFineOk = isHumanControlled && !animating && canPayJailFine(gameState, activePlayer.id);
  const goojCard = activePlayer.cards.find((c) => c.kind === 'gooj');
  const canUseGooj = Boolean(
    isHumanControlled && !animating && activePlayer.jail.in && phase === 'AWAIT_ROLL' && goojCard
  );

  const fastTravelCheck = canFastTravel(gameState, activePlayer.id);
  const showFastTravel = isHumanControlled && !animating && fastTravelCheck.ok;

  const ringRadius = 14;
  const ringCirc = 2 * Math.PI * ringRadius;
  const timerRatio =
    secondsLeft !== null && totalSeconds && totalSeconds > 0
      ? Math.max(0, Math.min(1, secondsLeft / totalSeconds))
      : 1;
  const timerUrgent = secondsLeft !== null && secondsLeft <= 10;

  return (
    <div className="flex flex-col items-center gap-2 w-full">
      {takenOverHumans.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {takenOverHumans.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => dispatch({ type: 'TAKE_BACK_CONTROL', playerId: p.id })}
              className="flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-900 shadow-xs hover:bg-amber-100"
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>
                {t('hud.takeControl')} ({p.name})
              </span>
            </button>
          ))}
        </div>
      )}

      <div className="hud-panel flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-stone-200/90 bg-white px-3 py-1.5 shadow-[0_6px_24px_rgba(24,24,27,0.06)]">
        {/* Active Turn Pill */}
        <div className="mr-1 flex items-center gap-2 border-r border-stone-200 pr-3">
          <span
            className="h-3 w-3 rounded-full ring-2 ring-black/10"
            style={{ backgroundColor: activePlayer.color }}
          />
          <div className="flex flex-col leading-tight">
            <span className="max-w-[115px] truncate text-xs font-bold text-stone-900">
              {activePlayer.name}
            </span>
            <span className="text-[11px] font-semibold text-emerald-700 tabular-nums">
              {map.currency}
              {activePlayer.cash.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Waiting indicator when remote player / bot holds turn */}
        {isOnline && !isMySeatTurn && !animating && (
          <div className="px-2 py-1 text-xs font-medium text-stone-500">
            Waiting for <strong className="text-stone-800">{activePlayer.name}</strong>…
          </div>
        )}

        {/* Skip Animation */}
        {animating && (
          <button
            type="button"
            onClick={skipAnimations}
            className="flex items-center gap-1.5 rounded-xl bg-stone-100 px-3.5 py-2 text-xs font-bold text-stone-800 hover:bg-stone-200"
          >
            <FastForward className="h-3.5 w-3.5 text-amber-600" />
            <span>{t('hud.skipAnim')}</span>
          </button>
        )}

        {/* Roll Dice */}
        {phase === 'AWAIT_ROLL' && isMySeatTurn && (
          <button
            type="button"
            data-action="roll"
            disabled={!canRoll}
            onClick={() => dispatch({ type: 'ROLL' })}
            className={`relative flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
              canRoll
                ? 'bg-stone-900 text-white hover:bg-stone-800 shadow-xs'
                : 'cursor-not-allowed bg-stone-100 text-stone-400'
            }`}
          >
            {secondsLeft !== null && totalSeconds !== null && isHumanControlled ? (
              <span className="relative flex h-7 w-7 items-center justify-center">
                <svg className="h-7 w-7 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
                  <circle
                    cx="18"
                    cy="18"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.22)"
                    strokeWidth="3"
                  />
                  <circle
                    cx="18"
                    cy="18"
                    r={ringRadius}
                    fill="none"
                    stroke={timerUrgent ? '#f87171' : '#34d399'}
                    strokeWidth="3"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringCirc * (1 - timerRatio)}
                    strokeLinecap="round"
                  />
                </svg>
                <span className="absolute text-[9px] font-bold tabular-nums">{secondsLeft}</span>
              </span>
            ) : (
              <Dices className="h-4 w-4" />
            )}
            <span>{activePlayer.jail.in ? 'Roll Doubles' : t('action.roll')}</span>
          </button>
        )}

        {/* Jail exits */}
        {activePlayer.jail.in && phase === 'AWAIT_ROLL' && isMySeatTurn && (
          <>
            <button
              type="button"
              disabled={!jailFineOk}
              onClick={() => dispatch({ type: 'PAY_JAIL' })}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ${
                jailFineOk
                  ? 'bg-sky-600 text-white hover:bg-sky-500'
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
                className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ${
                  canUseGooj
                    ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                    : 'cursor-not-allowed bg-stone-100 text-stone-400'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{t('action.useCard')}</span>
              </button>
            )}
          </>
        )}

        {/* Map 2 Hub Fast-Travel */}
        {showFastTravel && (
          <button
            type="button"
            onClick={() => openModal('fastTravel')}
            className="flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-500"
          >
            <TrainFront className="h-3.5 w-3.5" />
            <span>{t('action.fastTravel')}</span>
          </button>
        )}

        {/* Buy / Decline */}
        {phase === 'AWAIT_BUY_DECISION' && currentTile && isMySeatTurn && (
          <>
            <button
              type="button"
              data-action="buy"
              disabled={!canAffordBuy}
              onClick={() => dispatch({ type: 'BUY' })}
              className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold ${
                canAffordBuy
                  ? 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-xs'
                  : 'cursor-not-allowed bg-stone-100 text-stone-400'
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
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                canBuyPhase
                  ? 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                  : 'cursor-not-allowed bg-stone-100 text-stone-400'
              }`}
            >
              <X className="h-4 w-4" />
              <span>{gameState.config.houseRules.auctions ? 'Auction' : t('action.decline')}</span>
            </button>
          </>
        )}

        {/* End Turn */}
        {phase === 'POST_ACTION' && isMySeatTurn && (
          <button
            type="button"
            data-action="end-turn"
            disabled={!canEndTurn}
            onClick={() => dispatch({ type: 'END_TURN' })}
            className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold ${
              canEndTurn
                ? 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-xs'
                : 'cursor-not-allowed bg-stone-100 text-stone-400'
            }`}
          >
            <Check className="h-4 w-4" />
            <span>{t('action.endTurn')}</span>
          </button>
        )}

        {/* Manage (own turn) */}
        {isMySeatTurn && (
          <div className="ml-0.5 flex items-center gap-1.5 border-l border-stone-200 pl-2.5">
            <button
              type="button"
              disabled={!canManage}
              onClick={() => openModal('manage')}
              title="Build, sell, mortgage, or unmortgage [M]"
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                canManage
                  ? 'border-stone-200 bg-stone-50 text-stone-800 hover:bg-stone-100'
                  : 'cursor-not-allowed border-stone-100 bg-stone-50/50 text-stone-400'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>{t('action.manage')}</span>
            </button>
          </div>
        )}

        {/* Persistent Turn-Independent Trade Button */}
        {canTrade && (
          <button
            type="button"
            data-testid="actionbar-trade-btn"
            onClick={() => openModal('trade')}
            title="Trade cash or properties anytime (even off-turn) [T]"
            className={`relative flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
              incomingTradeCount > 0
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                : 'border-stone-200 bg-stone-50 text-stone-800 hover:bg-stone-100'
            }`}
          >
            <ArrowRightLeft className="h-3.5 w-3.5 text-emerald-600" />
            <span>{t('action.trade')}</span>
            {incomingTradeCount > 0 && (
              <span className="inline-flex min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-black text-white">
                {incomingTradeCount}
              </span>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
