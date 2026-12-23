import { describe, expect, it } from "vitest";
import { NOTE_NAMES } from "@/helpers";
import { ALL_CATALOG_TYPES } from "@/utils/chordQuiz/catalog";
import { getDifficultyTypes } from "@/utils/chordQuiz/difficulties";
import { createPickerState, pickDrillSpec } from "@/utils/chordQuiz/picker";
import {
  createShuffleBag,
  drawFromBag,
  shuffle,
} from "@/utils/chordQuiz/shuffle";
import type { PickOptions } from "@/utils/chordQuiz/picker";

function lcg(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

function baseOptions(overrides: Partial<PickOptions> = {}): PickOptions {
  return {
    mode: "notes",
    difficulty: "easy",
    state: createPickerState(),
    rng: lcg(42),
    ...overrides,
  };
}

function conceptKey(spec: {
  drill: string;
  root: string;
  chordType: string;
  variant?: string;
}): string {
  return `${spec.drill}:${spec.variant ?? ""}:${spec.root}:${spec.chordType}`;
}

describe("shuffle", () => {
  it("Fisher-Yates 洗牌保留全部元素且顺序由随机数决定", () => {
    const items = Array.from({ length: 20 }, (_, i) => i);
    const a = shuffle(items, lcg(1));
    const b = shuffle(items, lcg(2));
    expect([...a].sort((x, y) => x - y)).toEqual(items);
    expect(a).not.toEqual(b);
    expect(shuffle(items, lcg(1))).toEqual(a);
  });
});

describe("drawFromBag", () => {
  it("一袋内无放回发完才重洗，且相邻两项类型不同", () => {
    const bag = createShuffleBag<{ key: string; type: string }>();
    const rng = lcg(7);
    const candidates = Array.from({ length: 7 }, (_, i) => ({
      key: `k${i}`,
      type: `t${i}`,
    }));
    const first = Array.from({ length: 7 }, () =>
      drawFromBag(bag, candidates, rng, (c) => c.type),
    );
    expect(new Set(first.map((c) => c?.key)).size).toBe(7);
    const second = Array.from({ length: 7 }, () =>
      drawFromBag(bag, candidates, rng, (c) => c.type),
    );
    expect(new Set(second.map((c) => c?.key)).size).toBe(7);
    const all = [...first, ...second];
    for (let i = 1; i < all.length; i++) {
      expect(all[i]?.type).not.toBe(all[i - 1]?.type);
    }
  });
});

describe("pickDrillSpec 均匀洗牌发牌", () => {
  it("notes：一袋内覆盖全部 12 根音 × 难度类型，且不重复", () => {
    const types = getDifficultyTypes("construction", "easy");
    const state = createPickerState();
    const total = types.length * NOTE_NAMES.length;
    const seen = new Set<string>();
    for (let i = 0; i < total; i++) {
      const spec = pickDrillSpec(baseOptions({ state, rng: lcg(100 + i) }))!;
      expect(spec.drill).toBe("notes");
      expect(NOTE_NAMES).toContain(spec.root);
      expect(types).toContain(spec.chordType);
      const key = conceptKey(spec);
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    }
    expect(seen.size).toBe(total);
    expect(pickDrillSpec(baseOptions({ state, rng: lcg(999) }))).not.toBeNull();
  });

  it("omit / avoid：一袋内完整题面不重复，且相邻不同和弦类型", () => {
    for (const mode of ["omit", "avoid"] as const) {
      const state = createPickerState();
      const seen = new Set<string>();
      let lastType: string | null = null;
      for (let i = 0; i < 30; i++) {
        const spec = pickDrillSpec(
          baseOptions({ mode, state, rng: lcg(200 + i) }),
        )!;
        expect(spec.drill).toBe(mode);
        expect(NOTE_NAMES).toContain(spec.root);
        expect(spec.chordType).not.toBe(lastType);
        lastType = spec.chordType;
        const key = conceptKey(spec);
        expect(seen.has(key), key).toBe(false);
        seen.add(key);
      }
      expect(seen.size).toBe(30);
    }
  });

  it("mixed：三种题型均匀洗牌发牌，数量相同且相邻不同题型", () => {
    const state = createPickerState();
    const counts = { notes: 0, omit: 0, avoid: 0 };
    let last: string | null = null;
    for (let i = 0; i < 30; i++) {
      const spec = pickDrillSpec(
        baseOptions({ mode: "mixed", state, rng: lcg(300 + i) }),
      )!;
      expect(spec.drill).not.toBe(last);
      last = spec.drill;
      counts[spec.drill] += 1;
    }
    expect(counts).toEqual({ notes: 10, omit: 10, avoid: 10 });
  });

  it("完全随机：不同随机种子产生不同出题顺序，相同种子可复现", () => {
    const run = (seed: number): string[] => {
      const state = createPickerState();
      return Array.from({ length: 10 }, (_, i) =>
        conceptKey(
          pickDrillSpec(
            baseOptions({ mode: "mixed", state, rng: lcg(seed + i) }),
          )!,
        ),
      );
    };
    expect(run(11)).toEqual(run(11));
    expect(run(11)).not.toEqual(run(99));
  });

  it("forceDrill 与 poolDifficulty=all 覆盖模式与难度池（毕业自测）", () => {
    const state = createPickerState();
    const spec = pickDrillSpec(
      baseOptions({
        mode: "mixed",
        difficulty: "easy",
        poolDifficulty: "all",
        forceDrill: "avoid",
        state,
      }),
    )!;
    expect(spec.drill).toBe("avoid");
    expect(ALL_CATALOG_TYPES).toContain(spec.chordType);

    const state2 = createPickerState();
    const seen = new Set<string>();
    for (let i = 0; i < ALL_CATALOG_TYPES.length; i++) {
      const s = pickDrillSpec(
        baseOptions({
          mode: "mixed",
          poolDifficulty: "all",
          forceDrill: "omit",
          state: state2,
          rng: lcg(400 + i),
        }),
      )!;
      expect(s.drill).toBe("omit");
      expect(ALL_CATALOG_TYPES).toContain(s.chordType);
      const key = conceptKey(s);
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    }
    expect(seen.size).toBe(ALL_CATALOG_TYPES.length);
  });
});
