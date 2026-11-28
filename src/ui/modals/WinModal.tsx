import { RotateCcw, Trophy } from 'lucide-react';
import { getMapById } from '../../data/maps';
import { getNetWorth, getPlayerOwnedTiles } from '../../engine/selectors';
import { t } from '../../services/strings';
import { useGameStore } from '../../store/gameStore';
import { useRoomStore } from '../../store/roomStore';
import { ModalShell } from './ModalShell';

export function WinModal() {
  const gameState = useGameStore((s) => s.gameState);
  const startMatch = useGameStore((s) => s.startMatch);
  const returnToLobby = useGameStore((s) => s.returnToLobby);
  const room = useRoomStore((s) => s.room);
  const memberId = useRoomStore((s) => s.memberId);
  const playAgain = useRoomStore((s) => s.playAgain);
  const returnToRoomLobby = useRoomStore((s) => s.returnToRoomLobby);
  const leaveRoom = useRoomStore((s) => s.leaveRoom);

  if (!gameState || gameState.turn.phase !== 'GAME_OVER') return null;

  const map = getMapById(gameState.map);
  const ranked = [...gameState.players]
    .map((p) => ({
      player: p,
      worth: getNetWorth(gameState, p.id),
      tiles: getPlayerOwnedTiles(gameState, p.id).length,
    }))
    .sort((a, b) => {
      if (a.player.bankrupt !== b.player.bankrupt) return a.player.bankrupt ? 1 : -1;
      if (b.worth !== a.worth) return b.worth - a.worth;
      return a.player.index - b.player.index;
    });

  const winner = ranked[0]?.player;
  const reasonLabel =
    gameState.winReason === 'last_standing'
      ? 'Last Tycoon Standing'
      : gameState.winReason === 'round_limit'
        ? `Round ${gameState.config.houseRules.roundLimit} Limit Reached`
        : 'Stalemate Limit Reached (100 Rounds)';

  const isHost = Boolean(room && room.members.find((m) => m.id === memberId)?.isHost);

  const handlePlayAgain = () => {
    if (room) {
      playAgain();
      return;
    }
    const newSeed = ((Date.now() ^ (gameState.config.seed * 1664525)) >>> 0) || 42;
    startMatch({
      ...gameState.config,
      seed: newSeed,
    });
  };

  return (
    <ModalShell
      title={t('modal.win.title')}
      subtitle={`${map.name} · ${reasonLabel}`}
      closable={false}
      maxWidthClass="max-w-xl"
    >
      {winner && (
        <div className="mb-4 flex items-center gap-4 rounded-2xl border border-amber-200 bg-amber-50/80 p-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
            <Trophy className="h-6 w-6" />
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-amber-800">
              Match Champion
            </div>
            <div className="text-2xl font-extrabold text-stone-900">{winner.name}</div>
            <div className="text-xs text-stone-600 tabular-nums">
              Final Net Worth: {map.currency}
              {getNetWorth(gameState, winner.id).toLocaleString()} · {gameState.turn.round} Rounds
            </div>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-stone-200">
        <table className="w-full text-left text-xs">
          <thead className="bg-stone-50 text-[10px] font-semibold uppercase text-stone-500">
            <tr>
              <th className="px-3.5 py-2.5">#</th>
              <th className="px-3.5 py-2.5">Player</th>
              <th className="px-3.5 py-2.5 text-right">Net Worth</th>
              <th className="px-3.5 py-2.5 text-right">Rent Earned</th>
              <th className="px-3.5 py-2.5 text-right">Tiles</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 bg-white tabular-nums">
            {ranked.map(({ player, worth, tiles }, idx) => (
              <tr key={player.id} className={player.bankrupt ? 'opacity-50' : ''}>
                <td className="px-3.5 py-2.5 font-bold text-stone-400">{idx + 1}</td>
                <td className="px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: player.color }}
                    />
                    <span className="font-semibold text-stone-900">{player.name}</span>
                    {player.bankrupt && (
                      <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-700">
                        Bankrupt
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-3.5 py-2.5 text-right font-bold text-stone-900">
                  {map.currency}
                  {worth.toLocaleString()}
                </td>
                <td className="px-3.5 py-2.5 text-right text-emerald-700 font-medium">
                  {map.currency}
                  {player.stats.rentCollected.toLocaleString()}
                </td>
                <td className="px-3.5 py-2.5 text-right text-stone-600">{tiles}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-5 flex justify-end gap-2">
        {room ? (
          isHost ? (
            <>
              <button
                type="button"
                onClick={returnToRoomLobby}
                className="rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                Back to Room Lobby
              </button>
              <button
                type="button"
                onClick={handlePlayAgain}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-500"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t('modal.win.playAgain')}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={leaveRoom}
              className="rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              Leave Room
            </button>
          )
        ) : (
          <>
            <button
              type="button"
              onClick={returnToLobby}
              className="rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              {t('modal.win.newGame')}
            </button>
            <button
              type="button"
              onClick={handlePlayAgain}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-500"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t('modal.win.playAgain')}</span>
            </button>
          </>
        )}
      </div>
    </ModalShell>
  );
}
