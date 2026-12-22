import { createPersisted } from "@/helpers/persist";
import { isObject } from "@/helpers/object";
import type {
  ConceptBox,
  DrillKind,
  DrillStat,
  GraduationResult,
  MistakeRecord,
  QuizProgress,
} from "@/types";
import { GRADUATION_PER_DRILL } from "@/types";

export const QUIZ_PROGRESS_KEY = "chord-quiz-progress";
export const MISTAKES_LIMIT = 100;

/** 盒 0 立即到期；盒 1 4h、盒 2 24h、盒 3 72h 后才到期 */
export const BOX_INTERVAL_MS: Record<ConceptBox, number> = {
  0: 0,
  1: 4 * 60 * 60 * 1000,
  2: 24 * 60 * 60 * 1000,
  3: 72 * 60 * 60 * 1000,
};

export const BOX_WEIGHTS: Record<ConceptBox, number> = {
  0: 3.0,
  1: 1.5,
  2: 0.8,
  3: 0.3,
};

export const NEW_CONCEPT_WEIGHT = 2.0;
/** 未到期（间隔未满）的复习项降权 */
export const NOT_DUE_FACTOR = 0.25;

export function emptyStat(): DrillStat {
  return {
    attempts: 0,
    exacts: 0,
    timeMs: 0,
    streak: 0,
    box: 0,
    lastAt: 0,
    lastWrongAt: 0,
  };
}

export function emptyProgress(): QuizProgress {
  return {
    byChord: {},
    byType: {},
    mistakes: [],
    graduation: null,
    updatedAt: 0,
  };
}

/** notes 的概念键为 `root:type`，omit/avoid 为 `drill:type` */
export function conceptKeyFor(
  drill: DrillKind,
  root: string,
  chordType: string,
): string {
  return drill === "notes" ? `${root}:${chordType}` : `${drill}:${chordType}`;
}

function storeFor(
  progress: QuizProgress,
  drill: DrillKind,
): Record<string, DrillStat> {
  return drill === "notes" ? progress.byChord : progress.byType;
}

export function getStat(
  progress: QuizProgress,
  drill: DrillKind,
  conceptKey: string,
): DrillStat | undefined {
  return storeFor(progress, drill)[conceptKey];
}

function trimMistakes(mistakes: MistakeRecord[]): void {
  while (mistakes.length > MISTAKES_LIMIT) {
    let removeAt = -1;
    let earliestResolved = Number.POSITIVE_INFINITY;
    for (let i = 0; i < mistakes.length; i++) {
      const record = mistakes[i]!;
      if (record.resolvedAt !== null && record.resolvedAt < earliestResolved) {
        earliestResolved = record.resolvedAt;
        removeAt = i;
      }
    }
    if (removeAt < 0) removeAt = 0;
    mistakes.splice(removeAt, 1);
  }
}

function upsertMistake(progress: QuizProgress, record: MistakeRecord): void {
  const index = progress.mistakes.findIndex(
    (item) =>
      item.drill === record.drill &&
      item.conceptKey === record.conceptKey &&
      item.resolvedAt === null,
  );
  if (index >= 0) {
    progress.mistakes[index] = record;
  } else {
    progress.mistakes.push(record);
  }
  trimMistakes(progress.mistakes);
}

function resolveMistake(
  progress: QuizProgress,
  drill: DrillKind,
  conceptKey: string,
  now: number,
): void {
  for (const item of progress.mistakes) {
    if (
      item.drill === drill &&
      item.conceptKey === conceptKey &&
      item.resolvedAt === null
    ) {
      item.resolvedAt = now;
    }
  }
}

export interface DrillRecordInput {
  drill: DrillKind;
  conceptKey: string;
  label: string;
  exact: boolean;
  elapsedMs: number;
  fastMs: number;
  wrongPitchClasses?: readonly number[];
  now?: number;
}

/**
 * 写入一次练习结果（原地修改 progress）。
 * 规则：全对且 <= fastMs 升一盒；全对但超时盒不变；未全对回盒 0 并记错题。
 */
