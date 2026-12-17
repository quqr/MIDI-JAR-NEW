import { Chord, Note, Range } from "tonal";
import type {
  ProgressionChord,
  ProgressionStyle,
  QuizDifficulty,
} from "@/types";
import { pitchClassesOf } from "./judge";
import { findChordTypeByNotes } from "./chordRules";
import { nearestInRange } from "./voicing";
import { POP_PROGRESSIONS } from "./progressions/pop";
import { CLASSICAL_PROGRESSIONS } from "./progressions/classical";
import { JAZZ_PROGRESSIONS } from "./progressions/jazz";
import { BLUES_PROGRESSIONS } from "./progressions/blues";
import { PROGRESSION_STYLES } from "./progressions/types";
import type { ProgressionEntry } from "./progressions/types";

export { PROGRESSION_STYLES };
export type { ProgressionEntry };

/**
 * 曲库只存一份 C 调原型——风格原型优先，条目自带 level / long。
 * 共 60 条（流行 16 / 古典 15 / 爵士 17 / Blues 12），按风格拆分在 progressions/ 下。
 */
export const PROGRESSION_LIBRARY: readonly ProgressionEntry[] = [
  ...POP_PROGRESSIONS,
  ...CLASSICAL_PROGRESSIONS,
  ...JAZZ_PROGRESSIONS,
  ...BLUES_PROGRESSIONS,
];

const ALL_KEYS = [
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "F#",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
] as const;

/** 升号调：G/D/A/E/B/F#/C#；其余按降号拼写（C 调原样返回） */
const SHARP_TONICS = new Set(["G", "D", "A", "E", "B", "F#", "C#"]);

export interface ProgressionDifficultyConfig {
  keys: readonly string[];
}

/**
 * 难度只控调性；条目本身带 level（1 入门 / 2 进阶 / 3 专家），
 * 抽题时取 level <= 档位。12 小节长题默认不进池。
 */
export const PROGRESSION_DIFFICULTY: Record<
  QuizDifficulty,
  ProgressionDifficultyConfig
> = {
  easy: { keys: ["C"] },
  intermediate: { keys: ["C", "G", "F", "D", "Bb"] },
  expert: { keys: ALL_KEYS },
};

const DIFFICULTY_RANK: Record<QuizDifficulty, number> = {
  easy: 1,
  intermediate: 2,
  expert: 3,
};

const chromaticCache = new Map<string, string[]>();

/** 目标调下的 12 个音名拼写（升号调用升号，其余用降号） */
function chromaticNames(tonic: string): string[] {
  const cached = chromaticCache.get(tonic);
  if (cached) return cached;
  const sharps = SHARP_TONICS.has(tonic) || tonic.includes("#");
  const names = Range.chromatic(["C4", "B4"], {
    sharps,
    pitchClass: true,
  });
  chromaticCache.set(tonic, names);
  return names;
}

/** 把 C 调的和弦符号移到目标调，并按目标调重拼根音 */
export function transposeSymbol(symbol: string, tonic: string): string {
  if (tonic === "C") return symbol;
  const chord = Chord.get(symbol);
  if (chord.empty || !chord.tonic) return symbol;
  const suffix = chord.symbol.slice(chord.tonic.length);
  const interval = Note.distance("C", tonic);
  if (!interval) return symbol;
  const moved = Note.transpose(chord.tonic, interval);
  const pc = Note.chroma(moved);
  const spelled = chromaticNames(tonic)[pc] ?? moved;
  return `${spelled}${suffix}`;
}

export function chordsForTonic(
  entry: ProgressionEntry,
  tonic: string,
): ProgressionChord[] {
  return entry.chords.map((base, index) => {
    const symbol = transposeSymbol(base, tonic);
    const chord = Chord.get(symbol);
    const notes = chord.notes ?? [];
    const root = chord.tonic || tonic;
    return {
      symbol,
      root,
      chordType: findChordTypeByNotes(root, notes),
      roman: entry.roman[index] ?? "",
      chordNotes: notes,
      targetPitchClasses: pitchClassesOf(notes),
      playMidi: notes.map((note) => nearestInRange(note, 60, 83)),
    };
  });
}

export interface CandidateOptions {
  /** 是否包含 12 小节长题（默认 false） */
  includeLong?: boolean;
}

export interface PickProgressionOptions extends CandidateOptions {
  style: ProgressionStyle | "mix";
  difficulty: QuizDifficulty;
  rng?: () => number;
}

/** 按风格、难度与是否包含长题筛出候选条目 */
export function candidatesFor(
  style: ProgressionStyle | "mix",
  difficulty: QuizDifficulty,
  options: CandidateOptions = {},
): ProgressionEntry[] {
  const includeLong = options.includeLong ?? false;
  const rank = DIFFICULTY_RANK[difficulty];
  return PROGRESSION_LIBRARY.filter(
    (entry) =>
      (style === "mix" || entry.style === style) &&
      entry.level <= rank &&
      (includeLong || !entry.long),
  );
}

export function pickProgressionEntry(
  options: PickProgressionOptions,
): ProgressionEntry | null {
  const { style, difficulty, rng = Math.random, includeLong } = options;
  const pool = candidatesFor(style, difficulty, { includeLong });
  if (!pool.length) return null;
  return pool[Math.floor(rng() * pool.length)] ?? null;
}

export function pickTonic(
  difficulty: QuizDifficulty,
  rng: () => number = Math.random,
): string {
  const keys = PROGRESSION_DIFFICULTY[difficulty].keys;
  return keys[Math.floor(rng() * keys.length)] ?? "C";
}
