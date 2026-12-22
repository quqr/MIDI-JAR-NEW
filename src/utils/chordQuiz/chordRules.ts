import { CHORD_CATALOG, getCatalogEntry } from "./catalog";
import { pitchClassOf } from "@/components/PianoKeyboard/utils";

/** 音级 → 半音偏移（相对根音） */
export const DEGREE_SEMITONE: Record<string, number> = {
  "1": 0,
  "2": 2,
  b3: 3,
  "3": 4,
  "4": 5,
  b5: 6,
  "5": 7,
  "#5": 8,
  "6": 9,
  bb7: 9,
  b7: 10,
  "7": 11,
  b9: 1,
  "9": 2,
  "#9": 3,
  "11": 5,
  "#11": 6,
  b13: 8,
  "13": 9,
};

export type AvoidReason = "P4_MAJOR" | "LOCRIAN_B2" | "NO_THIRD";

export interface ChordRule {
  /** 非根音中不可省略的导音/特征音 */
  keep: readonly string[];
  /** 非根音中可省略的音 */
  omit: readonly string[];
  /** 必须避免的音级（均不属于该和弦构成音） */
  avoid: readonly string[];
  avoidReason?: AvoidReason;
}

export interface ResolvedChordRule extends ChordRule {
  degrees: readonly string[];
  /** 有贝斯时可省根音：三音和弦 false，四音及以上 true */
  rootOmittable: boolean;
}

/** 43 类规则表（与 docs/plan/chord-quiz-mastery.md 第 2.2 节一致） */
export const CHORD_RULES: Record<string, ChordRule> = {
  M: { keep: ["3"], omit: ["5"], avoid: ["11"], avoidReason: "P4_MAJOR" },
  m: { keep: ["b3"], omit: ["5"], avoid: [] },
  dim: { keep: ["b3", "b5"], omit: [], avoid: [] },
  aug: { keep: ["3", "#5"], omit: [], avoid: [] },
  sus2: { keep: ["2"], omit: ["5"], avoid: ["3"], avoidReason: "NO_THIRD" },
  sus4: { keep: ["4"], omit: ["5"], avoid: ["3"], avoidReason: "NO_THIRD" },
  "5": { keep: ["5"], omit: [], avoid: ["3", "b3"], avoidReason: "NO_THIRD" },
  "7": {
    keep: ["3", "b7"],
    omit: ["5"],
    avoid: ["11"],
    avoidReason: "P4_MAJOR",
  },
  M7: { keep: ["3", "7"], omit: ["5"], avoid: ["11"], avoidReason: "P4_MAJOR" },
  m7: { keep: ["b3", "b7"], omit: ["5"], avoid: [] },
  m7b5: {
    keep: ["b3", "b5", "b7"],
    omit: [],
    avoid: ["b9"],
    avoidReason: "LOCRIAN_B2",
  },
  dim7: { keep: ["b3", "b5", "bb7"], omit: [], avoid: [] },
  mMaj7: { keep: ["b3", "7"], omit: ["5"], avoid: [] },
  "6": {
    keep: ["3", "6"],
    omit: ["5"],
    avoid: ["11"],
    avoidReason: "P4_MAJOR",
  },
  m6: { keep: ["b3", "6"], omit: ["5"], avoid: [] },
  "7sus4": {
    keep: ["4", "b7"],
    omit: ["5"],
    avoid: ["3"],
    avoidReason: "NO_THIRD",
  },
  add9: {
    keep: ["3", "9"],
    omit: ["5"],
    avoid: ["11"],
    avoidReason: "P4_MAJOR",
  },
  madd9: { keep: ["b3", "9"], omit: ["5"], avoid: [] },
  M7b5: { keep: ["3", "b5", "7"], omit: [], avoid: [] },
  "m7#5": { keep: ["b3", "#5", "b7"], omit: [], avoid: [] },
  "6/9": {
    keep: ["3", "6", "9"],
    omit: ["5"],
    avoid: ["11"],
    avoidReason: "P4_MAJOR",
  },
  "9": {
    keep: ["3", "b7", "9"],
    omit: ["5"],
    avoid: ["11"],
    avoidReason: "P4_MAJOR",
  },
  maj9: {
    keep: ["3", "7", "9"],
    omit: ["5"],
    avoid: ["11"],
    avoidReason: "P4_MAJOR",
  },
  m9: { keep: ["b3", "b7", "9"], omit: ["5"], avoid: [] },
  "11": {
    keep: ["b7", "9", "11"],
    omit: ["5"],
    avoid: ["3"],
    avoidReason: "NO_THIRD",
  },
  m11: { keep: ["b3", "b7", "11"], omit: ["5", "9"], avoid: [] },
  "13": {
    keep: ["3", "b7", "13"],
    omit: ["5", "9"],
    avoid: ["11"],
    avoidReason: "P4_MAJOR",
  },
  maj13: {
    keep: ["3", "7", "13"],
    omit: ["5", "9"],
    avoid: ["11"],
    avoidReason: "P4_MAJOR",
  },
  "7b5": { keep: ["3", "b5", "b7"], omit: [], avoid: [] },
  "7#5": { keep: ["3", "#5", "b7"], omit: [], avoid: [] },
  "7b9": { keep: ["3", "b7", "b9"], omit: ["5"], avoid: [] },
  "7#9": { keep: ["3", "b7", "#9"], omit: ["5"], avoid: [] },
  "7#11": { keep: ["3", "b7", "#11"], omit: ["5"], avoid: [] },
  "7b13": { keep: ["3", "b7", "b13"], omit: [], avoid: [] },
  "7alt": { keep: ["3", "#5", "b7", "#9"], omit: [], avoid: [] },
  "9#11": { keep: ["3", "b7", "9", "#11"], omit: ["5"], avoid: [] },
  "13b9": { keep: ["3", "b7", "b9", "13"], omit: ["5"], avoid: [] },
  "9b13": { keep: ["3", "b7", "9", "b13"], omit: [], avoid: [] },
  "7#5b9": { keep: ["3", "#5", "b7", "b9"], omit: [], avoid: [] },
  "7#9b13": { keep: ["3", "b7", "#9", "b13"], omit: ["5"], avoid: [] },
  "13sus4": {
    keep: ["4", "b7", "13"],
    omit: ["5", "9"],
    avoid: ["3"],
    avoidReason: "NO_THIRD",
  },
  "9sus4": {
    keep: ["4", "b7", "9"],
    omit: ["5"],
    avoid: ["3"],
    avoidReason: "NO_THIRD",
  },
  "maj7#5": { keep: ["3", "#5", "7"], omit: [], avoid: [] },
};

