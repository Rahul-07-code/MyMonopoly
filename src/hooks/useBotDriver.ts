import { useEffect, useRef } from 'react';
import { decideBotAction } from '../bots/brain';
import { getPlayer } from '../engine/selectors';
import type { BotSpeed } from '../engine/types';
import { t } from '../services/strings';
import { useGameStore } from '../store/gameStore';
import { useRoomStore } from '../store/roomStore';
import { useUiStore } from '../store/uiStore';

const SPEED_MS: Record<BotSpeed, number> = {
  normal: 2200,
  fast: 850,
  instant: 180,
};

/**
 * Solo/local bot driver hook. In online multiplayer rooms, the authoritative
 * server executes bots directly so clients only display thinking status.
 */
export function useBotDriver(): void {
  const gameState = useGameStore((s) => s.gameState);
  const screen = useGameStore((s) => s.screen);
  const animating = useGameStore((s) => s.animating);
  const dispatch = useGameStore((s) => s.dispatch);
  const room = useRoomStore((s) => s.room);
  const botSpeed = useUiStore((s) => s.settings.botSpeed);
  const setBotThinking = useUiStore((s) => s.setBotThinking);

  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (screen !== 'playing' || !gameState || animating) {
      setBotThinking(null);
      return;
    }

    if (gameState.turn.phase === 'GAME_OVER') {
      setBotThinking(null);
      return;
    }

    let actorId: string | null = null;
    let delayMs = SPEED_MS[botSpeed];

    const pendingBotTrade = (gameState.activeTrades ?? []).find((tr) => {
      if (tr.status !== 'pending') return false;
      const recip = getPlayer(gameState, tr.to);
      return Boolean(recip && !recip.bankrupt && (recip.kind === 'bot' || recip.takenOverByBot));
    });

    if (pendingBotTrade) {
      actorId = pendingBotTrade.to;
      delayMs = Math.min(delayMs, 750);
    } else if (gameState.turn.phase === 'DEBT' && gameState.pending.debt) {
      actorId = gameState.pending.debt.debtor;
      delayMs = Math.min(delayMs, 900);
    } else if (gameState.turn.phase === 'TRADE_RESPONSE' && gameState.pending.trade) {
      actorId = gameState.pending.trade.to;
    } else if (gameState.turn.phase === 'AUCTION' && gameState.pending.auction) {
      const auc = gameState.pending.auction;
      const botBidder = auc.activeBidders.find((id) => {
        if (auc.passedPlayers.includes(id) || id === auc.highestBidder) return false;
        const p = getPlayer(gameState, id);
        return Boolean(p && !p.bankrupt && (p.kind === 'bot' || p.takenOverByBot));
      });
      if (botBidder) {
        actorId = botBidder;
        const baseAuctionDelay = botSpeed === 'instant' ? 250 : botSpeed === 'fast' ? 700 : 1200;
        delayMs = baseAuctionDelay + ((gameState.rng >>> 0) % 500);
      }
    } else {
      actorId = gameState.turn.player;
    }

    if (!actorId) {
      setBotThinking(null);
      return;
    }

    const actor = getPlayer(gameState, actorId);
    const isBotControlled = Boolean(
      actor && !actor.bankrupt && (actor.kind === 'bot' || actor.takenOverByBot)
    );
    if (!isBotControlled || !actor) {
      setBotThinking(null);
      return;
    }

    // Online multiplayer: server executes bot actions; client only shows thinking banner
    if (room) {
      setBotThinking(t('hud.botThinking', { name: actor.name }));
      return;
    }

    const difficulty = actor.takenOverByBot ? 'easy' : (actor.difficulty ?? 'medium');
    const decision = decideBotAction(gameState, actor.id, difficulty);
    if (!decision) {
      setBotThinking(null);
      return;
    }

    setBotThinking(`${t('hud.botThinking', { name: actor.name })} (${decision.reason})`);

    let cancelled = false;
    timerRef.current = window.setTimeout(() => {
      if (cancelled) return;
      setBotThinking(null);
      dispatch(decision.action);
    }, delayMs);

    return () => {
      cancelled = true;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [screen, gameState, animating, room, botSpeed, dispatch, setBotThinking]);
}
