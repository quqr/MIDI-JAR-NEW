import { describe, expect, it } from "vitest";
import { Chord } from "tonal";
import {
  createSingleChordQuestions,
  isSingleChordPracticeSupported,
  resolveSingleChordPractice,
} from "@/utils/chordQuiz/singleChord";

describe("单和弦专项练习解析", () => {
  it("解析目录内和弦并返回规范符号、根音、类型与构成音", () => {
    const expected = Chord.get("C#m7b5");
    const practice = resolveSingleChordPractice("C#m7b5");
    expect(practice).toEqual({
      symbol: expected.symbol,
      root: "C#",
      chordType: "m7b5",
      chordNotes: expected.notes,
    });
    expect(isSingleChordPracticeSupported("C#m7b5")).toBe(true);
  });

  it("无效和弦或目录外和弦返回 null", () => {
    expect(resolveSingleChordPractice("")).toBeNull();
    expect(resolveSingleChordPractice("not-a-chord")).toBeNull();
    expect(resolveSingleChordPractice("Cmaj7#11")).toBeNull();
    expect(isSingleChordPracticeSupported("Cmaj7#11")).toBe(false);
  });
});

describe("单和弦专项题目", () => {
  it("为同一和弦生成 notes / omit / avoid 各一题且题面一致", () => {
    const list = createSingleChordQuestions("Cmaj7", 5);
    expect(list).not.toBeNull();
    expect(list!.map((q) => q.kind)).toEqual(["notes", "omit", "avoid"]);
    expect(list!.map((q) => q.id)).toEqual([5, 6, 7]);
    for (const q of list!) {
      expect(q.symbol).toBe(Chord.get("Cmaj7").symbol);
      expect(q.root).toBe("C");
      expect(q.chordType).toBe("M7");
      expect(q.chordNotes).toHaveLength(4);
    }
    const omit = list![1];
    expect(omit.kind).toBe("omit");
    if (omit.kind === "omit") expect(omit.variant).toBe("omit");
  });

  it("非法或目录外和弦不生成题目", () => {
    expect(createSingleChordQuestions("")).toBeNull();
    expect(createSingleChordQuestions("Cmaj7#11")).toBeNull();
  });
});
