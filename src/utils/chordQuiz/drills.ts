import { NOTE_NAMES } from "@/helpers";
import type {
  AvoidQuestion,
  NotesQuestion,
  OmitQuestion,
  PitchOption,
  QuizDifficulty,
} from "@/types";
import {
  ALL_CATALOG_TYPES,
  getCatalogEntry,
  type ChordCatalogEntry,
} from "./catalog";
import { pitchClassOf } from "@/components/PianoKeyboard/utils";
import { pitchClassesOf } from "./judge";
import { DEGREE_SEMITONE, pitchClassesForDegrees, resolveChordRule, type ResolvedChordRule } from "./chordRules";
import { getDifficultyTypes } from "./difficulties";
import { buildPlayMidi, buildSymbol, getChordNoteNames, pickRoot, type Rng } from "./generator";

/** 流畅度阈值：notes = 1200 + 450×构成音数；omit = 1500 + 400×非根音数；avoid 固定 2200 */
export const NOTES_FAST_BASE = 1200;
export const NOTES_FAST_PER_NOTE = 450;
export const OMIT_FAST_BASE = 1500;
export const OMIT_FAST_PER_OPTION = 400;
export const AVOID_FAST_MS = 2200;

export function notesFastMs(noteCount: number): number {
  return NOTES_FAST_BASE + NOTES_FAST_PER_NOTE * noteCount;
}

export function omitFastMs(optionCount: number): number {
  return OMIT_FAST_BASE + OMIT_FAST_PER_OPTION * optionCount;
}

export type DrillDifficulty = QuizDifficulty | "all";

export interface DrillGenerateOptions {
  difficulty: DrillDifficulty;
  /** 指定根音（回炉题 / 易混对照用）；不传则随机 */
  root?: string;
  /** 指定和弦类型；不传则从难度池随机 */
  chordType?: string;
  /** 仅省略题：指定方向 */
  variant?: "omit" | "keep";
}

interface DrillCore {
  root: string;
  rootPc: number;
  chordType: string;
  entry: ChordCatalogEntry;
  rule: ResolvedChordRule;
  symbol: string;
  chordNotes: string[];
  targetPitchClasses: number[];
  playMidi: number[];
}

function poolFor(difficulty: DrillDifficulty): readonly string[] {
  if (difficulty === "all") return ALL_CATALOG_TYPES;
  return getDifficultyTypes("construction", difficulty);
}

function pick<T>(list: readonly T[], rng: Rng): T | undefined {
  if (!list.length) return undefined;
  return list[Math.floor(rng() * list.length)];
}

function buildCore(
  root: string,
  chordType: string,
): DrillCore | null {
  const entry = getCatalogEntry(chordType);
  const rule = resolveChordRule(chordType);
  const rootPc = pitchClassOf(root);
  if (!entry || !rule || rootPc === null) return null;
  const chordNotes = getChordNoteNames(root, chordType);
  if (!chordNotes.length) return null;
  return {
    root,
    rootPc,
    chordType,
    entry,
    rule,
    symbol: buildSymbol(root, chordType),
    chordNotes,
    targetPitchClasses: pitchClassesOf(chordNotes),
    playMidi: buildPlayMidi(chordNotes),
  };
}

function pickCore(
  options: DrillGenerateOptions,
  rng: Rng,
): DrillCore | null {
  const root = options.root ?? pickRoot(rng);
  let chordType = options.chordType;
  if (!chordType) {
    const pool = poolFor(options.difficulty);
    chordType = pick(pool, rng);
  }
  if (!chordType) return null;
  return buildCore(root, chordType);
}

/** 构成音速答：给和弦名，点出全部构成音 */
export function generateNotesQuestion(
  options: DrillGenerateOptions,
  id: number,
  rng: Rng = Math.random,
): NotesQuestion | null {
  const core = pickCore(options, rng);
  if (!core) return null;
  return {
    kind: "notes",
    id,
    symbol: core.symbol,
    root: core.root,
    chordType: core.chordType,
    chordNotes: core.chordNotes,
    targetPitchClasses: core.targetPitchClasses,
    playMidi: core.playMidi,
    fastMs: notesFastMs(core.chordNotes.length),
  };
}

/** 省略 / 必留题：选项为非根音构成音，空集合法 */
export function generateOmitQuestion(
  options: DrillGenerateOptions,
  id: number,
  rng: Rng = Math.random,
): OmitQuestion | null {
  const core = pickCore(options, rng);
  if (!core) return null;
  const variant = options.variant ?? (rng() < 0.5 ? "omit" : "keep");
  const choices: PitchOption[] = core.entry.degrees
    .filter((degree) => degree !== "1")
    .map((degree) => {
      const pc = (((core.rootPc + (DEGREE_SEMITONE[degree] ?? 0)) % 12) + 12) % 12;
      return { pc, name: NOTE_NAMES[pc] ?? "C", degree };
    });
  const answerDegrees = variant === "omit" ? core.rule.omit : core.rule.keep;
  return {
    kind: "omit",
    id,
    symbol: core.symbol,
    root: core.root,
    chordType: core.chordType,
    chordNotes: core.chordNotes,
    targetPitchClasses: core.targetPitchClasses,
    playMidi: core.playMidi,
    fastMs: omitFastMs(choices.length),
    variant,
    options: choices,
    answerPitchClasses: pitchClassesForDegrees(core.rootPc, answerDegrees),
  };
}

/** 避免音题：答案可为空集（表示没有需要避免的音） */
export function generateAvoidQuestion(
  options: DrillGenerateOptions,
  id: number,
  rng: Rng = Math.random,
): AvoidQuestion | null {
  const core = pickCore(options, rng);
  if (!core) return null;
  return {
    kind: "avoid",
    id,
    symbol: core.symbol,
    root: core.root,
    chordType: core.chordType,
    chordNotes: core.chordNotes,
    targetPitchClasses: core.targetPitchClasses,
    playMidi: core.playMidi,
    fastMs: AVOID_FAST_MS,
    answerPitchClasses: pitchClassesForDegrees(core.rootPc, core.rule.avoid),
  };
}
