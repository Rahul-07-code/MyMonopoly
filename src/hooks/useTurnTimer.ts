import { useEffect, useState } from 'react';
import { getPlayer } from '../engine/selectors';
import { audioEngine } from '../services/audio';
import { useGameStore } from '../store/gameStore';
import { useRoomStore } from '../store/roomStore';

/**
 * Human turn timer (30s / 60s / 90s / Off).
 * In online multiplayer rooms, displays server-authoritative countdown.
 * In solo mode, ticks locally and dispatches TIMEOUT on expiry.
 */
export function useTurnTimer(): { secondsLeft: number | null; totalSeconds: number | null } {
  const gameState = useGameStore((s) => s.gameState);
  const screen = useGameStore((s) => s.screen);
  const animating = useGameStore((s) => s.animating);
  const dispatch = useGameStore((s) => s.dispatch);
  const room = useRoomStore((s) => s.room);
  const serverDeadlineMs = useRoomStore((s) => s.serverDeadlineMs);
  const serverTimerKind = useRoomStore((s) => s.serverTimerKind);

  const limit = gameState?.config.houseRules.turnTimerSeconds ?? null;
  const [secondsLeft, setSecondsLeft] = useState<number | null>(limit);

  const activeActorId =
    gameState?.turn.phase === 'DEBT' && gameState.pending.debt
      ? gameState.pending.debt.debtor
      : gameState?.turn.phase === 'TRADE_RESPONSE' && gameState.pending.trade
        ? gameState.pending.trade.to
        : gameState?.turn.player;

  const activeActor = gameState && activeActorId ? getPlayer(gameState, activeActorId) : undefined;
  const isHumanTurn = Boolean(
    screen === 'playing' &&
      gameState &&
      gameState.turn.phase !== 'GAME_OVER' &&
      gameState.turn.phase !== 'AUCTION' &&
      activeActor &&
      activeActor.kind === 'human' &&
      !activeActor.takenOverByBot &&
      limit !== null
  );

  // Online mode: track authoritative server deadline (visually pause ticking while dice/move animate)
  useEffect(() => {
    if (!room) return;
    if (!isHumanTurn || serverTimerKind !== 'turn' || !serverDeadlineMs) {
      setSecondsLeft(null);
      return;
    }
    if (animating) return;
    const update = () => {
      const rem = Math.max(0, Math.ceil((serverDeadlineMs - Date.now()) / 1000));
      setSecondsLeft(rem);
    };
    update();
    const id = window.setInterval(update, 400);
    return () => window.clearInterval(id);
  }, [room, isHumanTurn, animating, serverTimerKind, serverDeadlineMs]);

  // Solo mode: local countdown
  useEffect(() => {
    if (room) return;
    setSecondsLeft(isHumanTurn ? limit : null);
  }, [room, isHumanTurn, limit, gameState?.turn.turnNumber, gameState?.turn.phase, activeActorId]);

  useEffect(() => {
    if (room) return;
    if (!isHumanTurn || animating || limit === null) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          window.setTimeout(() => dispatch({ type: 'TIMEOUT' }), 0);
          return 0;
        }
        if (prev <= 11) {
          audioEngine.play('auctionTick');
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [room, isHumanTurn, animating, limit, dispatch]);

  return { secondsLeft, totalSeconds: limit };
}
