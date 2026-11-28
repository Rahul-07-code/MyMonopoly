/**
 * Pure seeded PRNG (mulberry32) whose state lives in GameState.rng.
 * TC-08: Math.random is never used anywhere in the engine or bots.
 */

export function nextUint32(seed: number): { value: number; nextSeed: number } {
  const nextSeed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(nextSeed ^ (nextSeed >>> 15), 1 | nextSeed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0);
  return { value, nextSeed };
}

export function nextFloat(seed: number): { value: number; nextSeed: number } {
  const { value, nextSeed } = nextUint32(seed);
  return { value: value / 4294967296, nextSeed };
}

export function mulberry32(initialSeed: number): () => number {
  let state = initialSeed | 0;
  return () => {
    const res = nextFloat(state);
    state = res.nextSeed;
    return res.value;
  };
}

export function nextInt(seed: number, min: number, maxInclusive: number): { value: number; nextSeed: number } {
  const { value, nextSeed } = nextFloat(seed);
  const span = maxInclusive - min + 1;
  return { value: min + Math.floor(value * span), nextSeed };
}

export function rollTwoDice(seed: number): { dice: [number, number]; nextSeed: number } {
  const r1 = nextInt(seed, 1, 6);
  const r2 = nextInt(r1.nextSeed, 1, 6);
  return { dice: [r1.value, r2.value], nextSeed: r2.nextSeed };
}

export function shuffleSeeded<T>(items: readonly T[], seed: number): { items: T[]; nextSeed: number } {
  const copy = [...items];
  let rng = seed;
  for (let i = copy.length - 1; i > 0; i--) {
    const r = nextInt(rng, 0, i);
    rng = r.nextSeed;
    const tmp = copy[i];
    copy[i] = copy[r.value];
    copy[r.value] = tmp;
  }
  return { items: copy, nextSeed: rng };
}

export function pickOneSeeded<T>(items: readonly T[], seed: number): { item: T; nextSeed: number } {
  const r = nextInt(seed, 0, items.length - 1);
  return { item: items[r.value], nextSeed: r.nextSeed };
}
