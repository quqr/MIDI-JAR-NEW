import { describe, expect, it } from "vitest";
import {
  EXTRA_PENALTY,
  WRONG_CLICK_CAP,
  WRONG_CLICK_PENALTY,
  aggregateProgression,
  judgeSelection,
  pitchClassesOf,
} from "@/utils/chordQuiz/judge";

describe("judgeSelection", () => {
  it("集合完全相等且无错点 → 1 分", () => {
    const v = judgeSelection([0, 4, 7], [0, 4, 7], 0);
    expect(v.exact).toBe(true);
    expect(v.points).toBe(1);
    expect(v.missing).toEqual([]);
    expect(v.extra).toEqual([]);
  });

  it("重复八度归并：同一个音级点两次不算多余", () => {
    const v = judgeSelection([0, 4, 7], [0, 0, 4, 7], 0);
    expect(v.exact).toBe(true);
    expect(v.extra).toEqual([]);
  });

  it("漏一个音：得分为 2/3", () => {
    const v = judgeSelection([0, 4, 7], [0, 4], 0);
    expect(v.exact).toBe(false);
    expect(v.missing).toEqual([7]);
    expect(v.points).toBe(0.67);
  });

  it("多一个音：扣 0.25", () => {
    const v = judgeSelection([0, 4, 7], [0, 4, 7, 11], 0);
    expect(v.exact).toBe(false);
    expect(v.extra).toEqual([11]);
    expect(v.points).toBe(1 - EXTRA_PENALTY);
  });

  it("全对但中途误点两次：1 - 2×0.15 = 0.70", () => {
    const v = judgeSelection([0, 4, 7], [0, 4, 7], 2);
    expect(v.exact).toBe(true);
    expect(v.points).toBe(0.7);
  });

  it("错点扣分封顶：点 10 次与点 3 次结果相同", () => {
    const three = judgeSelection([0, 4, 7], [0, 4, 7], WRONG_CLICK_CAP);
    const ten = judgeSelection([0, 4, 7], [0, 4, 7], 10);
    expect(three.points).toBe(ten.points);
    expect(three.points).toBe(1 - WRONG_CLICK_PENALTY * WRONG_CLICK_CAP);
  });

  it("暴力试错（点满 12 个音级）拿不到分", () => {
    const target = [0, 4, 7, 11];
    const all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    const v = judgeSelection(target, all, 8);
    expect(v.exact).toBe(false);
    expect(v.extra).toHaveLength(8);
    expect(v.points).toBe(0);
  });

  it("空选择得 0 分且全部记为遗漏", () => {
    const v = judgeSelection([0, 4, 7], [], 0);
    expect(v.points).toBe(0);
    expect(v.missing).toEqual([0, 4, 7]);
  });
});

describe("pitchClassesOf", () => {
  it("普通音名", () => {
    expect(pitchClassesOf(["C", "E", "G"])).toEqual([0, 4, 7]);
  });

  it("重降号 Bbb 解析为 A(9) 而不是 C(0)", () => {
    // 这是 voicing.ts 的老缺陷：Bbb 曾被静默当成 0
    expect(pitchClassesOf(["C", "Eb", "Gb", "Bbb"])).toEqual([0, 3, 6, 9]);
  });

  it("忽略无法解析的音名", () => {
    expect(pitchClassesOf(["C", "X", "E"])).toEqual([0, 4]);
  });
});

describe("aggregateProgression", () => {
  const chord = (symbol: string, points: number, exact: boolean) => ({
    symbol,
    points,
    exact,
    missing: [],
    extra: [],
  });

  it("得分取均值，全对要求每个和弦都精确", () => {
    const result = aggregateProgression(
      [chord("Dm7", 1, true), chord("G7", 0.5, false), chord("CM7", 1, true)],
      2,
      1,
    );
    expect(result.points).toBe(0.83);
    expect(result.exact).toBe(false);
    expect(result.chordsTotal).toBe(3);
    expect(result.chordsExact).toBe(2);
  });

  it("全部精确才算整题全对", () => {
    const result = aggregateProgression(
      [chord("C", 1, true), chord("G", 1, true)],
      0,
      0,
    );
    expect(result.exact).toBe(true);
    expect(result.points).toBe(1);
  });

  it("空数组不判为全对", () => {
    const result = aggregateProgression([], 0, 0);
    expect(result.exact).toBe(false);
    expect(result.points).toBe(0);
  });
});
