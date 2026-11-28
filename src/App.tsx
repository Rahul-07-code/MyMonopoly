import { useEffect, useMemo } from 'react';
import { createDefaultSlots, DEFAULT_HOUSE_RULES } from './data/constants';
import { getMapById } from './data/maps';
import type { MapId } from './engine/types';
import { useBotDriver } from './hooks/useBotDriver';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useTurnTimer } from './hooks/useTurnTimer';
import { KMIT_MAP_ID } from './kmit/kmitTheme';
import { IPL_MAP_ID } from './ipl/iplTheme';
import { getRoomCodeFromUrl } from './network/roomCode';
import { audioEngine } from './services/audio';
import { t } from './services/strings';
import { useGameStore } from './store/gameStore';
import { loadSavedSession, useRoomStore } from './store/roomStore';
import { useUiStore } from './store/uiStore';
import { Hud } from './ui/Hud';
import { Lobby } from './ui/Lobby';
import { AuctionModal } from './ui/modals/AuctionModal';
import { CardModal } from './ui/modals/CardModal';
import { DebtModal } from './ui/modals/DebtModal';
import { ErrorBoundary } from './ui/modals/ErrorBoundary';
import { HackModal } from './ui/modals/HackModal';
import { HowToPlayModal } from './ui/modals/HowToPlayModal';
import { KmitChaosBanner } from './ui/modals/KmitChaosBanner';
import { IplEventBanner } from './ui/modals/IplEventBanner';
import { LeaveGameModal } from './ui/modals/LeaveGameModal';
import { ModalShell } from './ui/modals/ModalShell';
import { PropertyModal } from './ui/modals/PropertyModal';
import { SettingsModal } from './ui/modals/SettingsModal';
import { TradeModal } from './ui/modals/TradeModal';
import { WinModal } from './ui/modals/WinModal';

function GameShell({ debugMode }: { debugMode: boolean }) {
  const screen = useGameStore((s) => s.screen);
  const gameState = useGameStore((s) => s.gameState);
  const engineCrashed = useGameStore((s) => s.engineCrashed);
  const lastError = useGameStore((s) => s.lastError);
  const recoverFromSave = useGameStore((s) => s.recoverFromSave);
  const returnToLobby = useGameStore((s) => s.returnToLobby);
  const checkSavedMatch = useGameStore((s) => s.checkSavedMatch);
  const startMatch = useGameStore((s) => s.startMatch);
  const initSocket = useRoomStore((s) => s.initSocket);
  const tryAutoReconnect = useRoomStore((s) => s.tryAutoReconnect);
  const settings = useUiStore((s) => s.settings);

  useBotDriver();
  useKeyboardShortcuts();
  const { secondsLeft, totalSeconds } = useTurnTimer();

  useEffect(() => {
    const unlockOnce = () => {
      audioEngine.unlock(true);
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

  useEffect(() => {
    document.body.dataset.state = 'title';
    checkSavedMatch();
    initSocket();

    const params = new URLSearchParams(window.location.search);
    const urlRoom = getRoomCodeFromUrl();
    const savedSess = loadSavedSession();
    if (savedSess && (!urlRoom || urlRoom === savedSess.roomCode)) {
      tryAutoReconnect();
      return;
    }

    if (params.get('autostart') === '1') {
      const rawMap = params.get('map') as MapId | null;
      const mapId: MapId =
        rawMap && ['metros', 'india', 'neotokyo', 'island', KMIT_MAP_ID, IPL_MAP_ID].includes(rawMap)
          ? rawMap
          : 'metros';
      const mapDef = getMapById(mapId);
      const slots = createDefaultSlots();
      const seedParam = Number(params.get('seed'));
      startMatch(
        {
          mapId,
          seed: Number.isFinite(seedParam) && seedParam > 0 ? seedParam : 2026,
          turnOrder: 'random',
          houseRules: {
            ...DEFAULT_HOUSE_RULES,
            startingCash: mapDef.defaultStartingCash,
            salary: mapDef.defaultSalary,
            roundLimit: mapDef.defaultRoundLimit,
          },
          slots,
        },
        false
      );
    }
  }, [checkSavedMatch, initSocket, startMatch, tryAutoReconnect]);

  useEffect(() => {
    audioEngine.configure({
      ...settings,
      mapId: gameState?.map ?? 'metros',
    });
    document.documentElement.classList.toggle('high-contrast', settings.highContrast);
    document.documentElement.style.fontSize = `${settings.uiScale}%`;
  }, [settings, gameState?.map]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#F6F5F1] text-stone-900">
      {screen === 'lobby' ? (
        <Lobby />
      ) : (
        <>
          <Hud secondsLeft={secondsLeft} totalSeconds={totalSeconds} debugMode={debugMode} />
          <PropertyModal />
          <AuctionModal />
          <TradeModal />
          <DebtModal />
          <CardModal />
          <HackModal />
          <KmitChaosBanner />
          <IplEventBanner />
          <WinModal />
        </>
      )}

      <HowToPlayModal />
      <LeaveGameModal />
      <SettingsModal />

      {engineCrashed && (
        <ModalShell
          title={t('error.recoveryTitle')}
          subtitle={lastError ?? undefined}
          closable={false}
          maxWidthClass="max-w-md"
        >
          <p className="text-xs leading-relaxed text-stone-600">{t('error.recoveryBody')}</p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={returnToLobby}
              className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              {t('error.returnLobby')}
            </button>
            <button
              type="button"
              onClick={recoverFromSave}
              className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-bold text-white hover:bg-stone-800"
            >
              {t('error.reloadSave')}
            </button>
          </div>
        </ModalShell>
      )}
    </div>
  );
}

export default function App() {
  const recoverFromSave = useGameStore((s) => s.recoverFromSave);
  const returnToLobby = useGameStore((s) => s.returnToLobby);
  const debugMode = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).get('debug') === '1';
    } catch {
      return false;
    }
  }, []);

  return (
    <ErrorBoundary onReloadSave={recoverFromSave} onReturnLobby={returnToLobby}>
      <GameShell debugMode={debugMode} />
    </ErrorBoundary>
  );
}
