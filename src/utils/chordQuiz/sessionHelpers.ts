import type {
  AnswerResult,
  DrillKind,
  DrillQuestion,
  GraduationResult,
  QuizDifficulty,
  QuizProgress,
  QuizQuestion,
  QuizStats,
} from "@/types";
import { conceptKeyFor, recordDrillResult } from "./progress";
import {
  generateAvoidQuestion,
  generateNotesQuestion,
  generateOmitQuestion,
} from "./drills";

export interface DrillSlice {
  total: number;
  answered: number;
  exact: number;
  fast: number;
  timeMs: number;
}

export interface DrillBreakdown {
  notes: DrillSlice;
  omit: DrillSlice;
  avoid: DrillSlice;
}

export interface ScheduledItem {
  drill: DrillKind;
  root: string;
  chordType: string;
  variant?: "omit" | "keep";
}

export function emptyStats(): QuizStats {
  return {
    total: 0,
    correct: 0,
    points: 0,
    streak: 0,
    bestStreak: 0,
    timings: [],
    correctSequence: [],
    hintPlays: 0,
  };
}

function emptySlice(): DrillSlice {
  return { total: 0, answered: 0, exact: 0, fast: 0, timeMs: 0 };
}

export function isDrillQuestion(
  question: QuizQuestion,
): question is DrillQuestion {
  return (
    question.kind === "notes" ||
    question.kind === "omit" ||
    question.kind === "avoid"
  );
}

export function isDrillMode(mode: string): boolean {
  return (
    mode === "mixed" || mode === "notes" || mode === "omit" || mode === "avoid"
  );
}

/** 对称差：用于错题本记录多选/漏选的音级 */
export function symmetricDiff(
  a: readonly number[],
  b: readonly number[],
): number[] {
  const setA = new Set(a);
  const setB = new Set(b);
  return [...new Set([...a, ...b])]
    .filter((pc) => setA.has(pc) !== setB.has(pc))
    .sort((x, y) => x - y);
}

/** 按 drills.ts 的生成器把规格变成具体题目 */
export function buildDrillQuestion(
  difficulty: QuizDifficulty,
  spec: ScheduledItem,
  id: number,
): DrillQuestion | null {
  const base = { difficulty, root: spec.root, chordType: spec.chordType };
  if (spec.drill === "notes") return generateNotesQuestion(base, id);
  if (spec.drill === "omit")
    return generateOmitQuestion({ ...base, variant: spec.variant }, id);
  return generateAvoidQuestion(base, id);
}

export function computeDrillBreakdown(
  questions: readonly QuizQuestion[],
  answers: ReadonlyArray<AnswerResult | null>,
): DrillBreakdown {
  const slices: DrillBreakdown = {
    notes: emptySlice(),
    omit: emptySlice(),
    avoid: emptySlice(),
  };
  questions.forEach((q, i) => {
    if (!isDrillQuestion(q)) return;
    const slice = slices[q.kind];
    slice.total += 1;
    const a = answers[i];
    if (!a) return;
    slice.answered += 1;
    slice.timeMs += a.elapsedMs ?? 0;
    if (a.exact) slice.exact += 1;
    if (a.fast) slice.fast += 1;
  });
  return slices;
}

export function graduationFromBreakdown(
  breakdown: DrillBreakdown,
): GraduationResult {
  return {
    at: 0,
    notes: breakdown.notes.fast,
    omit: breakdown.omit.fast,
    avoid: breakdown.avoid.fast,
  };
}

/** 把一次核心练习题的作答写入进度（含错题本） */
export function recordConceptAnswer(
  progress: QuizProgress,
  q: DrillQuestion,
  result: AnswerResult,
  elapsedMs: number,
): void {
  const key = conceptKeyFor(q.kind, q.root, q.chordType);
  const label =
    q.kind === "notes"
      ? q.symbol
      : `${q.kind === "omit" ? q.variant : "avoid"} ${q.symbol}`;
  let wrong: number[] = [];
  if (!result.exact) {
    const target =
      q.kind === "notes" ? q.targetPitchClasses : q.answerPitchClasses;
    wrong = symmetricDiff(target, result.selectedPitchClasses ?? []);
  }
  recordDrillResult(progress, {
    drill: q.kind,
    conceptKey: key,
    label,
    exact: result.exact,
    elapsedMs,
    fastMs: q.fastMs,
    wrongPitchClasses: wrong,
  });
}
