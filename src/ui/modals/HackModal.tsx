import { useMemo, useState } from 'react';
import { ShieldAlert, Snowflake, Zap } from 'lucide-react';
import { getMapById } from '../../data/maps';
import { getGroupById, getPlayer, getPlayerOwnedTiles } from '../../engine/selectors';
import { t } from '../../services/strings';
import { useGameStore } from '../../store/gameStore';
import { useRoomStore } from '../../store/roomStore';
import { ModalShell } from './ModalShell';

export function HackModal() {
  const gameState = useGameStore((s) => s.gameState);
  const dispatch = useGameStore((s) => s.dispatch);
  const room = useRoomStore((s) => s.room);
  const slotId = useRoomStore((s) => s.slotId);

  const hack = gameState?.turn.phase === 'HACK_CHOICE' ? gameState.pending.hackChoice : undefined;

  const rivals = useMemo(() => {
    if (!gameState || !hack) return [];
    return gameState.players.filter((p) => !p.bankrupt && p.id !== hack.playerId);
  }, [gameState, hack]);

  const [mode, setMode] = useState<'freeze' | 'siphon'>('freeze');
  const [targetId, setTargetId] = useState<string>('');
  const [scope, setScope] = useState<string | number>('');

  if (!gameState || !hack) return null;
  const actor = getPlayer(gameState, hack.playerId);
  if (!actor || actor.kind === 'bot' || actor.takenOverByBot) return null;
  if (room && slotId && actor.id !== slotId) return null;

  const map = getMapById(gameState.map);
  const effectiveTargetId = rivals.some((r) => r.id === targetId) ? targetId : rivals[0]?.id ?? '';
  const target = getPlayer(gameState, effectiveTargetId);
  const hasFirewall = Boolean(target?.cards.some((c) => c.kind === 'firewall'));

  const targetTiles = target
    ? getPlayerOwnedTiles(gameState, target.id).filter(
        (idx) => (gameState.tiles[idx]?.level ?? 0) < 5
      )
    : [];

  const targetGroupIds = Array.from(
    new Set(
      targetTiles
        .map((idx) => map.tiles[idx].group)
        .filter((g): g is string => Boolean(g))
    )
  );

  const freezeOptions: Array<{ value: string | number; label: string }> = [
    ...targetGroupIds.map((gid) => {
      const g = getGroupById(map, gid);
      return { value: gid, label: `District: ${g?.name ?? gid}` };
    }),
    ...targetTiles
      .filter((idx) => !map.tiles[idx].group)
      .map((idx) => ({ value: idx, label: `Node: ${map.tiles[idx].name}` })),
  ];

  const effectiveScope =
    mode === 'siphon'
      ? 'all'
      : freezeOptions.some((o) => String(o.value) === String(scope))
        ? scope
        : freezeOptions[0]?.value ?? '';

  const canAfford = actor.cash >= hack.fee;
  const canLaunch = Boolean(target) && canAfford && (mode === 'siphon' || effectiveScope !== '');

  return (
    <ModalShell
      title={t('modal.hack.title')}
      subtitle={
        hack.fee > 0
          ? `Deploy a Cyber Hack for ${map.currency}${hack.fee} or decline.`
          : 'Free Cyber Hack from Net Event!'
      }
      closable={false}
      maxWidthClass="max-w-lg"
    >
      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <button
          type="button"
          onClick={() => setMode('freeze')}
          className={`flex flex-col items-start rounded-xl border p-3.5 text-left ${
            mode === 'freeze'
              ? 'border-fuchsia-400 bg-fuchsia-50 text-stone-900'
              : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
          }`}
        >
          <span className="flex items-center gap-1.5 font-bold text-fuchsia-700">
            <Snowflake className="h-4 w-4" />
            <span>Freeze District</span>
          </span>
          <span className="mt-1 text-[11px] text-stone-600">
            Target district collects 0 rent for 2 rounds. Skyscrapers (Lv 5) are immune.
          </span>
        </button>

        <button
          type="button"
          onClick={() => setMode('siphon')}
          className={`flex flex-col items-start rounded-xl border p-3.5 text-left ${
            mode === 'siphon'
              ? 'border-sky-400 bg-sky-50 text-stone-900'
              : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
          }`}
        >
          <span className="flex items-center gap-1.5 font-bold text-sky-700">
            <Zap className="h-4 w-4" />
            <span>Siphon 30%</span>
          </span>
          <span className="mt-1 text-[11px] text-stone-600">
            Divert 30% of target rival&apos;s next rent income to your account.
          </span>
        </button>
      </div>

      <div className="mt-4 space-y-3 text-xs">
        <div>
          <label className="mb-1 block font-semibold text-stone-600">Target Rival</label>
          <select
            value={effectiveTargetId}
            onChange={(e) => {
              setTargetId(e.target.value);
              setScope('');
            }}
            className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-900"
          >
            {rivals.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({map.currency}
                {r.cash})
              </option>
            ))}
          </select>
        </div>

        {hasFirewall && target && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Warning: {target.name} holds a Firewall card that will block this hack.
            </span>
          </div>
        )}

        {mode === 'freeze' && (
          <div>
            <label className="mb-1 block font-semibold text-stone-600">Target District / Node</label>
            {freezeOptions.length === 0 ? (
              <p className="rounded-lg bg-stone-50 p-2.5 text-stone-500">
                Target owns no freezable properties. Choose Siphon instead.
              </p>
            ) : (
              <select
                value={String(effectiveScope)}
                onChange={(e) => {
                  const raw = e.target.value;
                  const num = Number(raw);
                  setScope(Number.isNaN(num) ? raw : num);
                }}
                className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-900"
              >
                {freezeOptions.map((opt) => (
                  <option key={String(opt.value)} value={String(opt.value)}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => dispatch({ type: 'DECLINE_HACK' })}
          className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
        >
          Decline
        </button>
        <button
          type="button"
          disabled={!canLaunch}
          onClick={() =>
            target &&
            dispatch({
              type: 'HACK',
              target: target.id,
              mode,
              scope: effectiveScope,
            })
          }
          className={`rounded-xl px-4 py-2 text-xs font-bold ${
            canLaunch
              ? 'bg-stone-900 text-white hover:bg-stone-800'
              : 'cursor-not-allowed bg-stone-100 text-stone-400'
          }`}
        >
          Execute Hack {hack.fee > 0 ? `(${map.currency}${hack.fee})` : '(Free)'}
        </button>
      </div>
    </ModalShell>
  );
}