export function recordDrillResult(
  progress: QuizProgress,
  input: DrillRecordInput,
): void {
  const now = input.now ?? Date.now();
  const store = storeFor(progress, input.drill);
  const stat = store[input.conceptKey] ?? emptyStat();
  store[input.conceptKey] = stat;

  const elapsed = Math.max(0, Math.round(input.elapsedMs));
  const fast = input.exact && elapsed <= input.fastMs;
  stat.attempts += 1;
  stat.timeMs += elapsed;
  stat.lastAt = now;
  if (input.exact) stat.exacts += 1;

  if (fast) {
    stat.streak += 1;
    stat.box = Math.min(3, stat.box + 1) as ConceptBox;
  } else {
    stat.streak = 0;
    if (!input.exact) stat.box = 0;
  }

  if (!input.exact) {
    stat.lastWrongAt = now;
    upsertMistake(progress, {
      drill: input.drill,
      conceptKey: input.conceptKey,
      label: input.label,
      at: now,
      elapsedMs: elapsed,
      wrongPitchClasses: [...(input.wrongPitchClasses ?? [])].sort(
        (a, b) => a - b,
      ),
      resolvedAt: null,
    });
  } else {
    resolveMistake(progress, input.drill, input.conceptKey, now);
  }
  progress.updatedAt = now;
}

/** 抽题权重：自适应关闭时全部等权；未练过 / 错题 / 未掌握更高，已掌握最低 */
export function statWeight(
  stat: DrillStat | undefined,
  now: number,
  adaptive: boolean,
): number {
  if (!adaptive) return 1;
  if (!stat || stat.attempts === 0) return NEW_CONCEPT_WEIGHT;
  const due = stat.box === 0 || now - stat.lastAt >= BOX_INTERVAL_MS[stat.box];
  return BOX_WEIGHTS[stat.box] * (due ? 1 : NOT_DUE_FACTOR);
}

function nonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.round(value));
}

function sanitizeStat(raw: unknown): DrillStat | null {
  if (!isObject(raw)) return null;
  const attempts = nonNegInt(raw.attempts);
  const boxRaw = nonNegInt(raw.box);
  const box = (boxRaw > 3 ? 3 : boxRaw) as ConceptBox;
  return {
    attempts,
    exacts: Math.min(attempts, nonNegInt(raw.exacts)),
    timeMs: nonNegInt(raw.timeMs),
    streak: nonNegInt(raw.streak),
    box,
    lastAt: nonNegInt(raw.lastAt),
    lastWrongAt: nonNegInt(raw.lastWrongAt),
  };
}

function sanitizeStatMap(raw: unknown): Record<string, DrillStat> {
  const result: Record<string, DrillStat> = {};
  if (!isObject(raw)) return result;
  for (const [key, value] of Object.entries(raw)) {
    if (!key) continue;
    const stat = sanitizeStat(value);
    if (stat) result[key] = stat;
  }
  return result;
}

const DRILLS: readonly DrillKind[] = ["notes", "omit", "avoid"];

function sanitizeMistake(raw: unknown): MistakeRecord | null {
  if (!isObject(raw)) return null;
  if (!DRILLS.includes(raw.drill as DrillKind)) return null;
  if (typeof raw.conceptKey !== "string" || !raw.conceptKey) return null;
  const resolved =
    typeof raw.resolvedAt === "number" && Number.isFinite(raw.resolvedAt)
      ? raw.resolvedAt
      : null;
  const pcs = Array.isArray(raw.wrongPitchClasses)
    ? raw.wrongPitchClasses.filter(
        (pc): pc is number =>
          typeof pc === "number" && Number.isInteger(pc) && pc >= 0 && pc <= 11,
      )
    : [];
  return {
    drill: raw.drill as DrillKind,
    conceptKey: raw.conceptKey,
    label: typeof raw.label === "string" ? raw.label : raw.conceptKey,
    at: nonNegInt(raw.at),
    elapsedMs: nonNegInt(raw.elapsedMs),
    wrongPitchClasses: [...new Set(pcs)].sort((a, b) => a - b),
    resolvedAt: resolved,
  };
}

