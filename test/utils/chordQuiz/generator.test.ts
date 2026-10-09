import { describe, expect, it } from "vitest";
import {
  buildOptions,
  buildPlayMidi,
  buildSymbol,
  buildVisualMidi,
  generateQuestion,
  getChordNoteNames,
  pickRoot,
} from "@/utils/chordQuiz/generator";

/** 确定性 Rng：按序列吐值，耗尽后循环 */
function seqRng(values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length] ?? 0;
}

describe("pickRoot", () => {
  it("rng=0 取第一个根音 C，接近 1 取最后一个 B", () => {
    expect(pickRoot(() => 0)).toBe("C");
    expect(pickRoot(() => 0.9999)).toBe("B");
  });
});

describe("buildSymbol", () => {
  it("有效类型返回 tonal 符号", () => {
    expect(buildSymbol("C", "major")).toBe("CM");
    expect(buildSymbol("C", "m")).toBe("Cm");
  });

  it("无效类型回退为 root+type 拼接", () => {
    expect(buildSymbol("C", "not-a-chord")).toBe("Cnot-a-chord");
  });
});

describe("getChordNoteNames", () => {
  it("返回和弦音名", () => {
    expect(getChordNoteNames("C", "maj")).toEqual(["C", "E", "G"]);
  });

  it("无效类型返回空数组不抛", () => {
    expect(getChordNoteNames("C", "nope")).toEqual([]);
  });
});

describe("buildOptions", () => {
  it("恒为 4 个选项且包含正确答案", () => {
    for (const rng of [Math.random, seqRng([0.1, 0.5, 0.9])]) {
      const { options, correctIndex } = buildOptions("C", "maj", "easy", rng);
      expect(options).toHaveLength(4);
      expect(new Set(options).size).toBe(4);
      expect(options[correctIndex]).toBe(buildSymbol("C", "maj"));
    }
  });

  it("correctIndex 始终落在 0-3", () => {
    for (let i = 0; i < 20; i++) {
      const { correctIndex } = buildOptions("Ab", "m7", "intermediate");
      expect(correctIndex).toBeGreaterThanOrEqual(0);
      expect(correctIndex).toBeLessThanOrEqual(3);
    }
  });
});

describe("buildPlayMidi / buildVisualMidi", () => {
  it("playMidi 落在 60-83", () => {
    for (const m of buildPlayMidi(["C", "E", "G"])) {
      expect(m).toBeGreaterThanOrEqual(60);
      expect(m).toBeLessThanOrEqual(83);
    }
  });

  it("visualMidi 落在 48-83 且数量与输入一致", () => {
    const notes = ["C", "E", "G"];
    const midi = buildVisualMidi(notes);
    expect(midi).toHaveLength(notes.length);
    for (const m of midi) {
      expect(m).toBeGreaterThanOrEqual(48);
      expect(m).toBeLessThanOrEqual(83);
    }
  });
});

describe("generateQuestion", () => {
  it("产出结构完整且 id/mode 透传", () => {
    const q = generateQuestion({ difficulty: "easy", mode: "aural" }, 42);
    expect(q.id).toBe(42);
    expect(q.mode).toBe("aural");
    expect(q.options).toHaveLength(4);
    expect(q.options[q.correctIndex]).toBe(q.symbol);
    expect(q.chordNotes.length).toBeGreaterThan(0);
    expect(q.playMidi.length).toBe(q.chordNotes.length);
    expect(q.visualMidi.length).toBe(q.chordNotes.length);
  });

  it("同一种子产出完全一致的问题（可复现）", () => {
    const rng = seqRng([0.3, 0.6, 0.9, 0.2, 0.7, 0.4, 0.8, 0.1]);
    const a = generateQuestion({ difficulty: "easy", mode: "aural" }, 1, rng);
    const rng2 = seqRng([0.3, 0.6, 0.9, 0.2, 0.7, 0.4, 0.8, 0.1]);
    const b = generateQuestion({ difficulty: "easy", mode: "aural" }, 1, rng2);
    expect(b).toEqual(a);
  });
});
