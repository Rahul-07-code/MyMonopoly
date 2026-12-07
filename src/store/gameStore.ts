import { create } from 'zustand';
import { getMapById } from '../data/maps';
import { applyAction, createInitialState } from '../engine/reducer';
import { getPlayer } from '../engine/selectors';
import type { Action, DeckId, GameEvent, GameState, MatchConfig } from '../engine/types';
import { wsClient } from '../network/wsClient';
import { audioEngine } from '../services/audio';
import { clearSavedMatch, loadMatch, saveMatch } from '../services/storage';
import { useRoomStore } from './roomStore';
import { useUiStore } from './uiStore';

export interface DiceAnimState {
  id: number;
  playerId: string;
  dice: [number, number];
  startedAt: number;
  durationMs: number;
}

export interface MoveAnimState {
  id: number;
  playerId: string;
  from: number;
  to: number;
  path: number[];
  teleport: boolean;
  passedStart: boolean;
  startedAt: number;
  stepDurationMs: number;
}

export interface CardModalState {
  id: number;
  playerId: string;
  deck: DeckId;
  cardId: string;
  title: string;
  text: string;
}

export interface CoinBurstState {
  id: number;
  tileIndex: number;
  createdAt: number;
}

export interface ChaosBannerState {
  id: string;
  headline: string;
  title: string;
  description: string;
  effectSummary: string;
  tone: 'positive' | 'negative' | 'neutral' | 'wild';
  targetPlayerId: string;
}

export interface IplBannerState {
  id: string;
  category: 'matchday' | 'auction' | 'powerplay';
  headline: string;
  title: string;
  description: string;
  effectSummary: string;
  tone: 'positive' | 'negative' | 'neutral' | 'gold';
  targetPlayerId: string;
}

interface GameStore {
  screen: 'lobby' | 'playing';
  gameState: GameState | null;
  eventQueue: GameEvent[];
  animating: boolean;
  diceAnim: DiceAnimState | null;
  moveAnim: MoveAnimState | null;
  activeCard: CardModalState | null;
  activeChaos: ChaosBannerState | null;
  activeIplEvent: IplBannerState | null;
  coinBursts: CoinBurstState[];
  recentRolls: Record<string, number[]>;
  confettiBurstId: number;
  lastError: string | null;
  engineCrashed: boolean;
  hasSavedMatch: boolean;
  pendingRollTurn: number | null;

  checkSavedMatch: () => void;
  clearPendingRoll: () => void;
  startMatch: (config: MatchConfig, fromUserGesture?: boolean) => void;
  resumeMatch: (fromUserGesture?: boolean) => boolean;
  ingestServerState: (nextState: GameState, events: GameEvent[]) => void;
  returnToLobby: () => void;
  dispatch: (action: Action) => void;
  completeCurrentAnimation: () => void;
  dismissCardModal: () => void;
  dismissChaosModal: () => void;
  dismissIplEvent: () => void;
  skipAnimations: () => void;
  recoverFromSave: () => void;
  clearCrash: () => void;
}

let animSeq = 1;
let cardAutoTimer: number | null = null;
let chaosAutoTimer: number | null = null;
let iplAutoTimer: number | null = null;
let animAdvanceTimer: number | null = null;

function clearTimers(): void {
  if (cardAutoTimer !== null) {
    window.clearTimeout(cardAutoTimer);
    cardAutoTimer = null;
  }
  if (chaosAutoTimer !== null) {
    window.clearTimeout(chaosAutoTimer);
    chaosAutoTimer = null;
  }
  if (iplAutoTimer !== null) {
    window.clearTimeout(iplAutoTimer);
    iplAutoTimer = null;
  }
  if (animAdvanceTimer !== null) {
    window.clearTimeout(animAdvanceTimer);
    animAdvanceTimer = null;
  }
}

