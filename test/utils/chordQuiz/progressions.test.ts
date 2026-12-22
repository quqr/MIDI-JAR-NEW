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
  it("60 条进行，四种风格数量为 16 / 15 / 17 / 12", () => {
    expect(PROGRESSION_LIBRARY).toHaveLength(60);
    const count = (style: string) =>
      PROGRESSION_LIBRARY.filter((e) => e.style === style).length;
    expect(count("pop")).toBe(16);
    expect(count("classical")).toBe(15);
    expect(count("jazz")).toBe(17);
    expect(count("blues")).toBe(12);
  });

  it("每条进行的罗马数字与和弦一一对应", () => {
    for (const entry of PROGRESSION_LIBRARY) {
      expect(entry.roman.length, entry.id).toBe(entry.chords.length);
      expect(entry.chords.length, entry.id).toBeGreaterThanOrEqual(3);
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

  it("条目 id 与 nameKey 唯一，长题仅限 12 小节 Blues", () => {
    const ids = PROGRESSION_LIBRARY.map((e) => e.id);
    const keys = PROGRESSION_LIBRARY.map((e) => e.nameKey);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(keys).size).toBe(keys.length);
    for (const entry of PROGRESSION_LIBRARY) {
      if (entry.long) expect(entry.chords.length, entry.id).toBe(12);
      expect([1, 2, 3], entry.id).toContain(entry.level);
    }
  });

  it("四种风格都至少有一条进行", () => {
    for (const style of PROGRESSION_STYLES) {
      const entries = PROGRESSION_LIBRARY.filter((e) => e.style === style);
      expect(entries.length, style).toBeGreaterThan(0);
    }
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
    expect(transposeSymbol("Cmaj7", "Db")).toBe("Dbmaj7");
  });

  it("F# 调用升号拼写（F# 而非 Gb）", () => {
    expect(transposeSymbol("C7", "F#")).toBe("F#7");
  });

  it("D 调等升号调用升号拼写（Em → F#m 而非 Gbm）", () => {
    expect(transposeSymbol("Em", "D")).toBe("F#m");
    expect(transposeSymbol("Em7", "D")).toBe("F#m7");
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
    expect(chords.map((c) => c.symbol)).toEqual(["Cm7", "F7", "Bbmaj7"]);
    for (const chord of chords) {
      expect(chord.targetPitchClasses.length).toBeGreaterThan(2);
      expect(chord.playMidi.length).toBe(chord.chordNotes.length);
    }
  });

  it("每个和弦都能反查目录规则键（root / chordType 非空）", () => {
    for (const tonic of PROGRESSION_DIFFICULTY.expert.keys) {
      for (const entry of PROGRESSION_LIBRARY) {
        for (const chord of chordsForTonic(entry, tonic)) {
          expect(chord.root, `${tonic}:${chord.symbol}`).toBeTruthy();
          expect(chord.chordType, `${tonic}:${chord.symbol}`).toBeTruthy();
        }
      }
    }
  });

  it("罗马数字原样保留", () => {
    const entry = PROGRESSION_LIBRARY.find((e) => e.id === "blues-12-bar");
    const chords = chordsForTonic(entry!, "E");
    expect(chords[0]?.roman).toBe("I7");
  });
});

describe("难度与 level 筛选", () => {
  it("入门档每种风格都有候选且不超过 4 个和弦", () => {
    for (const style of [...PROGRESSION_STYLES, "mix"] as const) {
      const entries = candidatesFor(style, "easy");
      expect(entries.length, style).toBeGreaterThan(0);
      for (const entry of entries) {
        expect(entry.chords.length, entry.id).toBeLessThanOrEqual(4);
        expect(entry.level, entry.id).toBe(1);
      }
    }
    expect(candidatesFor("pop", "easy")).toHaveLength(4);
    expect(candidatesFor("classical", "easy")).toHaveLength(4);
    expect(candidatesFor("jazz", "easy")).toHaveLength(4);
    expect(candidatesFor("blues", "easy")).toHaveLength(4);
  });

  it("进阶档取 level <= 2，且不含长题", () => {
    expect(candidatesFor("pop", "intermediate")).toHaveLength(10);
    expect(candidatesFor("classical", "intermediate")).toHaveLength(9);
    expect(candidatesFor("jazz", "intermediate")).toHaveLength(10);
    expect(candidatesFor("blues", "intermediate")).toHaveLength(8);
    expect(candidatesFor("mix", "intermediate")).toHaveLength(37);
    for (const entry of candidatesFor("mix", "intermediate")) {
      expect(entry.level, entry.id).toBeLessThanOrEqual(2);
      expect(entry.long, entry.id).toBeUndefined();
    }
  });

  it("专家档默认排长题，includeLong 后才加入", () => {
    expect(candidatesFor("mix", "expert")).toHaveLength(56);
    expect(candidatesFor("blues", "expert")).toHaveLength(8);
    expect(candidatesFor("mix", "expert", { includeLong: true })).toHaveLength(
      60,
    );
    expect(
      candidatesFor("blues", "expert", { includeLong: true }),
    ).toHaveLength(12);
    for (const entry of candidatesFor("mix", "expert")) {
      expect(entry.long, entry.id).toBeUndefined();
    }
  });

  it("流行专家档不会退化为空池", () => {
    const entries = candidatesFor("pop", "expert");
    expect(entries).toHaveLength(16);
    expect(entries.every((e) => e.level <= 3)).toBe(true);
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
    expect(entry?.level).toBe(1);
  });

  it("rng 接近 1 仍落在候选内", () => {
    const entry = pickProgressionEntry({
      style: "pop",
      difficulty: "easy",
      rng: () => 0.99,
    });
    expect(entry).not.toBeNull();
    expect(entry?.style).toBe("pop");
  });

  it("includeLong 透传给候选池", () => {
    const rng = () => 0.9999;
    const withoutLong = pickProgressionEntry({
      style: "blues",
      difficulty: "expert",
      rng,
    });
    const withLong = pickProgressionEntry({
      style: "blues",
      difficulty: "expert",
      includeLong: true,
      rng,
    });
    expect(withoutLong?.long).toBeUndefined();
    expect(withLong?.long).toBe(true);
  });

  it("入门档调性固定 C", () => {
    expect(pickTonic("easy", () => 0.5)).toBe("C");
  });

  it("专家档调性落在 12 调内", () => {
    const keys = PROGRESSION_DIFFICULTY.expert.keys;
    expect(keys).toHaveLength(12);
    for (const r of [0, 0.2, 0.5, 0.8, 0.99]) {
      expect(keys).toContain(pickTonic("expert", () => r));
    }
  });
});
