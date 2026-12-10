import { describe, expect, it } from "vitest";
import {
  buildOptions,
  buildPlayMidi,
  buildSymbol,
  buildVisualMidi,
  generateConstructionQuestion,
  generateProgressionQuestion,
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
    expect(q.kind).toBe("recognition");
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

describe("generateConstructionQuestion", () => {
  it("入门 3 音、进阶 4 音、专家 5–6 音", () => {
    for (let i = 0; i < 40; i++) {
      const easy = generateConstructionQuestion({ difficulty: "easy" }, i);
      expect(easy.targetPitchClasses).toHaveLength(3);

      const mid = generateConstructionQuestion(
        { difficulty: "intermediate" },
        i,
      );
      expect(mid.targetPitchClasses).toHaveLength(4);

      const expert = generateConstructionQuestion({ difficulty: "expert" }, i);
      expect(expert.targetPitchClasses.length).toBeGreaterThanOrEqual(5);
      expect(expert.targetPitchClasses.length).toBeLessThanOrEqual(6);
    }
  });

  it("目标音级升序去重，且与和弦音一一对应", () => {
    const q = generateConstructionQuestion({ difficulty: "intermediate" }, 0);
    expect(q.kind).toBe("construction");
    expect(q.targetPitchClasses).toEqual(
      [...new Set(q.targetPitchClasses)].sort((a, b) => a - b),
    );
    expect(q.targetPitchClasses).toHaveLength(q.chordNotes.length);
  });

  it("playMidi 落在 60–83 且与构成音等长", () => {
    const q = generateConstructionQuestion({ difficulty: "expert" }, 3);
    expect(q.playMidi).toHaveLength(q.chordNotes.length);
    for (const midi of q.playMidi) {
      expect(midi).toBeGreaterThanOrEqual(60);
      expect(midi).toBeLessThanOrEqual(83);
    }
  });

  it("减七和弦的 Bbb 不会被算成 C", () => {
    // 专家档类型池含 13 / 9#11 等，此处的关键回归点是重降号解析
    for (let i = 0; i < 30; i++) {
      const q = generateConstructionQuestion({ difficulty: "expert" }, i);
      expect(q.targetPitchClasses.length).toBe(
        new Set(q.targetPitchClasses).size,
      );
    }
  });
});

describe("generateProgressionQuestion", () => {
  it("入门档固定 C 调且不超过 4 个和弦", () => {
    for (let i = 0; i < 20; i++) {
      const q = generateProgressionQuestion(
        { difficulty: "easy", style: "mix" },
        i,
      );
      expect(q).not.toBeNull();
      expect(q!.tonic).toBe("C");
      expect(q!.chords.length).toBeLessThanOrEqual(4);
    }
  });

  it("每个和弦都有可用的目标音级", () => {
    const q = generateProgressionQuestion(
      { difficulty: "intermediate", style: "jazz" },
      1,
    );
    expect(q).not.toBeNull();
    expect(q!.kind).toBe("progression");
    for (const chord of q!.chords) {
      expect(chord.targetPitchClasses.length).toBeGreaterThan(2);
      expect(chord.symbol.length).toBeGreaterThan(0);
      expect(chord.roman.length).toBeGreaterThan(0);
    }
  });

  it("专家档可能跨到非 C 调", () => {
    const tonics = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const q = generateProgressionQuestion(
        { difficulty: "expert", style: "mix" },
        i,
      );
      if (q) tonics.add(q.tonic);
    }
    expect(tonics.size).toBeGreaterThan(1);
  });

  it("携带可用于展示的 nameKey", () => {
    const q = generateProgressionQuestion(
      { difficulty: "easy", style: "blues" },
      2,
    );
    expect(q!.nameKey).toBeTruthy();
  });
});
