import { AlertTriangle, Flame, ShieldCheck, Sparkles, X, Zap } from 'lucide-react';
import { getPlayer } from '../../engine/selectors';
import { KMIT_MAP_ID } from '../../kmit/kmitTheme';
import { useGameStore } from '../../store/gameStore';

/**
 * Animated Campus Chaos Notification Card ("URGENT NOTICE!") displayed
 * when KMIT chaos events trigger on the KMITIANS-ONLY board.
 */
export function KmitChaosBanner() {
  const gameState = useGameStore((s) => s.gameState);
  const activeChaos = useGameStore((s) => s.activeChaos);
  const dismissChaosModal = useGameStore((s) => s.dismissChaosModal);

  if (!gameState || gameState.map !== KMIT_MAP_ID || !activeChaos) return null;

  const target = getPlayer(gameState, activeChaos.targetPlayerId);

  const toneStyles =
    activeChaos.tone === 'positive'
      ? {
          wrap: 'border-emerald-400 bg-gradient-to-br from-emerald-50 to-white text-emerald-950',
          badge: 'bg-emerald-600 text-white',
          Icon: Sparkles,
        }
      : activeChaos.tone === 'negative'
        ? {
            wrap: 'border-rose-400 bg-gradient-to-br from-rose-50 to-white text-rose-950',
            badge: 'bg-rose-600 text-white',
            Icon: AlertTriangle,
          }
        : activeChaos.tone === 'wild'
          ? {
              wrap: 'border-violet-400 bg-gradient-to-br from-violet-50 to-amber-50 text-violet-950',
              badge: 'bg-violet-700 text-white',
              Icon: Flame,
            }
          : {
              wrap: 'border-amber-400 bg-gradient-to-br from-amber-50 to-white text-amber-950',
              badge: 'bg-amber-500 text-stone-950',
              Icon: Zap,
            };

  const { Icon } = toneStyles;

  return (
    <div
      role="status"
      data-testid="kmit-chaos-banner"
      className="fixed bottom-20 right-4 z-40 w-[min(92vw,370px)] animate-in fade-in slide-in-from-bottom-4 duration-200"
    >
      <div className={`rounded-2xl border-2 p-4 shadow-2xl ${toneStyles.wrap}`}>
        <div className="flex items-start justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${toneStyles.badge}`}
          >
            <Icon className="h-3 w-3" />
            <span>{activeChaos.headline}</span>
          </span>
          <button
            type="button"
            onClick={dismissChaosModal}
            className="rounded-lg p-1 text-stone-500 hover:bg-black/5 hover:text-stone-900"
            aria-label="Dismiss chaos notice"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <h3 className="mt-2 text-sm font-black tracking-tight">{activeChaos.title}</h3>
        <p className="mt-1 text-xs leading-relaxed opacity-90">{activeChaos.description}</p>

        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-black/5 px-3 py-2 text-xs font-bold">
          <div className="flex items-center gap-1.5 min-w-0">
            {target && (
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/20"
                style={{ backgroundColor: target.color }}
              />
            )}
            <span className="truncate">{activeChaos.effectSummary}</span>
          </div>
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 opacity-60" />
        </div>
      </div>
    </div>
  );
}
