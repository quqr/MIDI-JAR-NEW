import { Chord, Note, Range } from "tonal";
import type {
  ProgressionChord,
  ProgressionStyle,
  QuizDifficulty,
} from "@/types";
import { pitchClassesOf } from "./judge";
import { nearestInRange } from "./voicing";

export const PROGRESSION_STYLES: readonly ProgressionStyle[] = [
  "pop",
  "classical",
  "jazz",
  "blues",
] as const;

export interface ProgressionEntry {
  id: string;
  style: ProgressionStyle;
  /** i18n 键：quiz.progression.names.<nameKey> */
  nameKey: string;
  /** 罗马数字，与 chords 一一对应 */
  roman: string[];
  /** C 调原型，完整和弦符号 */
  chords: string[];
}

/**
 * 曲库只存一份 C 调原型——风格原型优先，不为难度维护变体。
 * 见 ADR 0028。
 */
export const PROGRESSION_LIBRARY: readonly ProgressionEntry[] = [
  {
    id: "pop-1564",
    style: "pop",
    nameKey: "pop1564",
    roman: ["I", "V", "vi", "IV"],
    chords: ["C", "G", "Am", "F"],
  },
  {
    id: "pop-6415",
    style: "pop",
    nameKey: "pop6415",
    roman: ["vi", "IV", "I", "V"],
    chords: ["Am", "F", "C", "G"],
  },
  {
    id: "pop-1645",
    style: "pop",
    nameKey: "pop1645",
    roman: ["I", "vi", "IV", "V"],
    chords: ["C", "Am", "F", "G"],
  },
  {
    id: "pop-4536",
    style: "pop",
    nameKey: "pop4536",
    roman: ["IV", "V", "iii", "vi"],
    chords: ["F", "G", "Em", "Am"],
  },
  {
    id: "classical-ii-v-i",
    style: "classical",
    nameKey: "classicalIivI",
    roman: ["ii", "V", "I"],
    chords: ["Dm", "G", "C"],
  },
  {
    id: "classical-i-iv-v-i",
    style: "classical",
    nameKey: "classicalIivVi",
    roman: ["I", "IV", "V", "I"],
    chords: ["C", "F", "G", "C"],
  },
  {
    id: "classical-vi-ii-v-i",
    style: "classical",
    nameKey: "classicalViiiVi",
    roman: ["vi", "ii", "V", "I"],
    chords: ["Am", "Dm", "G", "C"],
  },
  {
    id: "classical-canon",
    style: "classical",
    nameKey: "classicalCanon",
    roman: ["I", "V", "vi", "iii", "IV", "I", "IV", "V"],
    chords: ["C", "G", "Am", "Em", "F", "C", "F", "G"],
  },
  {
    id: "jazz-ii-v-i",
    style: "jazz",
    nameKey: "jazzIivI",
    roman: ["ii7", "V7", "Imaj7"],
    chords: ["Dm7", "G7", "CM7"],
  },
  {
    id: "jazz-ii-v-i-vi",
    style: "jazz",
    nameKey: "jazzIivIvi",
    roman: ["ii7", "V7", "Imaj7", "vi7"],
    chords: ["Dm7", "G7", "CM7", "Am7"],
  },
  {
    id: "jazz-iii-vi-ii-v",
    style: "jazz",
    nameKey: "jazzIiiViiV",
    roman: ["iii7", "VI7", "ii7", "V7"],
    chords: ["Em7", "A7", "Dm7", "G7"],
  },
  {
    id: "jazz-turnaround",
    style: "jazz",
    nameKey: "jazzTurnaround",
    roman: ["Imaj7", "vi7", "ii7", "V7"],
    chords: ["CM7", "Am7", "Dm7", "G7"],
  },
  {
    id: "blues-4-bar",
    style: "blues",
    nameKey: "blues4Bar",
    roman: ["I7", "IV7", "I7", "V7"],
    chords: ["C7", "F7", "C7", "G7"],
  },
  {
    id: "blues-8-bar",
    style: "blues",
    nameKey: "blues8Bar",
    roman: ["I7", "IV7", "I7", "I7", "IV7", "IV7", "I7", "V7"],
    chords: ["C7", "F7", "C7", "C7", "F7", "F7", "C7", "G7"],
  },
  {
    id: "blues-12-bar",
    style: "blues",
    nameKey: "blues12Bar",
    roman: [
      "I7",
      "IV7",
      "I7",
      "I7",
      "IV7",
      "IV7",
      "I7",
      "I7",
      "V7",
      "IV7",
      "I7",
      "V7",
    ],
    chords: [
      "C7",
      "F7",
      "C7",
      "C7",
      "F7",
      "F7",
      "C7",
      "C7",
      "G7",
      "F7",
      "C7",
      "G7",
    ],
  },
  {
    id: "blues-minor-12-bar",
    style: "blues",
    nameKey: "bluesMinor12Bar",
    roman: [
      "i7",
      "iv7",
      "i7",
      "i7",
      "iv7",
      "iv7",
      "i7",
      "i7",
      "V7",
      "iv7",
      "i7",
      "V7",
    ],
    chords: [
      "Cm7",
      "Fm7",
      "Cm7",
      "Cm7",
      "Fm7",
      "Fm7",
      "Cm7",
      "Cm7",
      "G7",
      "Fm7",
      "Cm7",
      "G7",
    ],
  },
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

export interface ProgressionDifficultyConfig {
  keys: readonly string[];
  /** 条目长度上限 */
  maxChords: number;
  /** 偏好的长度下限：该风格存在长条目时优先取长的，否则退回全部候选 */
  preferMinChords?: number;
}

/**
 * 难度只控调性与条目长度——和弦品质由风格决定。见 ADR 0028。
 * `preferMinChords` 是偏好而非硬过滤：流行与爵士没有 6 和弦以上的条目，
 * 硬过滤会让「专家 + 流行」变成空池。
 */
export const PROGRESSION_DIFFICULTY: Record<
  QuizDifficulty,
  ProgressionDifficultyConfig
> = {
  easy: { keys: ["C"], maxChords: 4 },
  intermediate: {
    keys: ["C", "G", "F", "D", "Bb"],
    maxChords: 4,
  },
  expert: { keys: ALL_KEYS, maxChords: 12, preferMinChords: 6 },
};

const chromaticCache = new Map<string, string[]>();

/** 目标调下的 12 个音名拼写（决定用升号还是降号） */
function chromaticNames(tonic: string): string[] {
  const cached = chromaticCache.get(tonic);
  if (cached) return cached;
  const sharps = tonic.includes("#");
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
    return {
      symbol,
      roman: entry.roman[index] ?? "",
      chordNotes: notes,
      targetPitchClasses: pitchClassesOf(notes),
      playMidi: notes.map((note) => nearestInRange(note, 60, 83)),
    };
  });
}

export interface PickProgressionOptions {
  style: ProgressionStyle | "mix";
  difficulty: QuizDifficulty;
  rng?: () => number;
}

/** 按风格与难度筛出候选条目 */
export function candidatesFor(
  style: ProgressionStyle | "mix",
  difficulty: QuizDifficulty,
): ProgressionEntry[] {
  const { maxChords, preferMinChords } = PROGRESSION_DIFFICULTY[difficulty];
  const base = PROGRESSION_LIBRARY.filter(
    (entry) =>
      (style === "mix" || entry.style === style) &&
      entry.chords.length >= 3 &&
      entry.chords.length <= maxChords,
  );
  if (preferMinChords) {
    const preferred = base.filter(
      (entry) => entry.chords.length >= preferMinChords,
    );
    if (preferred.length) return preferred;
  }
  return base;
}

export function pickProgressionEntry(
  options: PickProgressionOptions,
): ProgressionEntry | null {
  const { style, difficulty, rng = Math.random } = options;
  const pool = candidatesFor(style, difficulty);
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