function sanitizeGraduation(raw: unknown): GraduationResult | null {
  if (!isObject(raw)) return null;
  const clamp = (value: unknown): number =>
    Math.min(GRADUATION_PER_DRILL, nonNegInt(value));
  return {
    at: nonNegInt(raw.at),
    notes: clamp(raw.notes),
    omit: clamp(raw.omit),
    avoid: clamp(raw.avoid),
  };
}

/** 载入校验：数值 clamp、丢弃非法结构，错题超出上限时裁剪 */
export function sanitizeProgress(data: unknown): QuizProgress {
  const out = emptyProgress();
  if (!isObject(data)) return out;
  out.byChord = sanitizeStatMap(data.byChord);
  out.byType = sanitizeStatMap(data.byType);
  if (Array.isArray(data.mistakes)) {
    for (const raw of data.mistakes) {
      const record = sanitizeMistake(raw);
      if (record) out.mistakes.push(record);
    }
    trimMistakes(out.mistakes);
  }
  out.graduation = sanitizeGraduation(data.graduation);
  out.updatedAt = nonNegInt(data.updatedAt);
  return out;
}

export function saveGraduation(
  progress: QuizProgress,
  result: GraduationResult,
): void {
  progress.graduation = result;
  progress.updatedAt = result.at;
}

export const quizProgressPersisted = createPersisted<QuizProgress>({
  key: QUIZ_PROGRESS_KEY,
  version: 1,
  defaults: emptyProgress,
  merge: (_defaults, data) => sanitizeProgress(data),
});

export interface DrillMastery {
  total: number;
  comfortable: number;
  mastered: number;
}

export interface MasterySummary {
  notes: DrillMastery;
  omit: DrillMastery;
  avoid: DrillMastery;
}

/** 掌握概览：notes 按 43 类 × 12 根音计，omit/avoid 按 43 类计 */
export function summarizeMastery(
  progress: QuizProgress,
  chordTypeCount: number,
  rootCount = 12,
): MasterySummary {
  const count = (stats: DrillStat[], total: number): DrillMastery => ({
    total,
    comfortable: stats.filter((s) => s.box >= 2).length,
    mastered: stats.filter((s) => s.box === 3).length,
  });
  return {
    notes: count(Object.values(progress.byChord), chordTypeCount * rootCount),
    omit: count(
      Object.entries(progress.byType)
        .filter(([key]) => key.startsWith("omit:"))
        .map(([, stat]) => stat),
      chordTypeCount,
    ),
    avoid: count(
      Object.entries(progress.byType)
        .filter(([key]) => key.startsWith("avoid:"))
        .map(([, stat]) => stat),
      chordTypeCount,
    ),
  };
}

export interface WeakConcept {
  drill: DrillKind;
  conceptKey: string;
  label: string;
  /** notes 为根音，omit/avoid 为空串 */
  root: string;
  chordType: string;
  box: ConceptBox;
  attempts: number;
  exacts: number;
}

/** 最弱概念：盒升序、尝试次数降序，取前 limit 个（未练过的不算） */
export function weakestConcepts(
  progress: QuizProgress,
  limit = 5,
): WeakConcept[] {
  const items: WeakConcept[] = [];
  for (const [key, stat] of Object.entries(progress.byChord)) {
    const sep = key.indexOf(":");
    items.push({
      drill: "notes",
      conceptKey: key,
      label: key,
      root: sep > 0 ? key.slice(0, sep) : "",
      chordType: sep > 0 ? key.slice(sep + 1) : key,
      box: stat.box,
      attempts: stat.attempts,
      exacts: stat.exacts,
    });
  }
  for (const [key, stat] of Object.entries(progress.byType)) {
    const drill: DrillKind = key.startsWith("omit:") ? "omit" : "avoid";
    items.push({
      drill,
      conceptKey: key,
      label: key.slice(key.indexOf(":") + 1),
      root: "",
      chordType: key.slice(key.indexOf(":") + 1),
      box: stat.box,
      attempts: stat.attempts,
      exacts: stat.exacts,
    });
  }
  return items
    .filter((item) => item.attempts > 0 && item.box < 3)
    .sort(
      (a, b) =>
        a.box - b.box ||
        b.attempts - a.attempts ||
        a.exacts / a.attempts - b.exacts / b.attempts,
    )
    .slice(0, limit);
}
