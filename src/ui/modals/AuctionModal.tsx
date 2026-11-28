import { useEffect, useMemo, useState } from 'react';
import { Gavel, Keyboard, Timer, Zap } from 'lucide-react';
import { getMapById } from '../../data/maps';
import { getGroupById, getPlayer } from '../../engine/selectors';
import { FALLBACK_IMAGE_PATH, getContrastTextColor, getPropertyVisual } from '../../mapThemes';
import { audioEngine } from '../../services/audio';
import { t } from '../../services/strings';
import { useGameStore } from '../../store/gameStore';
import { useRoomStore } from '../../store/roomStore';
import { ModalShell } from './ModalShell';

interface HotkeyPair {
  bid: string;
  pass: string;
}

const HUMAN_HOTKEYS: HotkeyPair[] = [
  { bid: 'Q', pass: 'W' },
  { bid: 'I', pass: 'O' },
  { bid: 'Z', pass: 'X' },
  { bid: 'N', pass: 'M' },
];

export function AuctionModal() {
  const gameState = useGameStore((s) => s.gameState);
  const dispatch = useGameStore((s) => s.dispatch);
  const animating = useGameStore((s) => s.animating);
  const room = useRoomStore((s) => s.room);
  const slotId = useRoomStore((s) => s.slotId);
  const serverDeadlineMs = useRoomStore((s) => s.serverDeadlineMs);
  const serverTimerKind = useRoomStore((s) => s.serverTimerKind);

  const auction = gameState?.turn.phase === 'AUCTION' ? gameState.pending.auction : undefined;
  const [secondsLeft, setSecondsLeft] = useState(8);
  const [autoBidCaps, setAutoBidCaps] = useState<Record<string, number>>({});
  const [capDrafts, setCapDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    setAutoBidCaps({});
    setCapDrafts({});
  }, [auction?.tileIndex]);

  // Online mode: track authoritative server countdown
  useEffect(() => {
    if (!room || !auction) return;
    const update = () => {
      if (serverTimerKind === 'auction' && serverDeadlineMs) {
        setSecondsLeft(Math.max(0, Math.ceil((serverDeadlineMs - Date.now()) / 1000)));
      }
    };
    update();
    const id = window.setInterval(update, 350);
    return () => window.clearInterval(id);
  }, [room, auction, serverDeadlineMs, serverTimerKind]);

  // Solo mode: local countdown
  useEffect(() => {
    if (room || !auction) return;
    setSecondsLeft(auction.highestBid > 0 ? 5 : 8);
  }, [room, auction?.tileIndex, auction?.highestBid, auction?.highestBidder]);

  useEffect(() => {
    if (room || !auction || animating) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.setTimeout(() => dispatch({ type: 'RESOLVE_AUCTION' }), 0);
          return 0;
        }
        if (prev <= 4) audioEngine.play('auctionTick');
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [room, auction?.tileIndex, auction?.highestBid, animating, dispatch]);

  const solventHumans = useMemo(() => {
    if (!gameState) return [];
    return gameState.players.filter((p) => {
      if (p.bankrupt || p.kind !== 'human' || p.takenOverByBot) return false;
      if (room && slotId) return p.id === slotId;
      return true;
    });
  }, [gameState, room, slotId]);

  const minNext = auction
    ? Math.max(auction.minIncrement, auction.highestBid + auction.minIncrement)
    : 10;

  useEffect(() => {
    if (!gameState || !auction || animating) return;

    const eligibleAuto = solventHumans.find((p) => {
      const cap = autoBidCaps[p.id];
      if (!cap || cap <= 0) return false;
      if (auction.passedPlayers.includes(p.id)) return false;
      if (auction.highestBidder === p.id) return false;
      return minNext <= Math.min(cap, p.cash);
    });

    if (!eligibleAuto) return;

    const id = window.setTimeout(() => {
      dispatch({ type: 'BID', player: eligibleAuto.id, amount: minNext });
    }, 340);
    return () => window.clearTimeout(id);
  }, [gameState, auction, animating, solventHumans, autoBidCaps, minNext, dispatch]);

  useEffect(() => {
    if (!gameState || !auction) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      const key = e.key.toUpperCase();
      for (let i = 0; i < Math.min(solventHumans.length, HUMAN_HOTKEYS.length); i++) {
        const human = solventHumans[i];
        const pair = HUMAN_HOTKEYS[i];
        const passed = auction.passedPlayers.includes(human.id);
        const isLead = auction.highestBidder === human.id;
        if (passed) continue;

        if (key === pair.bid) {
          e.preventDefault();
          if (!isLead && human.cash >= minNext) {
            dispatch({ type: 'BID', player: human.id, amount: minNext });
          }
          return;
        }
        if (key === pair.pass) {
          e.preventDefault();
          setAutoBidCaps((prev) => {
            if (!(human.id in prev)) return prev;
            const next = { ...prev };
            delete next[human.id];
            return next;
          });
          dispatch({ type: 'PASS_BID', player: human.id });
          return;
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, auction, solventHumans, minNext, dispatch]);

  if (!gameState || !auction) return null;
  const map = getMapById(gameState.map);
  const tile = map.tiles[auction.tileIndex];
  const group = tile?.group ? getGroupById(map, tile.group) : undefined;
  const leader = auction.highestBidder ? getPlayer(gameState, auction.highestBidder) : undefined;
  const activeTurnPlayer = getPlayer(gameState, gameState.turn.player);

  const toggleAutoCap = (playerId: string, cash: number) => {
    if (autoBidCaps[playerId]) {
      setAutoBidCaps((prev) => {
        const next = { ...prev };
        delete next[playerId];
        return next;
      });
      return;
    }
    const raw = Number(capDrafts[playerId]);
    const defaultCap = Math.min(cash, Math.max(minNext + 50, tile?.price ?? minNext + 50));
    const parsed = Number.isFinite(raw) && raw >= minNext ? Math.min(raw, cash) : defaultCap;
    if (parsed < minNext) return;
    setCapDrafts((prev) => ({ ...prev, [playerId]: String(parsed) }));
    setAutoBidCaps((prev) => ({ ...prev, [playerId]: parsed }));
  };

  return (
    <ModalShell
      title={t('modal.auction.title')}
      subtitle={`${tile?.name ?? 'Property'} · List ${map.currency}${tile?.price ?? 0}${
        activeTurnPlayer ? ` · Turn resumes: ${activeTurnPlayer.name}` : ''
      }`}
      closable={false}
      maxWidthClass={solventHumans.length > 1 ? 'max-w-2xl' : 'max-w-lg'}
    >
      {(() => {
        const visual = tile ? getPropertyVisual(map.id, tile) : null;
        return visual ? (
          <div className="relative mb-3 h-28 w-full overflow-hidden rounded-xl border border-stone-200 bg-stone-100">
            <img
              src={visual.imagePath}
              alt={visual.landmarkCaption}
              onError={(e) => {
                if (e.currentTarget.src !== FALLBACK_IMAGE_PATH) {
                  e.currentTarget.src = FALLBACK_IMAGE_PATH;
                }
              }}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-stone-950/20 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-2.5 text-white">
              <div>
                <div className="text-[10px] font-semibold text-amber-300">{visual.locationLabel}</div>
                <div className="text-xs font-extrabold leading-tight">{visual.title}</div>
              </div>
              <span className="rounded bg-black/50 px-2 py-0.5 text-[10px] font-bold">
                {visual.landmarkCaption}
              </span>
            </div>
          </div>
        ) : null;
      })()}

      {group && (
        <div
          className="mb-3 flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-extrabold uppercase"
          style={{
            backgroundColor: group.color,
            color: getContrastTextColor(group.color),
          }}
        >
          <span>{group.name}</span>
          <span>{tile.name}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-stone-50 p-3.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">Highest Bid</div>
          <div className="mt-1 text-2xl font-extrabold text-stone-900 tabular-nums">
            {auction.highestBid > 0 ? `${map.currency}${auction.highestBid}` : 'No bids yet'}
          </div>
          <div className="mt-0.5 text-xs text-stone-600">
            {leader ? `Leader: ${leader.name}` : `Opening min: ${map.currency}${minNext}`}
          </div>
        </div>

        <div className="flex flex-col items-center justify-center rounded-xl bg-stone-50 p-3.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
            <Timer className="h-3.5 w-3.5 text-amber-600" />
            <span>Time Remaining</span>
          </div>
          <div
            className={`mt-1 text-3xl font-extrabold tabular-nums ${
              secondsLeft <= 3 ? 'text-rose-600' : 'text-stone-900'
            }`}
          >
            {secondsLeft}s
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {gameState.players
          .filter((p) => !p.bankrupt)
          .map((p) => {
            const passed = auction.passedPlayers.includes(p.id);
            const isLead = auction.highestBidder === p.id;
            const isBot = p.kind === 'bot' || p.takenOverByBot;
            return (
              <span
                key={p.id}
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                  isLead
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : passed
                      ? 'border-stone-200 bg-stone-50 text-stone-400 line-through'
                      : 'border-stone-200 bg-white text-stone-700'
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
                <span>{p.name}</span>
                {isBot && <span className="text-[10px] text-stone-400">AI</span>}
                <span className="text-[10px] text-stone-500 tabular-nums">
                  {map.currency}
                  {p.cash}
                </span>
              </span>
            );
          })}
      </div>

      {solventHumans.length > 0 ? (
        <div className="mt-4 space-y-2.5">
          <div className="flex items-center justify-between text-[11px] text-stone-500">
            <span className="font-bold uppercase tracking-wider">Bidding Controls</span>
            <span className="flex items-center gap-1">
              <Keyboard className="h-3.5 w-3.5 text-stone-400" />
              <span>Hotkeys active</span>
            </span>
          </div>

          <div className={`grid gap-2.5 ${solventHumans.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
            {solventHumans.map((human, idx) => {
              const passed = auction.passedPlayers.includes(human.id);
              const isLead = auction.highestBidder === human.id;
              const hotkey = HUMAN_HOTKEYS[idx];
              const activeCap = autoBidCaps[human.id];
              const draftVal =
                capDrafts[human.id] ??
                String(Math.min(human.cash, Math.max(minNext + 50, tile?.price ?? minNext + 50)));

              return (
                <div
                  key={human.id}
                  data-testid={`auction-bidder-${human.id}`}
                  className={`rounded-xl border p-3.5 ${
                    passed
                      ? 'border-stone-200 bg-stone-50 opacity-60'
                      : isLead
                        ? 'border-emerald-300 bg-emerald-50/40'
                        : 'border-stone-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: human.color }}
                      />
                      <span className="truncate font-bold text-stone-900">{human.name}</span>
                      {isLead && (
                        <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          Leading
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 font-bold text-stone-700 tabular-nums">
                      {map.currency}
                      {human.cash}
                    </span>
                  </div>

                  {passed ? (
                    <div className="mt-2.5 text-center text-[11px] font-semibold text-stone-400">
                      Passed this auction
                    </div>
                  ) : (
                    <div className="mt-2.5 space-y-2">
                      <div className="grid grid-cols-3 gap-1.5">
                        {[10, 50, 100].map((inc, incIdx) => {
                          const target = Math.max(minNext, auction.highestBid + inc);
                          const disabled = human.cash < target || isLead;
                          return (
                            <button
                              key={inc}
                              type="button"
                              disabled={disabled}
                              onClick={() => dispatch({ type: 'BID', player: human.id, amount: target })}
                              className={`rounded-lg py-1.5 text-[11px] font-bold tabular-nums transition-colors ${
                                disabled
                                  ? 'cursor-not-allowed bg-stone-100 text-stone-400'
                                  : 'bg-stone-900 text-white hover:bg-stone-800'
                              }`}
                            >
                              +{map.currency}
                              {inc}
                              {incIdx === 0 && hotkey ? ` [${hotkey.bid}]` : ''}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={minNext}
                          max={human.cash}
                          step={10}
                          value={draftVal}
                          disabled={Boolean(activeCap)}
                          onChange={(e) => setCapDrafts((prev) => ({ ...prev, [human.id]: e.target.value }))}
                          aria-label={`${human.name} max auto-bid`}
                          className="w-20 rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 text-[11px] font-bold text-stone-900 tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={!activeCap && human.cash < minNext}
                          onClick={() => toggleAutoCap(human.id, human.cash)}
                          className={`flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors ${
                            activeCap
                              ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                              : human.cash >= minNext
                                ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                : 'cursor-not-allowed bg-stone-100 text-stone-400'
                          }`}
                        >
                          <Zap className="h-3 w-3" />
                          <span className="truncate">
                            {activeCap ? `Auto ≤${map.currency}${activeCap}` : 'Max Auto-Bid'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAutoBidCaps((prev) => {
                              const next = { ...prev };
                              delete next[human.id];
                              return next;
                            });
                            dispatch({ type: 'PASS_BID', player: human.id });
                          }}
                          className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 hover:bg-stone-50"
                        >
                          Pass{hotkey ? ` [${hotkey.pass}]` : ''}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-stone-50 p-3 text-xs text-stone-500">
          <Gavel className="h-3.5 w-3.5 text-amber-600" />
          <span>Waiting for other players to finish bidding…</span>
        </div>
      )}
    </ModalShell>
  );
}
