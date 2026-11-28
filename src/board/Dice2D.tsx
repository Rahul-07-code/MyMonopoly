interface Dice2DProps {
  dice: [number, number] | null;
  rolling: boolean;
}

const PIP_LAYOUTS: Record<number, number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function DieFace({ value, rolling }: { value: number; rolling: boolean }) {
  const pips = PIP_LAYOUTS[value] ?? PIP_LAYOUTS[1];
  return (
    <div
      className={`grid h-10 w-10 sm:h-11 sm:w-11 grid-cols-3 grid-rows-3 gap-0.5 rounded-xl border border-stone-300 bg-white p-1.5 shadow-sm transition-transform duration-300 ${
        rolling ? 'animate-bounce scale-105 border-amber-400 shadow-md' : ''
      }`}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <div key={i} className="flex items-center justify-center">
          {pips.includes(i) && (
            <span className="h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full bg-stone-800" />
          )}
        </div>
      ))}
    </div>
  );
}

export function Dice2D({ dice, rolling }: Dice2DProps) {
  const [d1, d2] = dice ?? [1, 1];
  const isDoubles = dice !== null && d1 === d2;

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="flex items-center gap-2.5">
        <DieFace value={d1} rolling={rolling} />
        <DieFace value={d2} rolling={rolling} />
      </div>
      {dice && (
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-600 tabular-nums">
          <span>
            Rolled <strong className="text-stone-900">{d1 + d2}</strong>
          </span>
          {isDoubles && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
              Doubles
            </span>
          )}
        </div>
      )}
    </div>
  );
}
