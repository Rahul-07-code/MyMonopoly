import { useEffect } from 'react';
import { getPlayer } from '../engine/selectors';
import { useGameStore } from '../store/gameStore';
import { useRoomStore } from '../store/roomStore';
import { useUiStore } from '../store/uiStore';

/**
 * Keyboard accessibility:
 * Space: Roll (or Skip animation) | B: Buy | D: Decline | E: End Turn
 * T: Trade | M: Manage Properties | Esc: Close modal
 */
export function useKeyboardShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      const gs = useGameStore.getState();
      const ui = useUiStore.getState();
      const rs = useRoomStore.getState();
      if (gs.screen !== 'playing' || !gs.gameState) return;

      if (e.key === 'Escape') {
        if (ui.activeModal) {
          e.preventDefault();
          ui.closeModal();
        }
        return;
      }

      const localActor = rs.room && rs.slotId ? getPlayer(gs.gameState, rs.slotId) : getPlayer(gs.gameState, gs.gameState.turn.player);
      const key = e.key.toLowerCase();

      if (key === 't' && gs.gameState.turn.phase !== 'GAME_OVER' && localActor && !localActor.bankrupt && localActor.kind === 'human') {
        e.preventDefault();
        ui.openModal('trade');
        return;
      }

      if (gs.gameState.turn.phase === 'AUCTION') {
        return;
      }

      if (gs.animating) {
        if (e.code === 'Space') {
          e.preventDefault();
          gs.skipAnimations();
        }
        return;
      }

      if (ui.activeModal) return;

      const active = getPlayer(gs.gameState, gs.gameState.turn.player);
      const isLocalSeatTurn = !rs.room || rs.slotId === active?.id;
      const isHumanActive = Boolean(
        active && active.kind === 'human' && !active.takenOverByBot && isLocalSeatTurn
      );
      if (!isHumanActive) return;

      const phase = gs.gameState.turn.phase;

      if (e.code === 'Space' && phase === 'AWAIT_ROLL') {
        e.preventDefault();
        gs.dispatch({ type: 'ROLL' });
      } else if (key === 'b' && phase === 'AWAIT_BUY_DECISION') {
        e.preventDefault();
        gs.dispatch({ type: 'BUY' });
      } else if (key === 'd' && phase === 'AWAIT_BUY_DECISION') {
        e.preventDefault();
        gs.dispatch({ type: 'DECLINE' });
      } else if (key === 'e' && phase === 'POST_ACTION') {
        e.preventDefault();
        gs.dispatch({ type: 'END_TURN' });
      } else if (key === 'm' && ['AWAIT_ROLL', 'POST_ACTION', 'DEBT'].includes(phase)) {
        e.preventDefault();
        ui.openModal('manage');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
