import { getChord } from "@tonaljs/chord";
import { NOTE_NAMES } from "@/helpers";
import type {
  ProgressionQuestion,
  ProgressionStyle,
  QuizDifficulty,
} from "@/types";
import { nearestInRange } from "./voicing";
import {
  PROGRESSION_DIFFICULTY,
  candidatesFor,
  chordsForTonic,
  type ProgressionEntry,
} from "./progressions";
import { createShuffleBag, drawFromBag, type ShuffleBag } from "./shuffle";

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

export interface ProgressionCandidate {
  entry: ProgressionEntry;
  tonic: string;
}

export interface ProgressionPickerState {
  bag: ShuffleBag<ProgressionCandidate>;
}

export function createProgressionPickerState(): ProgressionPickerState {
  return { bag: createShuffleBag<ProgressionCandidate>() };
}

function validCandidates(settings: ProgressionOptions): ProgressionCandidate[] {
  const entries = candidatesFor(settings.style, settings.difficulty, {
    includeLong: settings.includeLong,
  });
  const tonics = PROGRESSION_DIFFICULTY[settings.difficulty].keys;
  const out: ProgressionCandidate[] = [];
  for (const entry of entries) {
    for (const tonic of tonics) {
      const chords = chordsForTonic(entry, tonic);
      if (
        chords.length &&
        !chords.some((c) => c.targetPitchClasses.length === 0)
      ) {
        out.push({ entry, tonic });
      }
    }
  }
  return out;
}

/** 进行题：从候选洗牌袋均匀抽取，相邻两题不共用同一条进行 */
export function generateProgressionQuestion(
  settings: ProgressionOptions,
  id: number,
  rng: Rng = Math.random,
  state: ProgressionPickerState = createProgressionPickerState(),
): ProgressionQuestion | null {
  const candidates = validCandidates(settings);
  const chosen = drawFromBag(state.bag, candidates, rng, (c) => c.entry.id);
  if (!chosen) return null;
  return {
    kind: "progression",
    id,
    style: chosen.entry.style,
    entryId: chosen.entry.id,
    nameKey: chosen.entry.nameKey,
    tonic: chosen.tonic,
    chords: chordsForTonic(chosen.entry, chosen.tonic),
  };
}
