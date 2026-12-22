import { describe, expect, it } from "vitest";
import { NOTE_NAMES } from "@/helpers";
import { ALL_CATALOG_TYPES } from "@/utils/chordQuiz/catalog";
import { emptyProgress, emptyStat } from "@/utils/chordQuiz/progress";
import {
  chooseDrillKind,
  createPickerState,
  pickDrillSpec,
  siblingTypes,
} from "@/utils/chordQuiz/picker";
import { getDifficultyTypes } from "@/utils/chordQuiz/difficulties";
import type { DrillKind, QuizProgress } from "@/types";

function baseOptions(overrides: Record<string, unknown> = {}) {
  return {
    mode: "notes" as const,
    difficulty: "easy" as const,
    progress: emptyProgress(),
    state: createPickerState(),
    adaptive: false,
    questionCount: 20,
    rng: () => 0,
    ...overrides,
  };
}

describe("siblingTypes", () => {
  it("同族且只差一个音的类型互为兄弟", () => {
    const siblings = siblingTypes("M");
    expect(siblings).toContain("M7");
    expect(siblings).toContain("6");
    expect(siblings).toContain("add9");
    expect(siblings).not.toContain("m");
    expect(siblings).not.toContain("M7b5");
  });

  it("关系对称且不含自身", () => {
    expect(siblingTypes("M7")).toContain("M");
    expect(siblingTypes("M")).not.toContain("M");
  });

  it("未知类型返回空数组", () => {
    expect(siblingTypes("nope")).toEqual([]);
  });
});

describe("chooseDrillKind", () => {
  const types = getDifficultyTypes("construction", "easy");

  it("rng=0 落 notes，rng 接近 1 落 avoid", () => {
    const progress = emptyProgress();
    expect(chooseDrillKind(progress, types, () => 0)).toBe("notes");
    expect(chooseDrillKind(progress, types, () => 0.99)).toBe("avoid");
  });

  it("未掌握比例越高，占比越高（notes 仍为基础占比最高）", () => {
    const progress: QuizProgress = emptyProgress();
    for (const root of NOTE_NAMES) {
      for (const type of types) {
        progress.byChord[`${root}:${type}`] = {
          ...emptyStat(),
          attempts: 1,
          box: 3,
        };
      }
    }
    for (const type of types) {
      progress.byType[`omit:${type}`] = { ...emptyStat(), attempts: 1, box: 3 };
    }
    // notes/omit 全掌握，avoid 没练过：中段随机值应落到 avoid
    const counts: Record<DrillKind, number> = { notes: 0, omit: 0, avoid: 0 };
    for (let i = 0; i < 100; i++) {
      counts[chooseDrillKind(progress, types, () => i / 100)] += 1;
    }
    expect(counts.avoid).toBeGreaterThan(counts.notes);
    expect(counts.avoid).toBeGreaterThan(counts.omit);
  });
});

