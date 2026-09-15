import { getChord } from "@tonaljs/chord";
import { NOTE_NAMES, getKeySignature } from "@/helpers";
import { chordNotesToMidi } from "@/components/PianoKeyboard/utils";
import type { QuizDifficulty, QuizMode, QuizQuestion } from "@/types";
import {
  buildScrambledVoicing,
  nearestInRange,
  randomizeOrder,
} from "./voicing";
import { getDifficultyTypes, validatePresets } from "./difficulties";
export type Rng = () => number;
const VALIDATED = validatePresets();
const MIDI_FROM = 48;
const MIDI_TO = 83;
const PITCH_CLASSES = [
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "Gb",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
];
function randomInt(rng: Rng, maxExclusive: number): number {
  return Math.floor(rng() * maxExclusive);
}
function pick<T>(array: readonly T[], rng: Rng): T {
  return array[randomInt(rng, array.length)];
}
export function pickRoot(rng: Rng = Math.random): string {
  return pick(NOTE_NAMES, rng);
}
export function buildSymbol(root: string, type: string): string {
  try {
    const chord = getChord(type, root);
    if (chord.symbol) return chord.symbol;
  } catch {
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
function pickDistractorType(
  candidateTypes: readonly string[],
  targetType: string,
  rng: Rng,
): string | null {
  const pool = candidateTypes.filter((t) => t !== targetType);
  if (!pool.length) return null;
  return pick(pool, rng);
}
function shiftedRoot(root: string, offset: number): string {
  const idx = PITCH_CLASSES.indexOf(root);
  if (idx === -1) return root;
  return PITCH_CLASSES[(idx + offset + 12) % 12];
}
export function buildOptions(
  root: string,
  type: string,
  difficulty: QuizDifficulty,
  rng: Rng = Math.random,
): { options: string[]; correctIndex: number } {
  const correctSymbol = buildSymbol(root, type);
  const types = getDifficultyTypes(difficulty);
  const distractors = new Set<string>();
  const sameRootCount = 1 + randomInt(rng, 2); // 1–2
  for (let i = 0; i < sameRootCount && distractors.size < 3; i++) {
    const t = pickDistractorType(types, type, rng);
    if (t === null) break;
    const sym = buildSymbol(root, t);
    if (sym !== correctSymbol) distractors.add(sym);
  }
  const offsets = [2, 3, 5, 7, -2, -3];
  randomizeOrder(offsets, rng);
  for (const offset of offsets) {
    if (distractors.size >= 3) break;
    const sym = buildSymbol(shiftedRoot(root, offset), type);
    if (sym !== correctSymbol) distractors.add(sym);
  }
  let attempts = 0;
  while (distractors.size < 3 && attempts < 40) {
    attempts++;
    const t = pick(VALIDATED.all, rng);
    const r = pick(NOTE_NAMES, rng);
    const sym = buildSymbol(r, t);
    if (sym !== correctSymbol) distractors.add(sym);
  }
  const options = randomizeOrder([correctSymbol, ...distractors], rng);
  const correctIndex = options.indexOf(correctSymbol); // 打乱后必有且唯一
  return { options, correctIndex };
}
export function buildPlayMidi(chordNotes: readonly string[]): number[] {
  return chordNotes.map((note) => nearestInRange(note, 60, 83));
}
export function buildVisualMidi(chordNotes: readonly string[]): number[] {
  const raw = chordNotesToMidi(chordNotes as string[], MIDI_FROM, MIDI_TO);
  return raw.map((midi) => {
    let m = midi;
    while (m < MIDI_FROM) m += 12;
    while (m > MIDI_TO) m -= 12;
    return m;
  });
}
export interface GenerateOptions {
  difficulty: QuizDifficulty;
  mode: QuizMode;
}
export function generateQuestion(
  settings: GenerateOptions,
  id: number,
  rng: Rng = Math.random,
): QuizQuestion {
  const root = pickRoot(rng);
  const pool = getDifficultyTypes(settings.difficulty);
  const type = pool.length ? pick(pool, rng) : pick(VALIDATED.all, rng);
  const symbol = buildSymbol(root, type);
  const { options, correctIndex } = buildOptions(
    root,
    type,
    settings.difficulty,
    rng,
  );
  const chordNotes = getChordNoteNames(root, type);
  const playMidi = buildPlayMidi(chordNotes);
  const visualMidi =
    settings.mode === "scrambled"
      ? buildScrambledVoicing(chordNotes, rng)
      : buildVisualMidi(chordNotes);
  return {
    id,
    mode: settings.mode,
    symbol,
    options,
    correctIndex,
    chordNotes,
    visualMidi,
    playMidi,
    keySignature: getKeySignature("C"),
  };
}
