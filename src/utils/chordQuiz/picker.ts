import { NOTE_NAMES } from "@/helpers";
import type { DrillKind, QuizDifficulty, QuizProgress } from "@/types";
import { CHORD_CATALOG, ALL_CATALOG_TYPES } from "./catalog";
import { pitchClassesForDegrees } from "./chordRules";
import { getDifficultyTypes } from "./difficulties";
import { statWeight } from "./progress";

export interface PickerState {
  /** 本轮已出过的概念键（notes 为 root:type，omit/avoid 为 drill:type） */
  usedKeys: Set<string>;
  /** 本轮各根音已出现的次数（仅 notes） */
  rootCounts: Record<string, number>;
  /** 本轮各题型已出题数 */
  kindCounts: Record<DrillKind, number>;
}

export function createPickerState(): PickerState {
  return {
    usedKeys: new Set(),
    rootCounts: {},
    kindCounts: { notes: 0, omit: 0, avoid: 0 },
  };
}

/** 同族且音级集合对称差 <= 2（即只差 1 个音）的兄弟类型 */
export function siblingTypes(type: string): string[] {
  const entry = CHORD_CATALOG.find((e) => e.type === type);
  if (!entry) return [];
  const base = new Set(pitchClassesForDegrees(0, entry.degrees));
  return CHORD_CATALOG.filter((other) => {
    if (other.type === type || other.family !== entry.family) return false;
    const pcs = pitchClassesForDegrees(0, other.degrees);
    let diff = 0;
    for (const pc of pcs) if (!base.has(pc)) diff++;
    for (const pc of base) if (!pcs.includes(pc)) diff++;
    return diff > 0 && diff <= 2;
  }).map((other) => other.type);
}

export interface PickOptions {
  mode: "smart" | "notes" | "omit" | "avoid";
  difficulty: QuizDifficulty;
  /** 覆盖类型池（毕业自测传 "all"） */
  poolDifficulty?: QuizDifficulty | "all";
  progress: QuizProgress;
  state: PickerState;
  adaptive: boolean;
  /** 用于根音均衡的基准题量（不限题量时由调用方传 20） */
  questionCount: number;
  /** 强制题型（毕业自测） */
  forceDrill?: DrillKind;
  now?: number;
  rng?: () => number;
}

export interface PickedDrillSpec {
  drill: DrillKind;
  root: string;
  chordType: string;
}

function typesFor(poolDifficulty: QuizDifficulty | "all"): readonly string[] {
  if (poolDifficulty === "all") return ALL_CATALOG_TYPES;
  return getDifficultyTypes("construction", poolDifficulty);
}

function masteryRatio(
  drill: DrillKind,
  types: readonly string[],
  progress: QuizProgress,
): number {
  if (drill === "notes") {
    const total = types.length * NOTE_NAMES.length;
    let mastered = 0;
    for (const type of types) {
      for (const root of NOTE_NAMES) {
        if (progress.byChord[`${root}:${type}`]?.box === 3) mastered++;
      }
    }
    return total === 0 ? 0 : mastered / total;
  }
  const total = types.length;
  let mastered = 0;
  for (const type of types) {
    if (progress.byType[`${drill}:${type}`]?.box === 3) mastered++;
  }
  return total === 0 ? 0 : mastered / total;
}

const BASE_SHARES: Record<DrillKind, number> = {
  notes: 0.5,
  omit: 0.25,
  avoid: 0.25,
};

/** 智能模式选题型：基础配比 ×（0.5 + 未掌握比例），已掌握多的题型占比下降 */
export function chooseDrillKind(
  progress: QuizProgress,
  types: readonly string[],
  rng: () => number = Math.random,
): DrillKind {
  const drills: DrillKind[] = ["notes", "omit", "avoid"];
  const weights = drills.map((drill) => {
    const mastery = masteryRatio(drill, types, progress);
    return BASE_SHARES[drill] * (0.5 + (1 - mastery));
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < drills.length; i++) {
    r -= weights[i]!;
    if (r < 0) return drills[i]!;
  }
  return "notes";
}

interface Candidate {
  key: string;
  root?: string;
  chordType?: string;
  weight: number;
}

function weightedPick(
  candidates: Candidate[],
  rng: () => number,
): Candidate | undefined {
  if (!candidates.length) return undefined;
  const total = candidates.reduce((sum, c) => sum + c.weight, 0);
  if (total <= 0) return candidates[0];
  let r = rng() * total;
  for (const candidate of candidates) {
    r -= candidate.weight;
    if (r < 0) return candidate;
  }
  return candidates[candidates.length - 1];
}

/**
 * 抽下一道核心练习题的规格（具体题面由 drills.ts 生成）。
 * 规则：一轮内概念去重（耗尽才允许第二轮）、根音均衡、自适应权重。
 */
export function pickDrillSpec(options: PickOptions): PickedDrillSpec | null {
  const {
    mode,
    difficulty,
    poolDifficulty,
    progress,
    state,
    adaptive,
    questionCount,
    forceDrill,
    now = Date.now(),
    rng = Math.random,
  } = options;
  const types = typesFor(poolDifficulty ?? difficulty);
  if (!types.length) return null;

  const drill: DrillKind =
    forceDrill ??
    (mode === "smart" ? chooseDrillKind(progress, types, rng) : mode);
  const candidates: Candidate[] = [];

  if (drill === "notes") {
    for (const root of NOTE_NAMES) {
      for (const chordType of types) {
        candidates.push({
          key: `${root}:${chordType}`,
          root,
          chordType,
          weight: 0,
        });
      }
    }
  } else {
    for (const chordType of types) {
      candidates.push({ key: `${drill}:${chordType}`, chordType, weight: 0 });
    }
  }

  const unused = candidates.filter((c) => !state.usedKeys.has(c.key));
  const pool = unused.length ? unused : candidates;
  const cap = Math.ceil(questionCount / 12) + 1;

  for (const candidate of pool) {
    const stat =
      drill === "notes"
        ? progress.byChord[candidate.key]
        : progress.byType[candidate.key];
    let weight = statWeight(stat, now, adaptive);
    if (drill === "notes" && candidate.root) {
      const usedRoots = state.rootCounts[candidate.root] ?? 0;
      if (usedRoots >= cap) weight *= 0.05;
    }
    candidate.weight = weight;
  }

  const chosen = weightedPick(pool, rng);
  if (!chosen) return null;
  state.usedKeys.add(chosen.key);
  state.kindCounts[drill] += 1;
  if (drill === "notes" && chosen.root) {
    state.rootCounts[chosen.root] = (state.rootCounts[chosen.root] ?? 0) + 1;
  }
  const randomRoot =
    NOTE_NAMES[Math.floor(rng() * NOTE_NAMES.length) % NOTE_NAMES.length] ??
    "C";
  return {
    drill,
    root: chosen.root ?? randomRoot,
    chordType: chosen.chordType ?? types[0]!,
  };
}
