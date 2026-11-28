import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  Clock,
  History,
  Inbox,
  KeyRound,
  PlusCircle,
  Repeat,
  X,
} from 'lucide-react';
import { TokenIcon } from '../../board/TokenIcon';
import { getMapById } from '../../data/maps';
import {
  getGroupById,
  getMortgageTransferFee,
  getPlayer,
  getPlayerOwnedTiles,
  getUnmortgageCost,
  groupHasAnyStructures,
} from '../../engine/selectors';
import type { TradeOffer } from '../../engine/types';
import { useGameStore } from '../../store/gameStore';
import { useRoomStore } from '../../store/roomStore';
import { useUiStore } from '../../store/uiStore';
import { ModalShell } from './ModalShell';

type TradeTab = 'compose' | 'pending' | 'history';

export function TradeModal() {
  const gameState = useGameStore((s) => s.gameState);
  const dispatch = useGameStore((s) => s.dispatch);
  const room = useRoomStore((s) => s.room);
  const slotId = useRoomStore((s) => s.slotId);
  const activeModal = useUiStore((s) => s.activeModal);
  const closeModal = useUiStore((s) => s.closeModal);

  const isOpen = activeModal === 'trade';

  const activePlayers = useMemo(
    () => (gameState ? gameState.players.filter((p) => !p.bankrupt) : []),
    [gameState]
  );

  // In online mode, local seat owns trading; in solo mode, primary active human trades anytime
  const localHumanId = useMemo(() => {
    if (!gameState) return '';
    if (room && slotId) return slotId;
    const turnP = getPlayer(gameState, gameState.turn.player);
    if (turnP && !turnP.bankrupt && turnP.kind === 'human') return turnP.id;
    return activePlayers.find((p) => p.kind === 'human')?.id ?? activePlayers[0]?.id ?? '';
  }, [gameState, room, slotId, activePlayers]);

  const activeTrades = gameState?.activeTrades ?? [];
  const tradeHistory = gameState?.tradeHistory ?? [];

  const incomingForMe = activeTrades.filter((t) => t.status === 'pending' && t.to === localHumanId);

  const [tab, setTab] = useState<TradeTab>('compose');
  const [partnerId, setPartnerId] = useState<string>('');
  const [offerTiles, setOfferTiles] = useState<number[]>([]);
  const [requestTiles, setRequestTiles] = useState<number[]>([]);
  const [offerCards, setOfferCards] = useState<string[]>([]);
  const [requestCards, setRequestCards] = useState<string[]>([]);
  const [offerCashText, setOfferCashText] = useState<string>('0');
  const [requestCashText, setRequestCashText] = useState<string>('0');
  const [cashInputError, setCashInputError] = useState<{ offer?: string; request?: string }>({});
  const [counterTarget, setCounterTarget] = useState<TradeOffer | null>(null);
  const [confirmAcceptId, setConfirmAcceptId] = useState<string | null>(null);
  const [unmortgageByTrade, setUnmortgageByTrade] = useState<Record<string, number[]>>({});
  const submitLockRef = useRef(false);

  const sanitizeDigits = (raw: string): string => raw.replace(/[^\d]/g, '');

  const handleOfferCashChange = (raw: string) => {
    if (raw.includes('-')) {
      setCashInputError((e) => ({ ...e, offer: 'Negative amounts are not allowed.' }));
      return;
    }
    const cleaned = sanitizeDigits(raw);
    setOfferCashText(cleaned);
    setCashInputError((e) => ({ ...e, offer: undefined }));
  };

  const handleRequestCashChange = (raw: string) => {
    if (raw.includes('-')) {
      setCashInputError((e) => ({ ...e, request: 'Negative amounts are not allowed.' }));
      return;
    }
    const cleaned = sanitizeDigits(raw);
    setRequestCashText(cleaned);
    setCashInputError((e) => ({ ...e, request: undefined }));
  };

  useEffect(() => {
    if (isOpen) {
      submitLockRef.current = false;
      setConfirmAcceptId(null);
      if (!counterTarget && incomingForMe.length > 0) {
        setTab('pending');
      }
    } else {
      submitLockRef.current = false;
      setCounterTarget(null);
      setConfirmAcceptId(null);
      setCashInputError({});
    }
    // Only run on modal open/close transitions so live gameState updates never clobber partner selection
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!gameState || !isOpen) return null;

  const map = getMapById(gameState.map);
  const otherPlayers = activePlayers.filter((p) => p.id !== localHumanId);
  const sender = getPlayer(gameState, counterTarget ? counterTarget.to : localHumanId);
  const effectivePartnerId = counterTarget
    ? counterTarget.from
    : otherPlayers.some((p) => p.id === partnerId)
      ? partnerId
      : otherPlayers[0]?.id ?? '';
  const partner = getPlayer(gameState, effectivePartnerId);

  const toggleItem = <T,>(list: T[], setter: (v: T[]) => void, val: T) => {
    setter(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  const toggleTradeUnmortgage = (tradeId: string, tileIdx: number) => {
    setUnmortgageByTrade((prev) => {
      const cur = prev[tradeId] ?? [];
      return {
        ...prev,
        [tradeId]: cur.includes(tileIdx) ? cur.filter((x) => x !== tileIdx) : [...cur, tileIdx],
      };
    });
  };

  const resetDraft = () => {
    setOfferTiles([]);
    setRequestTiles([]);
    setOfferCards([]);
    setRequestCards([]);
    setOfferCashText('0');
    setRequestCashText('0');
    setCashInputError({});
    setCounterTarget(null);
  };

  const selectPartner = (nextPartnerId: string) => {
    if (!nextPartnerId || nextPartnerId === partnerId) return;
    setPartnerId(nextPartnerId);
    setRequestTiles([]);
    setRequestCards([]);
    setRequestCashText('0');
    setCashInputError((e) => ({ ...e, request: undefined }));
  };

  const startCounter = (offer: TradeOffer) => {
    setCounterTarget(offer);
    setPartnerId(offer.from);
    setOfferTiles(offer.requestTiles);
    setRequestTiles(offer.offerTiles);
    setOfferCards(offer.requestCards);
    setRequestCards(offer.offerCards);
    setOfferCashText(String(offer.requestCash));
    setRequestCashText(String(offer.offerCash));
    setCashInputError({});
    setTab('compose');
  };

  const senderTiles = sender ? getPlayerOwnedTiles(gameState, sender.id) : [];
  const partnerTiles = partner ? getPlayerOwnedTiles(gameState, partner.id) : [];
  const senderGooj = sender ? sender.cards.filter((c) => c.kind === 'gooj') : [];
  const partnerGooj = partner ? partner.cards.filter((c) => c.kind === 'gooj') : [];

  const offerCash = offerCashText === '' ? 0 : Math.floor(Number(offerCashText) || 0);
  const requestCash = requestCashText === '' ? 0 : Math.floor(Number(requestCashText) || 0);
  const offerExceeds = Boolean(sender && offerCash > sender.cash);
  const requestExceeds = Boolean(partner && requestCash > partner.cash);

  const hasContent =
    offerTiles.length > 0 ||
    requestTiles.length > 0 ||
    offerCash > 0 ||
    requestCash > 0 ||
    offerCards.length > 0 ||
    requestCards.length > 0;
  const cashValid = Boolean(
    sender &&
      partner &&
      !cashInputError.offer &&
      !cashInputError.request &&
      offerCash >= 0 &&
      offerCash <= sender.cash &&
      requestCash >= 0 &&
      requestCash <= partner.cash
  );

  const debtLocked = Boolean(
    gameState.turn.phase === 'DEBT' &&
      gameState.pending.debt &&
      (gameState.pending.debt.debtor === sender?.id || gameState.pending.debt.debtor === partner?.id)
  );

  const handleSubmitOffer = () => {
    if (submitLockRef.current) return;
    if (!sender || !partner || sender.id === partner.id || !hasContent || !cashValid || debtLocked) return;
    submitLockRef.current = true;
    const payload = {
      from: sender.id,
      to: partner.id,
      offerTiles,
      offerCash,
      offerCards,
      requestTiles,
      requestCash,
      requestCards,
    };
    if (counterTarget) {
      dispatch({
        type: 'RESPOND_TRADE',
        tradeId: counterTarget.id,
        expectedVersion: counterTarget.version,
        actorId: sender.id,
        accept: false,
        counter: payload,
      });
    } else {
      dispatch({ type: 'PROPOSE_TRADE', offer: payload });
    }
    resetDraft();
    setTab('pending');
    window.setTimeout(() => {
      submitLockRef.current = false;
    }, 250);
  };

  const renderTilePicker = (
    ownerTiles: number[],
    selected: number[],
    setter: (v: number[]) => void
  ) => (
    <div className="max-h-36 space-y-1 overflow-y-auto pr-1 kmit-scroll">
      {ownerTiles.length === 0 && (
        <div className="py-3 text-center text-[11px] text-stone-400">No properties owned</div>
      )}
      {ownerTiles.map((idx) => {
        const tile = map.tiles[idx];
        const owned = gameState.tiles[idx];
        const group = tile.group ? getGroupById(map, tile.group) : undefined;
        const blocked = Boolean(tile.group && groupHasAnyStructures(gameState, tile.group));
        const checked = selected.includes(idx);
        return (
          <button
            key={idx}
            type="button"
            disabled={blocked}
            onClick={() => toggleItem(selected, setter, idx)}
            title={
              blocked
                ? 'Sell all structures in this color set before trading this property'
                : owned.mortgaged
                  ? `Mortgaged (10% fee on transfer: ${map.currency}${getMortgageTransferFee(tile)})`
                  : tile.name
            }
            className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors ${
              blocked
                ? 'cursor-not-allowed border-stone-100 bg-stone-50 text-stone-400'
                : checked
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold'
                  : 'border-stone-200 bg-white text-stone-800 hover:border-stone-300'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-sm"
                style={{ backgroundColor: group?.color ?? '#78716C' }}
              />
              <span className="truncate">{tile.name}</span>
            </span>
            <span className="ml-2 shrink-0 text-[10px] text-stone-500">
              {blocked ? 'Has Buildings' : owned.mortgaged ? 'MTG' : tile.price ? `${map.currency}${tile.price}` : ''}
            </span>
          </button>
        );
      })}
    </div>
  );

  const netCashDelta = requestCash - offerCash;

  const statusBadgeClass = (status: TradeOffer['status']) => {
    switch (status) {
      case 'accepted':
        return 'bg-emerald-100 text-emerald-800';
      case 'rejected':
        return 'bg-rose-100 text-rose-800';
      case 'cancelled':
        return 'bg-stone-200 text-stone-700';
      case 'expired':
        return 'bg-amber-100 text-amber-800';
      default:
        return 'bg-sky-100 text-sky-800';
    }
  };

  return (
    <ModalShell
      title="Anytime Trading Hub"
      subtitle="Negotiate, counter, and settle deals at any point — never interrupts the active turn."
      onClose={() => {
        resetDraft();
        closeModal();
      }}
      maxWidthClass="max-w-3xl"
    >
      {/* Top Tabs */}
      <div className="mb-4 flex flex-wrap items-center gap-1.5 rounded-xl bg-stone-100 p-1 text-xs">
        <button
          type="button"
          onClick={() => setTab('compose')}
          className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-bold transition-colors ${
            tab === 'compose' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <PlusCircle className="h-3.5 w-3.5 text-emerald-600" />
          <span>{counterTarget ? 'Edit Counter-Offer' : 'Propose Trade'}</span>
        </button>

        <button
          type="button"
          data-testid="trade-tab-pending"
          onClick={() => setTab('pending')}
          className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-bold transition-colors ${
            tab === 'pending' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <Inbox className="h-3.5 w-3.5 text-sky-600" />
          <span>Pending Offers</span>
          {activeTrades.length > 0 && (
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-black text-white ${
                incomingForMe.length > 0 ? 'bg-rose-600' : 'bg-stone-600'
              }`}
            >
              {activeTrades.length}
            </span>
          )}
        </button>

        <button
          type="button"
          data-testid="trade-tab-history"
          onClick={() => setTab('history')}
          className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-bold transition-colors ${
            tab === 'history' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <History className="h-3.5 w-3.5 text-stone-500" />
          <span>History ({tradeHistory.length})</span>
        </button>
      </div>

      {/* TAB 1: Compose / Counter Offer */}
      {tab === 'compose' && sender && partner && (
        <div className="space-y-4">
          {!counterTarget ? (
            <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50/70 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-stone-700">Select Trade Partner:</span>
                <span className="text-[11px] text-stone-500">
                  Acting as: <strong className="text-stone-900">{sender.name}</strong> ({map.currency}{sender.cash.toLocaleString()})
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3" role="radiogroup" aria-label="Trade partners">
                {otherPlayers.map((p) => {
                  const selected = p.id === effectivePartnerId;
                  const pTileCount = getPlayerOwnedTiles(gameState, p.id).length;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      data-testid={`trade-partner-btn-${p.id}`}
                      onClick={() => selectPartner(p.id)}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all ${
                        selected
                          ? 'border-emerald-500 bg-emerald-50/90 ring-2 ring-emerald-500/20 shadow-2xs'
                          : 'border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white shadow-2xs"
                          style={{ backgroundColor: p.color }}
                        >
                          <TokenIcon token={p.token} className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-bold text-stone-900">
                            {p.name}
                            {p.takenOverByBot && (
                              <span className="ml-1 rounded bg-amber-100 px-1 py-0.5 text-[9px] font-bold text-amber-800">
                                Offline/Bot
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-stone-500 tabular-nums">
                            {map.currency}{p.cash.toLocaleString()} · {pTileCount} props
                          </div>
                        </div>
                      </div>
                      {selected && <Check className="h-4 w-4 shrink-0 text-emerald-600" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-950">
              <span>
                Countering offer from <strong>{partner.name}</strong> (Counter {counterTarget.counterCount + 1}/2)
              </span>
              <button
                type="button"
                onClick={resetDraft}
                className="font-bold text-amber-800 underline hover:text-amber-950"
              >
                Cancel Counter
              </button>
            </div>
          )}

          {debtLocked && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800">
              Asset transfers are paused while a participant resolves an active debt.
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {/* You Offer */}
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/35 p-3.5">
              <div className="mb-2 flex items-center justify-between text-xs font-bold">
                <span className="text-emerald-800">{sender.name} Offers</span>
                <span className="text-stone-500 tabular-nums">
                  Cash: {map.currency}{sender.cash.toLocaleString()}
                </span>
              </div>
              {renderTilePicker(senderTiles, offerTiles, setOfferTiles)}
              {senderGooj.length > 0 && (
                <div className="mt-2 space-y-1">
                  {senderGooj.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleItem(offerCards, setOfferCards, c.id)}
                      className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                        offerCards.includes(c.id)
                          ? 'border-emerald-500 bg-emerald-50 font-semibold text-emerald-900'
                          : 'border-stone-200 bg-white text-stone-700'
                      }`}
                    >
                      <KeyRound className="h-3 w-3" />
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="mt-3 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <label htmlFor="trade-offer-cash-input" className="font-semibold text-stone-600">
                    Offer Cash ({map.currency}):
                  </label>
                  <input
                    id="trade-offer-cash-input"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    data-testid="trade-offer-cash"
                    value={offerCashText}
                    onChange={(e) => handleOfferCashChange(e.target.value)}
                    placeholder="0"
                    className={`w-32 rounded-lg border bg-white px-2.5 py-1.5 text-right text-xs font-bold tabular-nums focus:outline-none ${
                      offerExceeds || cashInputError.offer
                        ? 'border-rose-500 text-rose-700 ring-1 ring-rose-500/30'
                        : 'border-stone-200 text-stone-900 focus:border-emerald-500'
                    }`}
                  />
                </div>
                {(cashInputError.offer || offerExceeds) && (
                  <p data-testid="trade-offer-cash-error" className="text-right text-[11px] font-semibold text-rose-600">
                    {cashInputError.offer ?? `Exceeds ${sender.name}'s balance (${map.currency}${sender.cash.toLocaleString()})`}
                  </p>
                )}
              </div>
            </div>

            {/* You Request */}
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/35 p-3.5">
              <div className="mb-2 flex items-center justify-between text-xs font-bold">
                <span className="text-amber-900">{partner.name} Gives</span>
                <span className="text-stone-500 tabular-nums">
                  Cash: {map.currency}{partner.cash.toLocaleString()}
                </span>
              </div>
              {renderTilePicker(partnerTiles, requestTiles, setRequestTiles)}
              {partnerGooj.length > 0 && (
                <div className="mt-2 space-y-1">
                  {partnerGooj.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleItem(requestCards, setRequestCards, c.id)}
                      className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                        requestCards.includes(c.id)
                          ? 'border-amber-500 bg-amber-50 font-semibold text-amber-900'
                          : 'border-stone-200 bg-white text-stone-700'
                      }`}
                    >
                      <KeyRound className="h-3 w-3" />
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="mt-3 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <label htmlFor="trade-request-cash-input" className="font-semibold text-stone-600">
                    Request Cash ({map.currency}):
                  </label>
                  <input
                    id="trade-request-cash-input"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    data-testid="trade-request-cash"
                    value={requestCashText}
                    onChange={(e) => handleRequestCashChange(e.target.value)}
                    placeholder="0"
                    className={`w-32 rounded-lg border bg-white px-2.5 py-1.5 text-right text-xs font-bold tabular-nums focus:outline-none ${
                      requestExceeds || cashInputError.request
                        ? 'border-rose-500 text-rose-700 ring-1 ring-rose-500/30'
                        : 'border-stone-200 text-stone-900 focus:border-amber-500'
                    }`}
                  />
                </div>
                {(cashInputError.request || requestExceeds) && (
                  <p data-testid="trade-request-cash-error" className="text-right text-[11px] font-semibold text-rose-600">
                    {cashInputError.request ?? `Exceeds ${partner.name}'s balance (${map.currency}${partner.cash.toLocaleString()})`}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Pre-Send Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 px-4 py-2.5 text-xs">
            <div className="space-y-0.5 text-stone-700">
              <div className="font-bold text-stone-900">
                Summary: {offerTiles.length} prop{offerTiles.length === 1 ? '' : 's'} + {map.currency}{offerCash} ⇄ {requestTiles.length} prop{requestTiles.length === 1 ? '' : 's'} + {map.currency}{requestCash}
              </div>
              <div className="text-[11px] text-stone-500 tabular-nums">
                Net Cash for {sender.name}:{' '}
                <strong className={netCashDelta >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                  {netCashDelta >= 0 ? `+${map.currency}${netCashDelta}` : `-${map.currency}${Math.abs(netCashDelta)}`}
                </strong>
              </div>
            </div>

            <button
              type="button"
              data-testid="trade-submit-btn"
              disabled={!hasContent || !cashValid || debtLocked}
              onClick={handleSubmitOffer}
              className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
                hasContent && cashValid && !debtLocked
                  ? 'bg-stone-900 text-white hover:bg-stone-800 shadow-xs'
                  : 'cursor-not-allowed bg-stone-200 text-stone-400'
              }`}
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              <span>{counterTarget ? 'Send Counter-Offer' : 'Send Trade Offer'}</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: Pending Offers */}
      {tab === 'pending' && (
        <div className="max-h-[56vh] space-y-3 overflow-y-auto pr-1 kmit-scroll">
          {activeTrades.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-200 py-10 text-center text-xs text-stone-400">
              No pending trade offers right now. Switch to <strong>Propose Trade</strong> to make a deal!
            </div>
          ) : (
            activeTrades.map((offer) => {
              const fromP = getPlayer(gameState, offer.from);
              const toP = getPlayer(gameState, offer.to);
              if (!fromP || !toP) return null;
              const isRecipient = toP.id === localHumanId && toP.kind === 'human' && !toP.takenOverByBot;
              const isSender = fromP.id === localHumanId && fromP.kind === 'human' && !fromP.takenOverByBot;
              const mortgagedIn = offer.offerTiles.filter((idx) => gameState.tiles[idx]?.mortgaged);
              const selectedUnmtg = unmortgageByTrade[offer.id] ?? [];
              const netForRecipient = offer.offerCash - offer.requestCash;

              return (
                <div
                  key={offer.id}
                  data-testid={`pending-trade-${offer.id}`}
                  className="rounded-xl border border-stone-200 bg-white p-3.5 shadow-2xs space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-2">
                    <div className="flex items-center gap-2 font-bold text-stone-900">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: fromP.color }} />
                      <span>{fromP.name}</span>
                      <span className="text-stone-400">→</span>
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: toP.color }} />
                      <span>{toP.name}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-stone-500">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="h-3 w-3" />
                        R{offer.createdRound} · #{offer.createdSeq}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadgeClass(offer.status)}`}>
                        {offer.status}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div className="rounded-lg bg-emerald-50/70 p-2.5">
                      <div className="mb-1 text-[11px] font-bold text-emerald-900">{fromP.name} Gives</div>
                      {offer.offerCash > 0 && (
                        <div className="font-bold text-stone-900 tabular-nums">
                          {map.currency}{offer.offerCash} Cash
                        </div>
                      )}
                      {offer.offerTiles.map((idx) => (
                        <div key={idx} className="text-stone-700">
                          • {map.tiles[idx]?.name} {gameState.tiles[idx]?.mortgaged ? '(Mortgaged)' : ''}
                        </div>
                      ))}
                      {offer.offerCards.length > 0 && (
                        <div className="text-emerald-800">• {offer.offerCards.length}× Jail Free Card</div>
                      )}
                      {offer.offerCash === 0 && offer.offerTiles.length === 0 && offer.offerCards.length === 0 && (
                        <div className="text-stone-400">Nothing</div>
                      )}
                    </div>

                    <div className="rounded-lg bg-amber-50/70 p-2.5">
                      <div className="mb-1 text-[11px] font-bold text-amber-900">{toP.name} Gives</div>
                      {offer.requestCash > 0 && (
                        <div className="font-bold text-stone-900 tabular-nums">
                          {map.currency}{offer.requestCash} Cash
                        </div>
                      )}
                      {offer.requestTiles.map((idx) => (
                        <div key={idx} className="text-stone-700">
                          • {map.tiles[idx]?.name} {gameState.tiles[idx]?.mortgaged ? '(Mortgaged)' : ''}
                        </div>
                      ))}
                      {offer.requestCards.length > 0 && (
                        <div className="text-amber-800">• {offer.requestCards.length}× Jail Free Card</div>
                      )}
                      {offer.requestCash === 0 && offer.requestTiles.length === 0 && offer.requestCards.length === 0 && (
                        <div className="text-stone-400">Nothing</div>
                      )}
                    </div>
                  </div>

                  {isRecipient && mortgagedIn.length > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-[11px] text-amber-950">
                      <div className="font-bold mb-1">Mortgaged Transfers (10% fee unless unmortgaged now):</div>
                      {mortgagedIn.map((idx) => (
                        <label key={idx} className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selectedUnmtg.includes(idx)}
                            onChange={() => toggleTradeUnmortgage(offer.id, idx)}
                          />
                          <span>
                            Unmortgage {map.tiles[idx]?.name} ({map.currency}{getUnmortgageCost(map.tiles[idx])})
                          </span>
                        </label>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-stone-500 tabular-nums">
                      Net Cash to {toP.name}:{' '}
                      <strong className={netForRecipient >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                        {netForRecipient >= 0 ? `+${map.currency}${netForRecipient}` : `-${map.currency}${Math.abs(netForRecipient)}`}
                      </strong>
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {isSender && (
                        <button
                          type="button"
                          onClick={() =>
                            dispatch({ type: 'CANCEL_TRADE', tradeId: offer.id, actorId: fromP.id })
                          }
                          className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 font-semibold text-stone-700 hover:bg-stone-100"
                        >
                          Cancel Offer
                        </button>
                      )}

                      {isRecipient && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              dispatch({
                                type: 'RESPOND_TRADE',
                                tradeId: offer.id,
                                expectedVersion: offer.version,
                                actorId: toP.id,
                                accept: false,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-3 py-1.5 font-semibold text-stone-700 hover:bg-stone-50"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Reject</span>
                          </button>

                          {offer.counterCount < 2 && (
                            <button
                              type="button"
                              onClick={() => startCounter(offer)}
                              className="inline-flex items-center gap-1 rounded-lg bg-stone-800 px-3 py-1.5 font-semibold text-white hover:bg-stone-700"
                            >
                              <Repeat className="h-3.5 w-3.5" />
                              <span>Counter</span>
                            </button>
                          )}

                          {confirmAcceptId === offer.id ? (
                            <button
                              type="button"
                              data-testid={`confirm-accept-${offer.id}`}
                              onClick={() => {
                                dispatch({
                                  type: 'RESPOND_TRADE',
                                  tradeId: offer.id,
                                  expectedVersion: offer.version,
                                  actorId: toP.id,
                                  accept: true,
                                  unmortgageTiles: selectedUnmtg,
                                });
                                setConfirmAcceptId(null);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 font-bold text-white shadow-xs hover:bg-emerald-600"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Confirm Accept</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              data-testid={`accept-trade-${offer.id}`}
                              onClick={() => setConfirmAcceptId(offer.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-500"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Accept</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: Trade History */}
      {tab === 'history' && (
        <div className="max-h-[56vh] space-y-2 overflow-y-auto pr-1 kmit-scroll">
          {tradeHistory.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-200 py-10 text-center text-xs text-stone-400">
              No completed, declined, or cancelled trades yet.
            </div>
          ) : (
            tradeHistory.map((item) => {
              const fromP = getPlayer(gameState, item.from);
              const toP = getPlayer(gameState, item.to);
              return (
                <div
                  key={`${item.id}_${item.resolvedSeq ?? 0}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-1.5 font-bold text-stone-900">
                      <span>{fromP?.name ?? item.from}</span>
                      <span className="text-stone-400">↔</span>
                      <span>{toP?.name ?? item.to}</span>
                      <span className="text-[10px] font-normal text-stone-400 tabular-nums">
                        · R{item.createdRound} · #{item.resolvedSeq ?? item.createdSeq}
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-600">
                      {item.offerTiles.map((i) => map.tiles[i]?.name).join(', ') || '0 props'}
                      {item.offerCash > 0 ? ` + ${map.currency}${item.offerCash}` : ''}
                      {' ⇄ '}
                      {item.requestTiles.map((i) => map.tiles[i]?.name).join(', ') || '0 props'}
                      {item.requestCash > 0 ? ` + ${map.currency}${item.requestCash}` : ''}
                    </div>
                    {item.reason && item.status !== 'accepted' && (
                      <div className="text-[10px] text-stone-400">{item.reason}</div>
                    )}
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${statusBadgeClass(item.status)}`}>
                    {item.status}
                  </span>
                </div>
              );
            })
          )}
        </div>
      )}
    </ModalShell>
  );
}