/** 有避免音的类型清单（测试用） */
export function typesWithAvoid(): string[] {
  return CHORD_CATALOG.map((e) => e.type).filter(
    (type) => (CHORD_RULES[type]?.avoid.length ?? 0) > 0,
  );
}

export function degreeSemitone(degree: string): number | undefined {
  return DEGREE_SEMITONE[degree];
}

/** 音级集合 → 相对根音的音级（pc）集合，升序去重 */
export function pitchClassesForDegrees(
  rootPc: number,
  degrees: readonly string[],
): number[] {
  const set = new Set<number>();
  for (const degree of degrees) {
    const semi = DEGREE_SEMITONE[degree];
    if (semi === undefined) continue;
    set.add((((rootPc + semi) % 12) + 12) % 12);
  }
  return [...set].sort((a, b) => a - b);
}

/**
 * 依据根音与实际音名反查目录里的和弦类型键（进行题规则卡用）。
 * 只按音级集合（相对根音的半音集合）匹配，同名异写（如 maj7/M7）归一到目录键。
 */
export function findChordTypeByNotes(
  root: string,
  notes: readonly string[],
): string {
  const rootPc = pitchClassOf(root);
  if (rootPc === null || notes.length === 0) return "";
  const offsets = new Set<number>();
  for (const note of notes) {
    const pc = pitchClassOf(note);
    if (pc === null) continue;
    offsets.add((((pc - rootPc) % 12) + 12) % 12);
  }
  const key = [...offsets].sort((a, b) => a - b).join(",");
  for (const entry of CHORD_CATALOG) {
    const rel = pitchClassesForDegrees(rootPc, entry.degrees)
      .map((pc) => (((pc - rootPc) % 12) + 12) % 12)
      .sort((a, b) => a - b)
      .join(",");
    if (rel === key) return entry.type;
  }
  return "";
}

/** 解析某类型的完整规则（含目录里的 degrees 与派生的 rootOmittable） */
export function resolveChordRule(type: string): ResolvedChordRule | undefined {
  const entry = getCatalogEntry(type);
  const rule = CHORD_RULES[type];
  if (!entry || !rule) return undefined;
  return {
    ...rule,
    degrees: entry.degrees,
    rootOmittable: entry.degrees.length > 3,
  };
}

/** 把 ASCII 音级记号转成展示用记号（b→♭、#→♯） */
export function prettyDegree(degree: string): string {
  return degree.replace(/b/g, "♭").replace(/#/g, "♯");
}

export const AVOID_REASON_KEYS: Record<AvoidReason, string> = {
  P4_MAJOR: "quiz.rules.reasons.p4Major",
  LOCRIAN_B2: "quiz.rules.reasons.locrianB2",
  NO_THIRD: "quiz.rules.reasons.noThird",
};
