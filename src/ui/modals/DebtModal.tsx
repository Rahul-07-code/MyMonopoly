import { AlertTriangle, Building2, Check, Skull } from 'lucide-react';
import { getMapById } from '../../data/maps';
import { getPlayer, getSuggestedLiquidation } from '../../engine/selectors';
import { t } from '../../services/strings';
import { useGameStore } from '../../store/gameStore';
import { useRoomStore } from '../../store/roomStore';
import { useUiStore } from '../../store/uiStore';
import { ModalShell } from './ModalShell';

export function DebtModal() {
  const gameState = useGameStore((s) => s.gameState);
  const dispatch = useGameStore((s) => s.dispatch);
  const room = useRoomStore((s) => s.room);
  const slotId = useRoomStore((s) => s.slotId);
  const openModal = useUiStore((s) => s.openModal);
  const activeModal = useUiStore((s) => s.activeModal);

  const debt = gameState?.turn.phase === 'DEBT' ? gameState.pending.debt : undefined;
  if (!gameState || !debt) return null;

  if (activeModal === 'manage') return null;

  const map = getMapById(gameState.map);
  const debtor = getPlayer(gameState, debt.debtor);
  if (!debtor) return null;
  if (debtor.kind === 'bot' || debtor.takenOverByBot) return null;
  if (room && slotId && debtor.id !== slotId) return null;

  const creditorName =
    debt.creditor === 'BANK' ? 'Bank' : getPlayer(gameState, debt.creditor)?.name ?? 'Player';
  const shortfall = Math.max(0, debt.amount - debtor.cash);
  const canPay = debtor.cash >= debt.amount;
  const suggestions = getSuggestedLiquidation(gameState, debtor.id);

  return (
    <ModalShell
      title={t('modal.debt.title')}
      subtitle={`${debtor.name} owes ${map.currency}${debt.amount} to ${creditorName}`}
      closable={false}
      maxWidthClass="max-w-lg"
    >
      <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 text-xs">
        <div className="flex items-center gap-2 font-bold text-rose-800">
          <AlertTriangle className="h-4 w-4 text-rose-600" />
          <span>{debt.reason}</span>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center tabular-nums">
          <div className="rounded-lg bg-white p-2.5 border border-rose-100">
            <div className="text-[10px] font-semibold uppercase text-stone-400">Owed</div>
            <div className="mt-0.5 text-sm font-bold text-rose-700">
              {map.currency}
              {debt.amount}
            </div>
          </div>
          <div className="rounded-lg bg-white p-2.5 border border-rose-100">
            <div className="text-[10px] font-semibold uppercase text-stone-400">Your Cash</div>
            <div className="mt-0.5 text-sm font-bold text-stone-900">
              {map.currency}
              {debtor.cash}
            </div>
          </div>
          <div className="rounded-lg bg-white p-2.5 border border-rose-100">
            <div className="text-[10px] font-semibold uppercase text-stone-400">Shortfall</div>
            <div className="mt-0.5 text-sm font-bold text-stone-900">
              {map.currency}
              {shortfall}
            </div>
          </div>
        </div>
      </div>

      {!canPay && suggestions.length > 0 && (
        <div className="mt-4">
          <div className="mb-2 text-xs font-bold uppercase tracking-wider text-stone-500">
            Suggested Liquidation Steps
          </div>
          <div className="max-h-48 space-y-1.5 overflow-y-auto kmit-scroll">
            {suggestions.slice(0, 6).map((s, i) => (
              <button
                key={`${s.kind}-${s.tileIndex}-${i}`}
                type="button"
                onClick={() =>
                  dispatch({
                    type: s.kind === 'sell' ? 'SELL' : 'MORTGAGE',
                    tile: s.tileIndex,
                  })
                }
                className="flex w-full items-center justify-between rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-left text-xs font-semibold text-stone-800 hover:border-amber-400 hover:bg-amber-50/40"
              >
                <span>{s.label}</span>
                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                  {s.kind}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => openModal('manage')}
          className="flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
        >
          <Building2 className="h-3.5 w-3.5" />
          <span>Property Manager</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => dispatch({ type: 'BANKRUPT' })}
            className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-500"
          >
            <Skull className="h-3.5 w-3.5" />
            <span>{t('action.bankrupt')}</span>
          </button>

          <button
            type="button"
            disabled={!canPay}
            onClick={() => dispatch({ type: 'PAY_DEBT' })}
            className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
              canPay
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'cursor-not-allowed bg-stone-100 text-stone-400'
            }`}
          >
            <Check className="h-3.5 w-3.5" />
            <span>{t('action.payDebt', { amount: `${map.currency}${debt.amount}` })}</span>
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
