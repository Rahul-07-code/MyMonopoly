import { LogOut } from 'lucide-react';
import { clearSavedMatch } from '../../services/storage';
import { useGameStore } from '../../store/gameStore';
import { useRoomStore } from '../../store/roomStore';
import { useUiStore } from '../../store/uiStore';
import { ModalShell } from './ModalShell';

export function LeaveGameModal() {
  const activeModal = useUiStore((s) => s.activeModal);
  const closeModal = useUiStore((s) => s.closeModal);
  const room = useRoomStore((s) => s.room);
  const leaveActiveGame = useRoomStore((s) => s.leaveActiveGame);
  const returnToLobby = useGameStore((s) => s.returnToLobby);

  if (activeModal !== 'confirmLeave') return null;

  const handleConfirmLeave = () => {
    closeModal();
    if (room) {
      leaveActiveGame();
    } else {
      clearSavedMatch();
      useGameStore.setState({ hasSavedMatch: false });
      returnToLobby();
    }
  };

  return (
    <ModalShell
      title="Leave Match?"
      subtitle={room ? `Room ${room.code}` : 'Active Match'}
      onClose={closeModal}
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4 text-xs">
        <p className="leading-relaxed text-stone-600">
          Are you sure you want to leave this match? Your properties will be returned to the bank
          {room ? ', and you cannot rejoin this session.' : '.'}
        </p>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={closeModal}
            className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="confirm-leave-game"
            onClick={handleConfirmLeave}
            className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Confirm Leave</span>
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
