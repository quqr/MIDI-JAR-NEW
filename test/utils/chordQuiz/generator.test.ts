import { describe, expect, it } from "vitest";
import {
  buildPlayMidi,
  buildSymbol,
  generateProgressionQuestion,
  getChordNoteNames,
  pickRoot,
} from "@/utils/chordQuiz/generator";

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

describe("buildPlayMidi", () => {
  it("playMidi 落在 60-83", () => {
    for (const m of buildPlayMidi(["C", "E", "G"])) {
      expect(m).toBeGreaterThanOrEqual(60);
      expect(m).toBeLessThanOrEqual(83);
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
      expect(chord.root.length).toBeGreaterThan(0);
      expect(chord.chordType.length).toBeGreaterThan(0);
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
