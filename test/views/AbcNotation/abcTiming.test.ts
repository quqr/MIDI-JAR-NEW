import { describe, expect, it } from "vitest";
import {
  buildTimeline,
  clamp,
  wholeToSeconds,
} from "@/views/AbcNotation/abcTiming";
import type { AbcNote } from "@/views/AbcNotation/types";

function note(over: Partial<AbcNote> = {}): AbcNote {
  return { midi: 60, startSec: 0, durationSec: 0.5, velocity: 0.8, ...over };
}

describe("clamp", () => {
  it("夹取到区间内", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(50, 0, 10)).toBe(10);
  });

  it("NaN 归到下界", () => {
    expect(clamp(Number.NaN, 2, 10)).toBe(2);
  });
});

describe("wholeToSeconds", () => {
  it("4/4 拍 120bpm：四分音符 = 0.5秒", () => {
    // msPerMeasure = 1000 * (60/120) * 4 = 2000；wholePerMeasure = 4/4 = 1
    expect(wholeToSeconds(0.25, 4, 4, 2000)).toBeCloseTo(0.5, 6);
  });

  it("6/8 拍 200bpm：八分音符 = 0.3 秒", () => {
    // msPerMeasure = 1000 * (60/200) * 6 = 1800；wholePerMeasure = 6/8 = 0.75
    // 全音符 = 1.8 / 0.75 = 2.4 秒；八分音符 = 2.4 / 8 = 0.3 秒
    expect(wholeToSeconds(0.125, 6, 8, 1800)).toBeCloseTo(0.3, 6);
  });

  it("3/4 拍 100bpm 全音符 = 2.4 秒", () => {
    // msPerMeasure = 1000 * (60/100) * 3 = 1800；wholePerMeasure = 3/4 = 0.75
    expect(wholeToSeconds(1, 3, 4, 1800)).toBeCloseTo(2.4, 6);
  });

  it("拍号分子为 0 时兜底 0，不产生 Infinity", () => {
    expect(wholeToSeconds(0.25, 0, 4, 2000)).toBe(0);
  });

  it("每小节毫秒数为 0 时兜底 0", () => {
    expect(wholeToSeconds(0.25, 4, 4, 0)).toBe(0);
  });

  it("whole 为 NaN 时兜底 0", () => {
    expect(wholeToSeconds(Number.NaN, 4, 4, 2000)).toBe(0);
  });
});

describe("buildTimeline", () => {
  it("空输入返回空轴与 null 音域", () => {
    const tl = buildTimeline([]);
    expect(tl.notes).toEqual([]);
    expect(tl.totalSec).toBe(0);
    expect(tl.minMidi).toBeNull();
    expect(tl.maxMidi).toBeNull();
  });

  it("按 起始秒→音高 排序（和弦音 abcjs 输出不按音高排序）", () => {
    const tl = buildTimeline([
      note({ midi: 62, startSec: 0 }),
      note({ midi: 48, startSec: 0 }),
      note({ midi: 55, startSec: 0 }),
      note({ midi: 60, startSec: 1 }),
    ]);
    expect(tl.notes.map((n) => n.midi)).toEqual([48, 55, 62, 60]);
  });

  it("总时长取最后一个音符的 start+dur", () => {
    const tl = buildTimeline([
      note({ startSec: 0, durationSec: 1 }),
      note({ startSec: 2, durationSec: 0.5 }),
    ]);
    expect(tl.totalSec).toBeCloseTo(2.5, 6);
  });

  it("夹取音高到 0-127、力度到 0-1、负时值归零", () => {
    const tl = buildTimeline([
      note({ midi: 999, velocity: 5, durationSec: -3 }),
    ]);
    expect(tl.notes[0].midi).toBe(127);
    expect(tl.notes[0].velocity).toBe(1);
    expect(tl.notes[0].durationSec).toBe(0);
  });

  it("丢弃起始时间为负的脏数据（而非夹到 0）", () => {
    expect(buildTimeline([note({ startSec: -1 })]).notes).toHaveLength(0);
  });

  it("丢弃 NaN 音符", () => {
    const tl = buildTimeline([
      note({ midi: Number.NaN }),
      note({ midi: 60, startSec: 0 }),
    ]);
    expect(tl.notes).toHaveLength(1);
  });

  it("音域覆盖全部音符", () => {
    const tl = buildTimeline([note({ midi: 72 }), note({ midi: 48 })]);
    expect(tl.minMidi).toBe(48);
    expect(tl.maxMidi).toBe(72);
  });
});
