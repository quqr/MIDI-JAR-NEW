import { getChord } from "@tonaljs/chord";
import { NOTE_NAMES } from "@/helpers";
import type {
  ProgressionQuestion,
  ProgressionStyle,
  QuizDifficulty,
} from "@/types";
import { nearestInRange } from "./voicing";
import {
  chordsForTonic,
  pickProgressionEntry,
  pickTonic,
} from "./progressions";

export type Rng = () => number;

const MIDI_PLAY_FROM = 60;
const MIDI_PLAY_TO = 83;

function pick<T>(array: readonly T[], rng: Rng): T {
  return array[Math.floor(rng() * array.length)]!;
}

export function pickRoot(rng: Rng = Math.random): string {
  return pick(NOTE_NAMES, rng);
}

export function buildSymbol(root: string, type: string): string {
  try {
    const chord = getChord(type, root);
    if (chord.symbol) return chord.symbol;
  } catch {
    // tonal 无法解析该类型时，回退到「根音 + 类型」拼接
  }
  return `${root}${type}`;
}

export function getChordNoteNames(root: string, type: string): string[] {
  try {
    return getChord(type, root).notes ?? [];
  } catch {
    return [];
  }
}

export function buildPlayMidi(chordNotes: readonly string[]): number[] {
  return chordNotes.map((note) =>
    nearestInRange(note, MIDI_PLAY_FROM, MIDI_PLAY_TO),
  );
}

export interface ProgressionOptions {
  difficulty: QuizDifficulty;
  style: ProgressionStyle | "mix";
  /** 是否把 12 小节长推进放入候选（默认 false） */
  includeLong?: boolean;
}

/** 进行题：从曲库取一条，按难度决定调性 */
export function generateProgressionQuestion(
  settings: ProgressionOptions,
  id: number,
  rng: Rng = Math.random,
): ProgressionQuestion | null {
  const entry = pickProgressionEntry({
    style: settings.style,
    difficulty: settings.difficulty,
    includeLong: settings.includeLong,
    rng,
  });
  if (!entry) return null;
  const tonic = pickTonic(settings.difficulty, rng);
  const chords = chordsForTonic(entry, tonic);
  if (!chords.length || chords.some((c) => c.targetPitchClasses.length === 0)) {
    return null;
  }
  return {
    kind: "progression",
    id,
    style: entry.style,
    entryId: entry.id,
    nameKey: entry.nameKey,
    tonic,
    chords,
  };
}
