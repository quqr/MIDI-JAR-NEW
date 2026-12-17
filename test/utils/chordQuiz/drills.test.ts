import { describe, expect, it } from "vitest";
import {
  AVOID_FAST_MS,
  generateAvoidQuestion,
  generateNotesQuestion,
  generateOmitQuestion,
  notesFastMs,
  omitFastMs,
} from "@/utils/chordQuiz/drills";
import { ALL_CATALOG_TYPES } from "@/utils/chordQuiz/catalog";
import { NOTE_NAMES } from "@/helpers";

describe("流畅度阈值", () => {
  it("notes = 1200 + 450×音数", () => {
    expect(notesFastMs(3)).toBe(2550);
    expect(notesFastMs(4)).toBe(3000);
    expect(notesFastMs(6)).toBe(3900);
  });

  it("omit = 1500 + 400×选项数；avoid 固定 2200", () => {
    expect(omitFastMs(2)).toBe(2300);
    expect(omitFastMs(4)).toBe(3100);
    expect(AVOID_FAST_MS).toBe(2200);
  });
});

describe("generateNotesQuestion", () => {
  it("给根音与类型时结构确定", () => {
    const q = generateNotesQuestion(
      { difficulty: "easy", root: "C", chordType: "M" },
      7,
    )!;
    expect(q.kind).toBe("notes");
    expect(q.id).toBe(7);
    expect(q.symbol).toBe("CM");
    expect(q.root).toBe("C");
    expect(q.chordType).toBe("M");
    expect(q.chordNotes).toEqual(["C", "E", "G"]);
    expect(q.targetPitchClasses).toEqual([0, 4, 7]);
    expect(q.fastMs).toBe(2550);
    expect(q.playMidi).toHaveLength(3);
  });

  it("随机出题落在 easy 难度池内", () => {
    for (let i = 0; i < 30; i++) {
      const q = generateNotesQuestion({ difficulty: "easy" }, i)!;
      expect(q).not.toBeNull();
      expect(q.targetPitchClasses.length).toBeGreaterThanOrEqual(2);
      expect(q.targetPitchClasses.length).toBeLessThanOrEqual(3);
      expect(NOTE_NAMES).toContain(q.root);
    }
  });

  it("全目录 43 类都可生成，音级升序去重且落在 0–11", () => {
    for (const type of ALL_CATALOG_TYPES) {
      for (const root of ["C", "F#", "Bb"]) {
        const q = generateNotesQuestion(
          { difficulty: "expert", root, chordType: type },
          0,
        )!;
        expect(q, `${root}:${type}`).not.toBeNull();
        const pcs = q.targetPitchClasses;
        expect(pcs.length, `${root}:${type}`).toBe(new Set(pcs).size);
        expect(pcs, `${root}:${type}`).toEqual([...pcs].sort((a, b) => a - b));
        for (const pc of pcs) {
          expect(pc).toBeGreaterThanOrEqual(0);
          expect(pc).toBeLessThanOrEqual(11);
        }
        expect(pcs, `${root}:${type}`).toHaveLength(q.chordNotes.length);
      }
    }
  });

  it("dim7 的重降号音级解析正确", () => {
    const q = generateNotesQuestion(
      { difficulty: "expert", root: "C", chordType: "dim7" },
      0,
    )!;
    expect(q.targetPitchClasses).toEqual([0, 3, 6, 9]);
  });

  it("未知类型或根音返回 null", () => {
    expect(
      generateNotesQuestion({ difficulty: "easy", chordType: "nope" }, 0),
    ).toBeNull();
    expect(
      generateNotesQuestion({ difficulty: "easy", root: "H", chordType: "M" }, 0),
    ).toBeNull();
  });
});

describe("generateOmitQuestion", () => {
  it("omit 方向：选项为非根音构成音，答案为可省音", () => {
    const q = generateOmitQuestion(
      { difficulty: "easy", root: "C", chordType: "M", variant: "omit" },
      1,
    )!;
    expect(q.kind).toBe("omit");
    expect(q.variant).toBe("omit");
    expect(q.options.map((o) => o.pc)).toEqual([4, 7]);
    expect(q.options.map((o) => o.degree)).toEqual(["3", "5"]);
    expect(q.answerPitchClasses).toEqual([7]);
    expect(q.fastMs).toBe(omitFastMs(2));
  });

  it("keep 方向：答案为必留音", () => {
    const q = generateOmitQuestion(
      { difficulty: "easy", root: "C", chordType: "M", variant: "keep" },
      2,
    )!;
    expect(q.variant).toBe("keep");
    expect(q.answerPitchClasses).toEqual([4]);
  });

  it("未指定方向时由 rng 决定", () => {
    const omit = generateOmitQuestion(
      { difficulty: "easy", root: "C", chordType: "M" },
      0,
      () => 0,
    )!;
    const keep = generateOmitQuestion(
      { difficulty: "easy", root: "C", chordType: "M" },
      0,
      () => 0.9,
    )!;
    expect(omit.variant).toBe("omit");
    expect(keep.variant).toBe("keep");
  });

  it("三音和弦（如 M）不可省根音以外的必留音与本层规则一致", () => {
    const q = generateOmitQuestion(
      { difficulty: "easy", root: "C", chordType: "5", variant: "omit" },
      0,
    )!;
    expect(q.options.map((o) => o.pc)).toEqual([7]);
    expect(q.answerPitchClasses).toEqual([]);
  });
});

describe("generateAvoidQuestion", () => {
  it("大三和弦避免 11 音（C 调的 F）", () => {
    const q = generateAvoidQuestion(
      { difficulty: "easy", root: "C", chordType: "M" },
      3,
    )!;
    expect(q.kind).toBe("avoid");
    expect(q.answerPitchClasses).toEqual([5]);
    expect(q.fastMs).toBe(2200);
  });

  it("没有避免音的类型给空集", () => {
    for (const type of ["m", "m7", "dim"] as const) {
      const q = generateAvoidQuestion(
        { difficulty: "easy", root: "C", chordType: type },
        0,
      )!;
      expect(q.answerPitchClasses, type).toEqual([]);
    }
  });

  it("随机出题结构完整", () => {
    for (let i = 0; i < 20; i++) {
      const q = generateAvoidQuestion({ difficulty: "expert" }, i)!;
      expect(q).not.toBeNull();
      expect(ALL_CATALOG_TYPES).toContain(q.chordType);
      expect(q.targetPitchClasses.length).toBeGreaterThan(1);
    }
  });
});
