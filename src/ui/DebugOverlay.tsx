import { useState } from 'react';
import { Bug, Play } from 'lucide-react';
import { runHeadlessBotSimulation, type SimulationSummary } from '../bots/simulator';
import { useGameStore } from '../store/gameStore';

export function DebugOverlay() {
  const gameState = useGameStore((s) => s.gameState);
  const [inspectOpen, setInspectOpen] = useState(false);
  const [simResult, setSimResult] = useState<SimulationSummary | null>(null);
  const [running, setRunning] = useState(false);

  const handleSimulate = () => {
    if (!gameState || running) return;
    setRunning(true);
    window.setTimeout(() => {
      const summary = runHeadlessBotSimulation(gameState.map, 100, 1001);
      setSimResult(summary);
      setRunning(false);
    }, 20);
  };

  return (
    <div className="pointer-events-auto fixed bottom-3 left-3 z-40 w-72 rounded-xl border border-stone-300 bg-white/95 p-3 text-[11px] font-mono text-stone-800 shadow-xl">
      <div className="flex items-center justify-between border-b border-stone-200 pb-1.5">
        <div className="flex items-center gap-1.5 font-bold text-emerald-700">
          <Bug className="h-3.5 w-3.5" />
          <span>DEBUG (?debug=1)</span>
        </div>
        <button
          type="button"
          onClick={() => setInspectOpen((v) => !v)}
          className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] hover:bg-stone-200"
        >
          {inspectOpen ? 'Hide State' : 'Inspect'}
        </button>
      </div>

      {gameState && (
        <div className="mt-2">
          <div className="text-[10px] text-stone-500">
            Phase: {gameState.turn.phase} | R{gameState.turn.round} T{gameState.turn.turnNumber}
          </div>
          <button
            type="button"
            disabled={running}
            onClick={handleSimulate}
            className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-2 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <Play className="h-3 w-3" />
            <span>{running ? 'Simulating 100 games…' : 'Simulate 100 Bot Games'}</span>
          </button>

          {simResult && (
            <div className="mt-2 rounded-lg bg-stone-50 p-2 text-[10px] leading-relaxed text-stone-700">
              <div>Games: {simResult.gamesRun} ({simResult.gamesFinished} finished)</div>
              <div>Avg Rounds: {simResult.avgRounds}</div>
              <div>Violations: {simResult.invariantViolations.length}</div>
              <div>Time: {simResult.durationMs}ms</div>
            </div>
          )}

          {inspectOpen && (
            <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-stone-50 p-2 text-[10px] text-stone-700">
              {JSON.stringify(
                {
                  map: gameState.map,
                  turn: gameState.turn,
                  pool: gameState.pool,
                  supply: gameState.supply,
                  modifiers: gameState.modifiers,
                  pending: Object.keys(gameState.pending),
                },
                null,
                2
              )}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
