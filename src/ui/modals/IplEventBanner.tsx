import { Award, Gavel, Sparkles, Trophy, X, Zap } from 'lucide-react';
import { getPlayer } from '../../engine/selectors';
import { IPL_MAP_ID } from '../../ipl/iplTheme';
import { useGameStore } from '../../store/gameStore';

/**
 * Sports-scoreboard-style notification banner for Match Day, Auction,
 * and Powerplay events on Map 6 (IPL Cricket Universe).
 */
export function IplEventBanner() {
  const gameState = useGameStore((s) => s.gameState);
  const activeIplEvent = useGameStore((s) => s.activeIplEvent);
  const dismissIplEvent = useGameStore((s) => s.dismissIplEvent);

  if (!gameState || gameState.map !== IPL_MAP_ID || !activeIplEvent) return null;

  const target = getPlayer(gameState, activeIplEvent.targetPlayerId);

  const toneStyles =
    activeIplEvent.tone === 'positive'
      ? {
          wrap: 'border-emerald-500 bg-gradient-to-br from-emerald-50 to-white text-emerald-950',
          badge: 'bg-emerald-600 text-white',
          Icon: Sparkles,
        }
      : activeIplEvent.tone === 'negative'
        ? {
            wrap: 'border-rose-400 bg-gradient-to-br from-rose-50 to-white text-rose-950',
            badge: 'bg-rose-600 text-white',
            Icon: Award,
          }
        : activeIplEvent.tone === 'gold'
          ? {
              wrap: 'border-amber-500 bg-gradient-to-br from-amber-50 to-white text-amber-950',
              badge: 'bg-amber-500 text-stone-950',
              Icon: activeIplEvent.category === 'auction' ? Gavel : Trophy,
            }
          : {
              wrap: 'border-sky-400 bg-gradient-to-br from-sky-50 to-white text-sky-950',
              badge: 'bg-sky-600 text-white',
              Icon: Zap,
            };

  const { Icon } = toneStyles;

  return (
    <div
      role="status"
      data-testid="ipl-event-banner"
      className="fixed bottom-20 right-4 z-40 w-[min(92vw,370px)] animate-in fade-in slide-in-from-bottom-4 duration-200"
    >
      <div className={`rounded-2xl border-2 p-4 shadow-2xl ${toneStyles.wrap}`}>
        <div className="flex items-start justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${toneStyles.badge}`}
          >
            <Icon className="h-3 w-3" />
            <span>{activeIplEvent.headline}</span>
          </span>
          <button
            type="button"
            onClick={dismissIplEvent}
            className="rounded-lg p-1 text-stone-500 hover:bg-black/5 hover:text-stone-900"
            aria-label="Dismiss IPL event"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <h3 className="mt-2 text-sm font-black tracking-tight">{activeIplEvent.title}</h3>
        <p className="mt-1 text-xs leading-relaxed opacity-90">{activeIplEvent.description}</p>

        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-black/5 px-3 py-2 text-xs font-bold">
          <div className="flex items-center gap-1.5 min-w-0">
            {target && (
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/20"
                style={{ backgroundColor: target.color }}
              />
            )}
            <span className="truncate">{activeIplEvent.effectSummary}</span>
          </div>
          <Trophy className="h-3.5 w-3.5 shrink-0 opacity-60" />
        </div>
      </div>
    </div>
  );
}
