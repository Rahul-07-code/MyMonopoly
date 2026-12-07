import { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../services/audio';

interface Dice2DProps {
  dice: [number, number] | null;
  rolling: boolean;
  rollId?: number;
  durationMs?: number;
  doublesCount?: number;
  reducedMotion?: boolean;
}

const PIP_LAYOUTS: Record<number, number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

interface DieVisualState {
  face: number;
  rx: number;
  ry: number;
  rz: number;
  ty: number;
  scale: number;
}

const IDLE_DIE: DieVisualState = { face: 1, rx: 0, ry: 0, rz: 0, ty: 0, scale: 1 };

function DieFace({
  visual,
  rolling,
  reducedMotion,
  label,
}: {
  visual: DieVisualState;
  rolling: boolean;
  reducedMotion: boolean;
  label: string;
}) {
  const pips = PIP_LAYOUTS[visual.face] ?? PIP_LAYOUTS[1];
  const transform = reducedMotion
    ? rolling
      ? 'scale(0.92)'
      : 'scale(1)'
    : `perspective(320px) translateY(${visual.ty.toFixed(1)}px) rotateX(${visual.rx.toFixed(1)}deg) rotateY(${visual.ry.toFixed(1)}deg) rotateZ(${visual.rz.toFixed(1)}deg) scale(${visual.scale.toFixed(3)})`;

  return (
    <div
      aria-label={label}
      style={{
        transform,
        willChange: rolling ? 'transform' : 'auto',
      }}
      className={`grid h-12 w-12 sm:h-14 sm:w-14 grid-cols-3 grid-rows-3 gap-0.5 rounded-xl border bg-gradient-to-br from-white via-[#FAF9F6] to-stone-200/85 p-2 shadow-[0_6px_14px_rgba(24,24,27,0.16),inset_0_1px_0_rgba(255,255,255,0.95),inset_0_-3px_0_rgba(214,211,209,0.75)] ${
        rolling
          ? 'border-amber-400 shadow-[0_10px_22px_rgba(245,158,11,0.28),inset_0_1px_0_rgba(255,255,255,0.95)] ring-2 ring-amber-300/45'
          : 'border-stone-300/90 transition-transform duration-150'
      }`}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <div key={i} className="flex items-center justify-center">
          {pips.includes(i) && (
            <span className="h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full bg-stone-800 shadow-[inset_0_1px_1.5px_rgba(0,0,0,0.7),0_1px_0_rgba(255,255,255,0.6)]" />
          )}
        </div>
      ))}
    </div>
  );
}

export function Dice2D({
  dice,
  rolling,
  rollId = 0,
  durationMs = 960,
  doublesCount = 0,
  reducedMotion = false,
}: Dice2DProps) {
  const [target1, target2] = dice ?? [1, 1];
  const isDoubles = dice !== null && target1 === target2;
  const [visuals, setVisuals] = useState<[DieVisualState, DieVisualState]>([
    { ...IDLE_DIE, face: target1 },
    { ...IDLE_DIE, face: target2 },
  ]);
  const clackedRef = useRef<number>(-1);

  useEffect(() => {
    if (!rolling || reducedMotion) {
      setVisuals([
        { ...IDLE_DIE, face: target1 },
        { ...IDLE_DIE, face: target2 },
      ]);
      return;
    }

    const start = performance.now();
    const total = Math.max(400, durationMs);
    // Deterministic cosmetic spin variations from rollId (never affects result)
    const dir1 = rollId % 2 === 0 ? 1 : -1;
    const dir2 = rollId % 3 === 0 ? -1 : 1;
    const extraTilt1 = ((rollId * 37) % 50) - 25;
    const extraTilt2 = ((rollId * 53) % 50) - 25;

    let rafId = 0;

    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / total);
      // Ease-out cubic deceleration
      const ease = 1 - Math.pow(1 - t, 3);
      // Settle onto authoritative engine faces for the final 28% + bounce
      const settledFaces = t >= 0.72;
      const tickBucket = Math.floor(t * 11);
      const tumbleFace1 = settledFaces ? target1 : ((tickBucket * 5 + rollId + 1) % 6) + 1;
      const tumbleFace2 = settledFaces ? target2 : ((tickBucket * 3 + rollId + 4) % 6) + 1;

      // Hop + small landing bounce around t=0.72..0.95
      const mainArc = t < 0.72 ? Math.sin((t / 0.72) * Math.PI) * 14 : 0;
      const bounceArc = t >= 0.72 && t < 0.96 ? Math.abs(Math.sin(((t - 0.72) / 0.24) * Math.PI)) * 5 : 0;
      const ty = -(mainArc + bounceArc);
      const scale = t < 0.72 ? 1 + (mainArc / 14) * 0.14 : 1 + (bounceArc / 5) * 0.05;

      const remain = 1 - ease;
      const rx1 = dir1 * remain * 540 + remain * extraTilt1;
      const ry1 = -dir1 * remain * 420;
      const rz1 = dir2 * remain * 180;

      const rx2 = dir2 * remain * 480 + remain * extraTilt2;
      const ry2 = dir2 * remain * 510;
      const rz2 = -dir1 * remain * 195;

      if (t >= 0.74 && clackedRef.current !== rollId) {
        clackedRef.current = rollId;
        audioEngine.playDiceClack(0.75);
      }

      if (t < 1) {
        setVisuals([
          { face: tumbleFace1, rx: rx1, ry: ry1, rz: rz1, ty, scale },
          { face: tumbleFace2, rx: rx2, ry: ry2, rz: rz2, ty, scale },
        ]);
        rafId = window.requestAnimationFrame(frame);
      } else {
        setVisuals([
          { ...IDLE_DIE, face: target1 },
          { ...IDLE_DIE, face: target2 },
        ]);
      }
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [rolling, rollId, durationMs, target1, target2, reducedMotion]);

  const ariaLabel = dice
    ? rolling
      ? 'Rolling dice'
      : `Dice rolled ${target1} and ${target2}, total ${target1 + target2}${isDoubles ? ', doubles' : ''}`
    : 'Dice ready to roll';

  return (
    <div className="flex flex-col items-center gap-1.5" role="group" aria-label={ariaLabel}>
      <div className="flex items-center gap-2.5">
        <DieFace
          visual={visuals[0]}
          rolling={rolling}
          reducedMotion={reducedMotion}
          label={`Die 1: ${rolling ? 'rolling' : target1}`}
        />
        <DieFace
          visual={visuals[1]}
          rolling={rolling}
          reducedMotion={reducedMotion}
          label={`Die 2: ${rolling ? 'rolling' : target2}`}
        />
      </div>
      {dice && !rolling && (
        <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-semibold text-stone-600 tabular-nums">
          <span>
            Rolled <strong className="text-stone-900">{target1 + target2}</strong>
          </span>
          {isDoubles && (
            <span
              data-testid="dice-doubles-badge"
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                doublesCount >= 3
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {doublesCount >= 3
                ? '3rd Doubles → Jail!'
                : doublesCount === 2
                  ? 'Doubles ×2'
                  : 'Doubles'}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