export const useGameStore = create<GameStore>((set, get) => {
  const processNextEvent = () => {
    const { eventQueue, gameState } = get();
    if (!gameState) {
      set({ animating: false });
      return;
    }

    const ui = useUiStore.getState();
    const reduced = ui.settings.reducedMotion;
    const map = getMapById(gameState.map);

    if (eventQueue.length === 0) {
      set({ animating: false, diceAnim: null, moveAnim: null });
      return;
    }

    const [next, ...rest] = eventQueue;
    set({ eventQueue: rest, animating: true });

    switch (next.type) {
      case 'DiceRolled': {
        audioEngine.play('dice');
        const p = getPlayer(gameState, next.playerId);
        ui.announce(`${p?.name ?? 'Player'} rolled ${next.dice[0]} and ${next.dice[1]}${next.isDoubles ? ', doubles!' : '.'}`);
        const durationMs = reduced ? 220 : 960;
        const rollSum = next.dice[0] + next.dice[1];
        set((s) => ({
          diceAnim: {
            id: animSeq++,
            playerId: next.playerId,
            dice: next.dice,
            startedAt: performance.now(),
            durationMs,
          },
          recentRolls: {
            ...s.recentRolls,
            [next.playerId]: [...(s.recentRolls[next.playerId] ?? []), rollSum].slice(-3),
          },
        }));
        animAdvanceTimer = window.setTimeout(() => {
          get().completeCurrentAnimation();
        }, durationMs);
        return;
      }

      case 'TokenMoved': {
        const stepCount = Math.max(1, next.path.length);
        const stepDurationMs = reduced
          ? 40
          : next.teleport
            ? 320
            : stepCount > 10
              ? Math.max(55, Math.floor(1750 / stepCount))
              : 165;
        const totalMs = next.teleport
          ? stepDurationMs + 40
          : Math.min(1980, Math.max(180, stepCount * stepDurationMs + 80));
        set({
          moveAnim: {
            id: animSeq++,
            playerId: next.playerId,
            from: next.from,
            to: next.to,
            path: next.path,
            teleport: next.teleport,
            passedStart: next.passedStart,
            startedAt: performance.now(),
            stepDurationMs,
          },
        });
        if (!reduced && next.to === 0 && next.passedStart) {
          const cid = animSeq++;
          set({ confettiBurstId: cid });
          window.setTimeout(() => {
            set((s) => (s.confettiBurstId === cid ? { confettiBurstId: 0 } : s));
          }, 1400);
        }
        animAdvanceTimer = window.setTimeout(() => {
          get().completeCurrentAnimation();
        }, totalMs);
        return;
      }

      case 'CardDrawn': {
        audioEngine.play('card');
        ui.announce(`Card drawn: ${next.title}. ${next.text}`);
        set({
          activeCard: {
            id: animSeq++,
            playerId: next.playerId,
            deck: next.deck,
            cardId: next.cardId,
            title: next.title,
            text: next.text,
          },
        });
        const activePlayer = getPlayer(gameState, next.playerId);
        const delay = activePlayer?.kind === 'bot' ? 1400 : 2600;
        cardAutoTimer = window.setTimeout(() => {
          get().dismissCardModal();
        }, delay);
        return;
      }

      case 'MoneyMoved': {
        if (next.category === 'rent') audioEngine.play('rent');
        else audioEngine.play('coin');

        if (next.from !== 'BANK' && next.from !== 'ALL') {
          ui.pushFloatingDelta(next.from, -next.amount, `-${map.currency}${next.amount}`);
        }
        if (next.to !== 'BANK' && next.to !== 'ALL') {
          ui.pushFloatingDelta(next.to, next.amount, `+${map.currency}${next.amount}`);
          const targetP = getPlayer(gameState, next.to);
          if (targetP && !reduced) {
            const burstId = animSeq++;
            set((s) => ({
              coinBursts: [...s.coinBursts.slice(-3), { id: burstId, tileIndex: targetP.position, createdAt: performance.now() }],
            }));
          }
        }
        processNextEvent();
        return;
      }

      case 'TileBought': {
        audioEngine.play('buy');
        const p = getPlayer(gameState, next.playerId);
        const tile = map.tiles[next.tileIndex];
        ui.pushToast(`${p?.name ?? 'Player'} bought ${tile?.name}`, `${map.currency}${next.price}`, 'success');
        processNextEvent();
        return;
      }

      case 'StructureChanged': {
        audioEngine.play(next.newLevel > next.oldLevel ? 'buy' : 'coin');
        processNextEvent();
        return;
      }

      case 'JailChanged': {
        if (next.inJail) {
          audioEngine.play('jail');
          const p = getPlayer(gameState, next.playerId);
          ui.pushToast(`${p?.name ?? 'Player'} sent to ${map.jailName}`, next.reason, 'warning');
        }
        processNextEvent();
        return;
      }

      case 'EventStarted': {
        audioEngine.play('card');
        ui.pushToast(next.title, next.description, 'warning');
        ui.announce(`${next.title}: ${next.description}`);
        processNextEvent();
        return;
      }

      case 'ChaosTriggered': {
        audioEngine.play(next.tone === 'positive' ? 'coin' : next.tone === 'negative' ? 'hack' : 'card');
        ui.announce(`${next.headline} ${next.title}: ${next.effectSummary}`);
        if (chaosAutoTimer !== null) {
          window.clearTimeout(chaosAutoTimer);
        }
        set({
          activeChaos: {
            id: next.id,
            headline: next.headline,
            title: next.title,
            description: next.description,
            effectSummary: next.effectSummary,
            tone: next.tone,
            targetPlayerId: next.targetPlayerId,
          },
        });
        chaosAutoTimer = window.setTimeout(() => {
          set((s) => (s.activeChaos?.id === next.id ? { activeChaos: null } : s));
        }, 5500);
        processNextEvent();
        return;
      }

      case 'IplEventTriggered': {
        audioEngine.play(next.tone === 'positive' || next.tone === 'gold' ? 'coin' : next.tone === 'negative' ? 'hack' : 'card');
        ui.announce(`${next.headline} ${next.title}: ${next.effectSummary}`);
        if (iplAutoTimer !== null) {
          window.clearTimeout(iplAutoTimer);
        }
        set({
          activeIplEvent: {
            id: next.id,
            category: next.category,
            headline: next.headline,
            title: next.title,
            description: next.description,
            effectSummary: next.effectSummary,
            tone: next.tone,
            targetPlayerId: next.targetPlayerId,
          },
        });
        iplAutoTimer = window.setTimeout(() => {
          set((s) => (s.activeIplEvent?.id === next.id ? { activeIplEvent: null } : s));
        }, 5500);
        processNextEvent();
        return;
      }

      case 'HackApplied': {
        audioEngine.play('hack');
        const h = getPlayer(gameState, next.hackerId);
        const target = getPlayer(gameState, next.targetId);
        if (next.blockedByFirewall) {
          ui.pushToast('Firewall Blocked Hack!', `${target?.name} deflected ${h?.name}'s attack`, 'info');
        } else {
          ui.pushToast(`${next.mode.toUpperCase()} Hack Deployed`, `${h?.name} targeted ${target?.name}`, 'danger');
        }
        processNextEvent();
        return;
      }

      case 'PlayerBankrupt': {
        audioEngine.play('bankrupt');
        const p = getPlayer(gameState, next.playerId);
        ui.pushToast(`${p?.name ?? 'Player'} is Bankrupt!`, undefined, 'danger');
        ui.announce(`${p?.name ?? 'Player'} declared bankruptcy.`);
        processNextEvent();
        return;
      }

      case 'PlayerLeft': {
        audioEngine.play('error');
        const p = getPlayer(gameState, next.playerId);
        ui.pushToast(
          `${p?.name ?? 'Player'} left the game`,
          'Properties were returned to the bank.',
          'warning'
        );
        ui.announce(`${p?.name ?? 'Player'} left the game.`);
        processNextEvent();
        return;
      }

      case 'GameWon': {
        audioEngine.play('win');
        const w = getPlayer(gameState, next.winnerId);
        ui.announce(`${w?.name ?? 'Player'} won the match! ${next.reason}`);
        if (!useRoomStore.getState().room) {
          clearSavedMatch();
          set({ hasSavedMatch: false });
        }
        processNextEvent();
        return;
      }

      case 'TurnChanged': {
        const nextP = getPlayer(gameState, next.playerId);
        if (nextP) {
          ui.announce(`Round ${next.round}. It is ${nextP.name}'s turn.`);
          if (!useRoomStore.getState().room) {
            saveMatch(gameState.config, gameState);
            set({ hasSavedMatch: true });
          }
        }
        processNextEvent();
        return;
      }

      case 'TradeProposed': {
        audioEngine.play('card');
        const fromP = getPlayer(gameState, next.from);
        const toP = getPlayer(gameState, next.to);
        const mySlot = useRoomStore.getState().slotId;
        const forMe = !mySlot || next.to === mySlot;
        ui.pushToast(
          forMe ? `Incoming Trade from ${fromP?.name ?? next.from}` : 'Trade Offer Sent',
          forMe ? 'Open Trade to accept, decline, or counter anytime.' : `Sent offer to ${toP?.name ?? next.to}`,
          'info'
        );
        processNextEvent();
        return;
      }

      case 'TradeCountered': {
        audioEngine.play('card');
        const fromP = getPlayer(gameState, next.from);
        const toP = getPlayer(gameState, next.to);
        ui.pushToast(
          `Counter-Offer from ${fromP?.name ?? next.from}`,
          `Updated trade terms for ${toP?.name ?? next.to}.`,
          'warning'
        );
        processNextEvent();
        return;
      }

      case 'TradeDeclined': {
        const fromP = getPlayer(gameState, next.from);
        const toP = getPlayer(gameState, next.to);
        ui.pushToast('Trade Declined', `${toP?.name ?? next.to} declined ${fromP?.name ?? next.from}'s offer.`, 'warning');
        processNextEvent();
        return;
      }

      case 'TradeCancelled': {
        const fromP = getPlayer(gameState, next.from);
        ui.pushToast('Trade Cancelled', next.reason ?? `${fromP?.name ?? next.from} withdrew an offer.`, 'info');
        processNextEvent();
        return;
      }

      case 'TradeCompleted': {
        audioEngine.play('coin');
        const fromP = getPlayer(gameState, next.from);
        const toP = getPlayer(gameState, next.to);
        ui.pushToast('Trade Completed!', `${fromP?.name ?? next.from} ↔ ${toP?.name ?? next.to}`, 'success');
        processNextEvent();
        return;
      }

      case 'AuctionEnded': {
        if (!reduced && next.winnerId) {
          const cid = animSeq++;
          set({ confettiBurstId: cid });
          window.setTimeout(() => {
            set((s) => (s.confettiBurstId === cid ? { confettiBurstId: 0 } : s));
          }, 1400);
        }
        processNextEvent();
        return;
      }

      case 'Error': {
        audioEngine.play('error');
        ui.pushToast('Action Blocked', next.message, 'danger');
        processNextEvent();
        return;
      }

      default:
        processNextEvent();
        return;
    }
  };

  return {
    screen: 'lobby',
    gameState: null,
    eventQueue: [],
    animating: false,
    diceAnim: null,
    moveAnim: null,
    activeCard: null,
    activeChaos: null,
    activeIplEvent: null,
    coinBursts: [],
    recentRolls: {},
    confettiBurstId: 0,
    lastError: null,
    engineCrashed: false,
    hasSavedMatch: Boolean(loadMatch().payload),
    pendingRollTurn: null,

    clearPendingRoll: () => set({ pendingRollTurn: null }),

    checkSavedMatch: () => {
      const res = loadMatch();
      if (res.discardedReason) {
        useUiStore.getState().pushToast('Save Discarded', res.discardedReason, 'warning');
      }
      set({ hasSavedMatch: Boolean(res.payload) });
    },

    startMatch: (config, fromUserGesture = true) => {
      clearTimers();
      audioEngine.unlock(fromUserGesture);
      const ui = useUiStore.getState();
      audioEngine.configure({ ...ui.settings, mapId: config.mapId });
      const initial = createInitialState(config);
      saveMatch(config, initial);
      ui.closeModal();
      ui.setBotThinking(null);
      document.body.dataset.state = 'playing';
      set({
        screen: 'playing',
        gameState: initial,
        eventQueue: [],
        animating: false,
        diceAnim: null,
        moveAnim: null,
        activeCard: null,
        activeChaos: null,
        activeIplEvent: null,
        coinBursts: [],
        recentRolls: {},
        confettiBurstId: 0,
        pendingRollTurn: null,
        lastError: null,
        engineCrashed: false,
        hasSavedMatch: true,
      });
    },

    resumeMatch: (fromUserGesture = true) => {
      const res = loadMatch();
      if (!res.payload) {
        set({ hasSavedMatch: false });
        return false;
      }
      clearTimers();
      audioEngine.unlock(fromUserGesture);
      const ui = useUiStore.getState();
      audioEngine.configure({ ...ui.settings, mapId: res.payload.config.mapId });
      ui.closeModal();
      document.body.dataset.state = 'playing';
      set({
        screen: 'playing',
        gameState: res.payload.state,
        eventQueue: [],
        animating: false,
        diceAnim: null,
        moveAnim: null,
        activeCard: null,
        activeChaos: null,
        activeIplEvent: null,
        coinBursts: [],
        recentRolls: {},
        confettiBurstId: 0,
        pendingRollTurn: null,
        lastError: null,
        engineCrashed: false,
        hasSavedMatch: true,
      });
      return true;
    },

    ingestServerState: (nextState, events) => {
      const prevScreen = get().screen;
      const ui = useUiStore.getState();
      audioEngine.configure({ ...ui.settings, mapId: nextState.map });
      const isReconnectOrSnap = prevScreen !== 'playing' || events.length === 0;
      if (isReconnectOrSnap) {
        clearTimers();
        ui.setBotThinking(null);
      }
      if (prevScreen !== 'playing') {
        ui.closeModal();
      }
      document.body.dataset.state = nextState.turn.phase === 'GAME_OVER' ? 'gameover' : 'playing';

      const isFreshOnlineMatch =
        events.length === 0 && nextState.turn.round === 1 && nextState.turn.turnNumber === 1 && nextState.log.length <= 1;

      set((s) => ({
        screen: 'playing',
        gameState: nextState,
        eventQueue: events.length === 0 ? [] : [...s.eventQueue, ...events],
        animating: events.length === 0 ? false : s.animating,
        diceAnim: events.length === 0 ? null : s.diceAnim,
        moveAnim: events.length === 0 ? null : s.moveAnim,
        activeCard: isFreshOnlineMatch ? null : s.activeCard,
        activeChaos: isFreshOnlineMatch ? null : s.activeChaos,
        activeIplEvent: isFreshOnlineMatch ? null : s.activeIplEvent,
        recentRolls: isFreshOnlineMatch ? {} : s.recentRolls,
        confettiBurstId: isFreshOnlineMatch ? 0 : s.confettiBurstId,
        pendingRollTurn: null,
        lastError: null,
        engineCrashed: false,
      }));
      if (events.length > 0 && !get().animating) {
        processNextEvent();
      }
    },

    returnToLobby: () => {
      clearTimers();
      useUiStore.getState().closeModal();
      useUiStore.getState().setBotThinking(null);
      document.body.dataset.state = 'title';
      set({
        screen: 'lobby',
        eventQueue: [],
        animating: false,
        diceAnim: null,
        moveAnim: null,
        activeCard: null,
        activeChaos: null,
        activeIplEvent: null,
        coinBursts: [],
        recentRolls: {},
        confettiBurstId: 0,
        pendingRollTurn: null,
        engineCrashed: false,
      });
    },

    dispatch: (action) => {
      const { gameState, animating, pendingRollTurn } = get();
      if (!gameState) return;

      const room = useRoomStore.getState().room;
      const isAuctionAction =
        action.type === 'RESOLVE_AUCTION' || action.type === 'BID' || action.type === 'PASS_BID';

      if (room) {
        if (animating && !isAuctionAction) return;
        if (action.type === 'ROLL') {
          if (pendingRollTurn === gameState.turn.turnNumber || gameState.turn.phase !== 'AWAIT_ROLL') {
            return;
          }
          set({ pendingRollTurn: gameState.turn.turnNumber });
        }
        wsClient.send({ type: 'GAME_ACTION', payload: { action } });
        return;
      }

      const isNonBlockingAction =
        isAuctionAction ||
        action.type === 'PROPOSE_TRADE' ||
        action.type === 'RESPOND_TRADE' ||
        action.type === 'CANCEL_TRADE' ||
        (action.type === 'MORTGAGE' &&
          Boolean(action.playerId && action.playerId !== gameState.turn.player)) ||
        (action.type === 'UNMORTGAGE' &&
          Boolean(action.playerId && action.playerId !== gameState.turn.player));
      if (animating && !isNonBlockingAction) return;

      try {
        let inputState = gameState;
        if (action.type === 'PROPOSE_TRADE') {
          const proposer = getPlayer(gameState, action.offer.from);
          if (proposer?.kind === 'bot') {
            inputState = {
              ...gameState,
              lastBotTradeRound: {
                ...gameState.lastBotTradeRound,
                [proposer.id]: gameState.turn.round,
              },
            };
          }
        }

        const result = applyAction(inputState, action);
        if (result.state.turn.phase === 'GAME_OVER') {
          document.body.dataset.state = 'gameover';
        }
        set((s) => ({
          gameState: result.state,
          eventQueue: [...s.eventQueue, ...result.events],
          lastError: null,
        }));
        if (!get().animating) {
          processNextEvent();
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown engine error';
        set({ engineCrashed: true, lastError: msg });
      }
    },

    completeCurrentAnimation: () => {
      if (animAdvanceTimer !== null) {
        window.clearTimeout(animAdvanceTimer);
        animAdvanceTimer = null;
      }
      set({ diceAnim: null, moveAnim: null });
      processNextEvent();
    },

    dismissCardModal: () => {
      if (cardAutoTimer !== null) {
        window.clearTimeout(cardAutoTimer);
        cardAutoTimer = null;
      }
      if (!get().activeCard) return;
      set({ activeCard: null });
      processNextEvent();
    },

    dismissChaosModal: () => {
      if (chaosAutoTimer !== null) {
        window.clearTimeout(chaosAutoTimer);
        chaosAutoTimer = null;
      }
      set({ activeChaos: null });
    },

    dismissIplEvent: () => {
      if (iplAutoTimer !== null) {
        window.clearTimeout(iplAutoTimer);
        iplAutoTimer = null;
      }
      set({ activeIplEvent: null });
    },

    skipAnimations: () => {
      clearTimers();
      const { eventQueue, gameState } = get();
      set({ diceAnim: null, moveAnim: null, activeCard: null, activeChaos: null, activeIplEvent: null, animating: false, eventQueue: [] });
      if (gameState && !useRoomStore.getState().room) {
        for (const ev of eventQueue) {
          if (ev.type === 'TurnChanged') {
            saveMatch(gameState.config, gameState);
          }
        }
      }
    },

    recoverFromSave: () => {
      const ok = get().resumeMatch();
      if (!ok) get().returnToLobby();
    },

    clearCrash: () => set({ engineCrashed: false, lastError: null }),
  };
});
