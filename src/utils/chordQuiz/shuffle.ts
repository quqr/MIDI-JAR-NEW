import type { Rng } from "./generator";

export interface Adjacency {
  lastType: string | null;
}

export interface ShuffleBag<T> {
  remaining: T[];
  adjacency: Adjacency;
}

export function createShuffleBag<T>(
  adjacency: Adjacency = { lastType: null },
): ShuffleBag<T> {
  return { remaining: [], adjacency };
}

export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = out[i]!;
    out[i] = out[j]!;
    out[j] = a;
  }
  return out;
}

function firstDifferentIndex<T>(
  items: readonly T[],
  lastType: string | null,
  typeOf: (item: T) => string,
): number {
  return items.findIndex((item) => !lastType || typeOf(item) !== lastType);
}

export function drawFromBag<T>(
  bag: ShuffleBag<T>,
  candidates: readonly T[],
  rng: Rng,
  typeOf: (item: T) => string,
): T | null {
  if (!candidates.length) return null;
  if (!bag.remaining.length) bag.remaining = shuffle(candidates, rng);
  const { adjacency } = bag;
  let index = firstDifferentIndex(bag.remaining, adjacency.lastType, typeOf);
  if (index < 0) {
    bag.remaining = shuffle(candidates, rng);
    index = firstDifferentIndex(bag.remaining, adjacency.lastType, typeOf);
    if (index < 0) index = 0;
  }
  const item = bag.remaining.splice(index, 1)[0]!;
  adjacency.lastType = typeOf(item);
  return item;
}
