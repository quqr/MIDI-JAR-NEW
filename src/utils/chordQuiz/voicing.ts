const DEFAULT_FROM = 48; // C3
const DEFAULT_TO = 83; // B5
const PITCH_CLASS_INDEX: Record<string, number> = {
  C: 0,
  "C#": 1,
  Db: 1,
  D: 2,
  "D#": 3,
  Eb: 3,
  E: 4,
  F: 5,
  "F#": 6,
  Gb: 6,
  G: 7,
  "G#": 8,
  Ab: 8,
  A: 9,
  "A#": 10,
  Bb: 10,
  B: 11,
};
function pitchClassIndex(pitchClass: string): number {
  return PITCH_CLASS_INDEX[pitchClass] ?? 0;
}
export function randomizeOrder<T>(
  array: readonly T[],
  rng: () => number = Math.random,
): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function nearestInRange(pitchClass: string, from = 60, to = 83): number {
  if (from > to) return -1;
  const pc = pitchClassIndex(pitchClass);
  const midOctave = Math.floor((from + to) / 2 / 12);
  const base = pc + midOctave * 12;
  let candidate = base;
  while (candidate > to) candidate -= 12;
  while (candidate < from) candidate += 12;
  if (candidate < from || candidate > to) return -1;
  const lower = candidate - 12;
  const upper = candidate + 12;
  if (
    lower >= from &&
    Math.abs(lower - (from + to) / 2) < Math.abs(candidate - (from + to) / 2)
  ) {
    candidate = lower;
  } else if (
    upper <= to &&
    Math.abs(upper - (from + to) / 2) <= Math.abs(candidate - (from + to) / 2)
  ) {
    candidate = upper;
  }
  return candidate;
}
function inRange(midi: number, from: number, to: number): boolean {
  return midi >= from && midi <= to;
}
export function buildScrambledVoicing(
  chordNotes: readonly string[],
  rng: () => number = Math.random,
): number[] {
  const from = DEFAULT_FROM;
  const to = DEFAULT_TO;
  const order = randomizeOrder(chordNotes, rng);
  const result: number[] = [];
  const used = new Set<number>();
  for (const pitchClass of order) {
    const pc = pitchClassIndex(pitchClass);
    const octave = 3 + Math.floor(rng() * 3);
    let midi = pc + octave * 12;
    while (midi <= to) {
      const conflict =
        used.has(midi) || result.some((placed) => Math.abs(placed - midi) < 3);
      if (!conflict) break;
      midi += 12;
    }
    if (!inRange(midi, from, to)) {
      midi = pc + 3 * 12;
      while (used.has(midi) && midi <= to) midi += 12;
      if (!inRange(midi, from, to)) midi = pc + 3 * 12;
    }
    result.push(midi);
    used.add(midi);
  }
  return result;
}
