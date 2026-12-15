import { pitchClassOf } from "@/components/PianoKeyboard/utils";

/** 每个多余音的扣分 */
export const EXTRA_PENALTY = 0.25;
/** 每次错点的扣分 */
export const WRONG_CLICK_PENALTY = 0.15;
/** 错点扣分的封顶次数——超过 3 次不再继续扣，避免一题扣穿 */
export const WRONG_CLICK_CAP = 3;

export interface SelectionVerdict {
  /** 目标中有、选中中没有的音级 */
  missing: number[];
  /** 选中中有、目标中没有的音级 */
  extra: number[];
  /** 集合完全相等 */
  exact: boolean;
  /** 部分分 0–1 */
  points: number;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

/**
 * 判定「点选构成音」的正确性。
 *
 * 单位是音级集合而非 voicing：同一音级的重复八度在传入前就应归并，
 * 此处用 Set 兜底，任意重复都会被忽略。
 */
export function judgeSelection(
  target: readonly number[],
  selected: readonly number[],
  wrongClicks = 0,
): SelectionVerdict {
  const targetSet = new Set(target);
  const selectedSet = new Set(selected);
  const missing = [...targetSet]
    .filter((pc) => !selectedSet.has(pc))
    .sort((a, b) => a - b);
  const extra = [...selectedSet]
    .filter((pc) => !targetSet.has(pc))
    .sort((a, b) => a - b);

  const hits = targetSet.size - missing.length;
  const recall = targetSet.size === 0 ? 0 : hits / targetSet.size;
  const penalty =
    EXTRA_PENALTY * extra.length +
    WRONG_CLICK_PENALTY * Math.min(Math.max(wrongClicks, 0), WRONG_CLICK_CAP);

  return {
    missing,
    extra,
    exact: missing.length === 0 && extra.length === 0,
    points: round2(clamp01(recall - penalty)),
  };
}

/** 核心练习题型（构成音/省略/避免）的二元判定：集合完全相等才算对 */
export function judgeDrillSelection(
  target: readonly number[],
  selected: readonly number[],
): { missing: number[]; extra: number[]; exact: boolean } {
  const targetSet = new Set(target);
  const selectedSet = new Set(selected);
  const missing = [...targetSet]
    .filter((pc) => !selectedSet.has(pc))
    .sort((a, b) => a - b);
  const extra = [...selectedSet]
    .filter((pc) => !targetSet.has(pc))
    .sort((a, b) => a - b);
  return {
    missing,
    extra,
    exact: missing.length === 0 && extra.length === 0,
  };
}

/** 把一串音名转成升序去重的音级集合 */
export function pitchClassesOf(notes: readonly string[]): number[] {
  const set = new Set<number>();
  for (const note of notes) {
    const pc = pitchClassOf(note);
    if (pc !== null) set.add(pc);
  }
  return [...set].sort((a, b) => a - b);
}

export interface ChordVerdict extends SelectionVerdict {
  symbol: string;
}

/** 进行题：逐和弦判定后汇总为一题的结果 */
export function aggregateProgression(
  verdicts: readonly ChordVerdict[],
  wrongClicks: number,
  hintPlays: number,
): {
  points: number;
  exact: boolean;
  wrongClicks: number;
  hintPlays: number;
  chordsTotal: number;
  chordsExact: number;
  overall: SelectionVerdict;
} {
  const chordsExact = verdicts.filter((v) => v.exact).length;
  const missing = new Set<number>();
  const extra = new Set<number>();
  for (const v of verdicts) {
    for (const pc of v.missing) missing.add(pc);
    for (const pc of v.extra) extra.add(pc);
  }
  const mean =
    verdicts.length === 0
      ? 0
      : verdicts.reduce((sum, v) => sum + v.points, 0) / verdicts.length;

  return {
    points: round2(clamp01(mean)),
    exact: verdicts.length > 0 && chordsExact === verdicts.length,
    wrongClicks,
    hintPlays,
    chordsTotal: verdicts.length,
    chordsExact,
    overall: {
      missing: [...missing].sort((a, b) => a - b),
      extra: [...extra].sort((a, b) => a - b),
      exact: verdicts.length > 0 && chordsExact === verdicts.length,
      points: round2(clamp01(mean)),
    },
  };
}