describe("pickDrillSpec", () => {
  it("notes：指定难度池内出题并记录状态", () => {
    const state = createPickerState();
    const spec = pickDrillSpec(baseOptions({ state }))!;
    expect(spec.drill).toBe("notes");
    expect(spec.root).toBe("C");
    expect(spec.chordType).toBe(getDifficultyTypes("construction", "easy")[0]);
    expect(state.usedKeys.has(`${spec.root}:${spec.chordType}`)).toBe(true);
    expect(state.rootCounts[spec.root]).toBe(1);
    expect(state.kindCounts.notes).toBe(1);
  });

  it("notes：一轮内概念去重，耗尽后才允许重复", () => {
    const types = getDifficultyTypes("construction", "easy");
    const state = createPickerState();
    const seen = new Set<string>();
    const total = types.length * NOTE_NAMES.length;
    for (let i = 0; i < total; i++) {
      const spec = pickDrillSpec(baseOptions({ state, rng: () => 0.37 }))!;
      const key = `${spec.root}:${spec.chordType}`;
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    }
    expect(seen.size).toBe(total);
    const again = pickDrillSpec(baseOptions({ state }))!;
    expect(again.drill).toBe("notes");
  });

  it("omit / avoid：按 type 去重，root 仍为合法音名", () => {
    const types = getDifficultyTypes("construction", "easy");
    for (const mode of ["omit", "avoid"] as const) {
      const state = createPickerState();
      const used = new Set<string>();
      for (let i = 0; i < types.length; i++) {
        const spec = pickDrillSpec(
          baseOptions({ mode, state, rng: () => 0.5 }),
        )!;
        expect(spec.drill).toBe(mode);
        expect(NOTE_NAMES).toContain(spec.root);
        expect(used.has(spec.chordType)).toBe(false);
        used.add(spec.chordType);
      }
      expect(used.size).toBe(types.length);
      expect(state.kindCounts[mode]).toBe(types.length);
    }
  });

  it("smart 模式按 chooseDrillKind 选题型", () => {
    const notes = pickDrillSpec(baseOptions({ mode: "smart", rng: () => 0 }))!;
    expect(notes.drill).toBe("notes");
    const avoid = pickDrillSpec(
      baseOptions({ mode: "smart", rng: () => 0.99 }),
    )!;
    expect(avoid.drill).toBe("avoid");
  });

  it("forceDrill 与 poolDifficulty=all 覆盖模式与难度池（毕业自测）", () => {
    const state = createPickerState();
    const spec = pickDrillSpec(
      baseOptions({
        mode: "smart",
        difficulty: "easy",
        poolDifficulty: "all",
        forceDrill: "avoid",
        state,
      }),
    )!;
    expect(spec.drill).toBe("avoid");
    const state2 = createPickerState();
    const seen = new Set<string>();
    for (let i = 0; i < ALL_CATALOG_TYPES.length; i++) {
      const s = pickDrillSpec(
        baseOptions({
          mode: "smart",
          poolDifficulty: "all",
          forceDrill: "omit",
          state: state2,
          rng: () => 0.61,
        }),
      )!;
      expect(seen.has(s.chordType)).toBe(false);
      seen.add(s.chordType);
    }
    expect(seen.size).toBe(ALL_CATALOG_TYPES.length);
    expect([...seen].sort()).toEqual([...ALL_CATALOG_TYPES].sort());
  });

  it("根音均衡：大量抽题后 12 个根音都出现且分布不过分集中", () => {
    const state = createPickerState();
    const counts: Record<string, number> = {};
    let seed = 12345;
    const rng = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let i = 0; i < 240; i++) {
      const spec = pickDrillSpec(
        baseOptions({
          mode: "notes",
          difficulty: "expert",
          poolDifficulty: "all",
          state,
          rng,
          questionCount: 240,
        }),
      )!;
      counts[spec.root] = (counts[spec.root] ?? 0) + 1;
    }
    expect(Object.keys(counts)).toHaveLength(12);
    const values = Object.values(counts);
    expect(Math.max(...values)).toBeLessThanOrEqual(30);
  });

  it("自适应权重偏向未掌握概念", () => {
    const progress = emptyProgress();
    const types = getDifficultyTypes("construction", "easy");
    const firstType = types[0]!;
    for (const root of NOTE_NAMES) {
      progress.byChord[`${root}:${firstType}`] = {
        ...emptyStat(),
        attempts: 5,
        box: 3,
      };
    }
    let pickedFirst = 0;
    let seed = 999;
    const rng = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let i = 0; i < 120; i++) {
      const spec = pickDrillSpec(
        baseOptions({
          difficulty: "expert",
          poolDifficulty: "all",
          progress,
          adaptive: true,
          rng,
          questionCount: 120,
        }),
      )!;
      if (spec.chordType === firstType && spec.root === "C") pickedFirst++;
    }
    // 已掌握 box3 权重 0.3，未练过 2.0，命中 C:firstType 的概率应明显低于随机
    expect(pickedFirst).toBeLessThan(12);
  });
});
