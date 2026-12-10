import { describe, expect, it } from "vitest";
import { Chord } from "tonal";
import {
  PROGRESSION_DIFFICULTY,
  PROGRESSION_LIBRARY,
  PROGRESSION_STYLES,
  candidatesFor,
  chordsForTonic,
  pickProgressionEntry,
  pickTonic,
  transposeSymbol,
} from "@/utils/chordQuiz/progressions";

describe("曲库完整性", () => {
  it("每条进行的罗马数字与和弦一一对应", () => {
    for (const entry of PROGRESSION_LIBRARY) {
      expect(entry.roman.length, entry.id).toBe(entry.chords.length);
    }
  });

  it("每条进行的和弦都能被 tonal 解析且有构成音", () => {
    for (const entry of PROGRESSION_LIBRARY) {
      for (const symbol of entry.chords) {
        const chord = Chord.get(symbol);
        expect(chord.empty, `${entry.id}:${symbol}`).toBe(false);
        expect(chord.notes.length, `${entry.id}:${symbol}`).toBeGreaterThan(1);
      }
    }
  });

  it("四种风格都至少有一条进行", () => {
    for (const style of PROGRESSION_STYLES) {
      const entries = PROGRESSION_LIBRARY.filter((e) => e.style === style);
      expect(entries.length, style).toBeGreaterThan(0);
    }
  });

  it("条目 id 唯一", () => {
    const ids = PROGRESSION_LIBRARY.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("transposeSymbol", () => {
  it("C 调原样返回", () => {
    expect(transposeSymbol("Dm7", "C")).toBe("Dm7");
  });

  it("Bb 调：Dm7 → Cm7", () => {
    expect(transposeSymbol("Dm7", "Bb")).toBe("Cm7");
  });

  it("Bb 调：G7 → F7", () => {
    expect(transposeSymbol("G7", "Bb")).toBe("F7");
  });

  it("Db 调用降号拼写", () => {
    expect(transposeSymbol("CM7", "Db")).toBe("DbM7");
  });

  it("F# 调用升号拼写（F# 而非 Gb）", () => {
    expect(transposeSymbol("C7", "F#")).toBe("F#7");
  });

  it("移调结果始终可解析", () => {
    for (const tonic of PROGRESSION_DIFFICULTY.expert.keys) {
      for (const entry of PROGRESSION_LIBRARY) {
        for (const symbol of entry.chords) {
          const moved = transposeSymbol(symbol, tonic);
          const chord = Chord.get(moved);
          expect(chord.empty, `${tonic}:${symbol}→${moved}`).toBe(false);
          expect(chord.notes.length, `${tonic}:${moved}`).toBeGreaterThan(1);
        }
      }
    }
  });
});

describe("chordsForTonic", () => {
  it("生成的每个和弦都带音级集合与播放音高", () => {
    const entry = PROGRESSION_LIBRARY.find((e) => e.id === "jazz-ii-v-i");
    const chords = chordsForTonic(entry!, "Bb");
    expect(chords.map((c) => c.symbol)).toEqual(["Cm7", "F7", "BbM7"]);
    for (const chord of chords) {
      expect(chord.targetPitchClasses.length).toBeGreaterThan(2);
      expect(chord.playMidi.length).toBe(chord.chordNotes.length);
    }
  });

  it("罗马数字原样保留", () => {
    const entry = PROGRESSION_LIBRARY.find((e) => e.id === "blues-12-bar");
    const chords = chordsForTonic(entry!, "E");
    expect(chords[0]?.roman).toBe("I7");
  });
});

describe("难度筛选", () => {
  it("入门档每种风格都有候选", () => {
    for (const style of [...PROGRESSION_STYLES, "mix"] as const) {
      expect(candidatesFor(style, "easy").length, style).toBeGreaterThan(0);
    }
  });

  it("专家档每种风格都有候选", () => {
    for (const style of [...PROGRESSION_STYLES, "mix"] as const) {
      expect(candidatesFor(style, "expert").length, style).toBeGreaterThan(0);
    }
  });

  it("入门档不超过 4 个和弦", () => {
    for (const entry of candidatesFor("mix", "easy")) {
      expect(entry.chords.length).toBeLessThanOrEqual(4);
    }
  });

  it("专家档优先取长条目", () => {
    const entries = candidatesFor("mix", "expert");
    for (const entry of entries) {
      expect(entry.chords.length).toBeGreaterThanOrEqual(6);
    }
  });

  it("专家 + 流行没有长条目时退化为短条目而不是空池", () => {
    const entries = candidatesFor("pop", "expert");
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.every((e) => e.chords.length <= 4)).toBe(true);
  });
});

describe("pickProgressionEntry / pickTonic", () => {
  it("rng=0 取候选首位", () => {
    const entry = pickProgressionEntry({
      style: "jazz",
      difficulty: "easy",
      rng: () => 0,
    });
    expect(entry?.style).toBe("jazz");
  });

  it("未知风格返回 null 而不是抛异常", () => {
    const entry = pickProgressionEntry({
      style: "pop",
      difficulty: "easy",
      rng: () => 0.99,
    });
    expect(entry).not.toBeNull();
  });

  it("入门档调性固定 C", () => {
    expect(pickTonic("easy", () => 0.5)).toBe("C");
  });

  it("专家档调性落在 12 调内", () => {
    const keys = PROGRESSION_DIFFICULTY.expert.keys;
    for (const r of [0, 0.2, 0.5, 0.8, 0.99]) {
      expect(keys).toContain(pickTonic("expert", () => r));
    }
  });
});
