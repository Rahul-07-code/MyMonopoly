import { Sparkles } from 'lucide-react';
import { getMapById } from '../../data/maps';
import { getGroupById, getPlayer } from '../../engine/selectors';
import { useGameStore } from '../../store/gameStore';
import { useRoomStore } from '../../store/roomStore';
import { ModalShell } from './ModalShell';

export function CardModal() {
  const gameState = useGameStore((s) => s.gameState);
  const activeCard = useGameStore((s) => s.activeCard);
  const dismissCardModal = useGameStore((s) => s.dismissCardModal);
  const dispatch = useGameStore((s) => s.dispatch);
  const room = useRoomStore((s) => s.room);
  const slotId = useRoomStore((s) => s.slotId);

  if (!gameState) return null;
  const map = getMapById(gameState.map);

  if (activeCard) {
    const deckLabel = activeCard.deck === 'chance' ? map.chanceDeckName : map.chestDeckName;
    const player = getPlayer(gameState, activeCard.playerId);
    const isChance = activeCard.deck === 'chance';

    return (
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/35 backdrop-blur-[2px] p-4"
        onClick={dismissCardModal}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeCard.title}
          className={`w-full max-w-md cursor-pointer rounded-2xl border-2 bg-white p-6 text-center shadow-2xl ${
            isChance ? 'border-amber-400' : 'border-sky-400'
          }`}
        >
          <div
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${
              isChance ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{deckLabel}</span>
          </div>
          <h3 className="mt-3 text-xl font-extrabold text-stone-900">{activeCard.title}</h3>
          <p className="mt-2.5 text-sm leading-relaxed text-stone-600">{activeCard.text}</p>
          <div className="mt-4 text-[11px] font-medium text-stone-400">
            Drawn by {player?.name ?? 'Player'} · Click to continue
          </div>
        </div>
      </div>
    );
  }

  const choice = gameState.turn.phase === 'CARD_CHOICE' ? gameState.pending.cardChoice : undefined;
  if (choice) {
    const actor = getPlayer(gameState, choice.playerId);
    if (!actor || actor.kind === 'bot' || actor.takenOverByBot) return null;
    if (room && slotId && actor.id !== slotId) return null;

    const title =
      choice.kind === 'islandHop'
        ? 'Island Hopping — Choose Destination'
        : 'City Upgrade Grant — Choose Property';
    const subtitle =
      choice.kind === 'islandHop'
        ? 'Pick a space within 4 steps ahead to travel to.'
        : 'Select one of your eligible properties to receive +1 free upgrade level.';

    return (
      <ModalShell title={title} subtitle={subtitle} closable={false} maxWidthClass="max-w-md">
        <div className="space-y-2">
          {choice.options.map((tileIdx) => {
            const tile = map.tiles[tileIdx];
            const group = tile?.group ? getGroupById(map, tile.group) : undefined;
            const owned = gameState.tiles[tileIdx];
            return (
              <button
                key={tileIdx}
                type="button"
                onClick={() => dispatch({ type: 'CHOOSE_CARD_OPTION', tileIndex: tileIdx })}
                className="flex w-full items-center justify-between rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-left text-xs font-semibold text-stone-900 hover:border-emerald-400 hover:bg-emerald-50/40"
              >
                <span className="flex items-center gap-2">
                  {group && (
                    <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: group.color }} />
                  )}
                  <span>{tile.name}</span>
                </span>
                <span className="text-[11px] text-stone-500">
                  {choice.kind === 'freeLevel'
                    ? `Lv ${owned?.level ?? 0} → ${(owned?.level ?? 0) + 1}`
                    : `Space #${tileIdx}`}
                </span>
              </button>
            );
          })}
        </div>
      </ModalShell>
    );
  }

  return null;
}
