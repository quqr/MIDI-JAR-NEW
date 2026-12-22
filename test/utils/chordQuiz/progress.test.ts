import { beforeEach, describe, expect, it } from "vitest";
import {
  BOX_INTERVAL_MS,
  BOX_WEIGHTS,
  MISTAKES_LIMIT,
  NEW_CONCEPT_WEIGHT,
  NOT_DUE_FACTOR,
  QUIZ_PROGRESS_KEY,
  conceptKeyFor,
  emptyProgress,
  emptyStat,
  getStat,
  quizProgressPersisted,
  recordDrillResult,
  sanitizeProgress,
  saveGraduation,
  statWeight,
  summarizeMastery,
  weakestConcepts,
} from "@/utils/chordQuiz/progress";
import type { QuizProgress } from "@/types";

beforeEach(() => {
  localStorage.clear();
});

function wrong(
  progress: QuizProgress,
  conceptKey: string,
  now: number,
  overrides: Partial<Parameters<typeof recordDrillResult>[1]> = {},
): void {
  recordDrillResult(progress, {
    drill: "notes",
    conceptKey,
    label: conceptKey,
    exact: false,
    elapsedMs: 800,
    fastMs: 1000,
    wrongPitchClasses: [7, 4],
    now,
    ...overrides,
  });
}

function fastRight(
  progress: QuizProgress,
  conceptKey: string,
  now: number,
  elapsedMs = 300,
  fastMs = 1000,
): void {
  recordDrillResult(progress, {
    drill: "notes",
    conceptKey,
    label: conceptKey,
    exact: true,
    elapsedMs,
    fastMs,
    now,
  });
}

describe("conceptKeyFor", () => {
  it("notes 用 root:type，omit / avoid 用 drill:type", () => {
    expect(conceptKeyFor("notes", "C", "M")).toBe("C:M");
    expect(conceptKeyFor("omit", "C", "M")).toBe("omit:M");
    expect(conceptKeyFor("avoid", "C", "M")).toBe("avoid:M");
  });
});

describe("recordDrillResult", () => {
  it("初始化记录并累加尝试与用时", () => {
    const p = emptyProgress();
    fastRight(p, "C:M", 100, 250);
    const stat = getStat(p, "notes", "C:M")!;
    expect(stat.attempts).toBe(1);
    expect(stat.exacts).toBe(1);
    expect(stat.timeMs).toBe(250);
    expect(stat.streak).toBe(1);
    expect(stat.box).toBe(1);
    expect(stat.lastAt).toBe(100);
    expect(p.updatedAt).toBe(100);
  });

  it("连续快速答对逐级升盒，封顶 3", () => {
    const p = emptyProgress();
    for (let i = 0; i < 5; i++) fastRight(p, "C:M", 100 + i);
    expect(getStat(p, "notes", "C:M")!.box).toBe(3);
    expect(getStat(p, "notes", "C:M")!.streak).toBe(5);
  });

  it("全对但超时：盒不变、连击清零、不计错题", () => {
    const p = emptyProgress();
    fastRight(p, "C:M", 100);
    fastRight(p, "C:M", 200);
    expect(getStat(p, "notes", "C:M")!.box).toBe(2);
    fastRight(p, "C:M", 300, 1500, 1000);
    const stat = getStat(p, "notes", "C:M")!;
    expect(stat.box).toBe(2);
    expect(stat.streak).toBe(0);
    expect(stat.exacts).toBe(3);
    expect(p.mistakes).toHaveLength(0);
  });

  it("答错回盒 0 并记错题（音级升序去重）", () => {
    const p = emptyProgress();
    fastRight(p, "C:M", 100);
    fastRight(p, "C:M", 200);
    wrong(p, "C:M", 300);
    const stat = getStat(p, "notes", "C:M")!;
    expect(stat.box).toBe(0);
    expect(stat.streak).toBe(0);
    expect(stat.exacts).toBe(2);
    expect(stat.lastWrongAt).toBe(300);
    expect(p.mistakes).toHaveLength(1);
    expect(p.mistakes[0]).toMatchObject({
      drill: "notes",
      conceptKey: "C:M",
      wrongPitchClasses: [4, 7],
      resolvedAt: null,
    });
  });

  it("同一概念重复答错只更新未解决错题；答对后标记解决", () => {
    const p = emptyProgress();
    wrong(p, "C:M", 100);
    wrong(p, "C:M", 200);
    expect(p.mistakes).toHaveLength(1);
    expect(p.mistakes[0]!.at).toBe(200);

    fastRight(p, "C:M", 300);
    expect(p.mistakes[0]!.resolvedAt).toBe(300);

    wrong(p, "C:M", 400);
    expect(p.mistakes).toHaveLength(2);
    expect(p.mistakes[1]!.resolvedAt).toBeNull();
  });

  it("错题超出上限时裁剪", () => {
    const p = emptyProgress();
    for (let i = 0; i < MISTAKES_LIMIT + 8; i++) {
      wrong(p, `C:M${i}`, 100 + i);
    }
    expect(p.mistakes).toHaveLength(MISTAKES_LIMIT);
  });
});

describe("statWeight", () => {
  it("关闭自适应时全部等权", () => {
    expect(statWeight(undefined, 1000, false)).toBe(1);
    expect(statWeight({ ...emptyStat(), box: 3 }, 1000, false)).toBe(1);
  });

  it("未练过给新概念权重", () => {
    expect(statWeight(undefined, 1000, true)).toBe(NEW_CONCEPT_WEIGHT);
    expect(statWeight({ ...emptyStat(), attempts: 0 }, 1000, true)).toBe(
      NEW_CONCEPT_WEIGHT,
    );
  });

  it("到期按盒权重，未到期再乘降权系数", () => {
    const now = 10 * 24 * 60 * 60 * 1000;
    const box0 = { ...emptyStat(), attempts: 1, box: 0 as const, lastAt: now };
    expect(statWeight(box0, now, true)).toBe(BOX_WEIGHTS[0]);

    const box1Due = {
      ...emptyStat(),
      attempts: 1,
      box: 1 as const,
      lastAt: now - BOX_INTERVAL_MS[1],
    };
    expect(statWeight(box1Due, now, true)).toBe(BOX_WEIGHTS[1]);

    const box1NotDue = {
      ...emptyStat(),
      attempts: 1,
      box: 1 as const,
      lastAt: now - BOX_INTERVAL_MS[1] + 1,
    };
    expect(statWeight(box1NotDue, now, true)).toBe(
      BOX_WEIGHTS[1] * NOT_DUE_FACTOR,
    );

    const box3Due = {
      ...emptyStat(),
      attempts: 1,
      box: 3 as const,
      lastAt: now - BOX_INTERVAL_MS[3],
    };
    expect(statWeight(box3Due, now, true)).toBe(BOX_WEIGHTS[3]);
  });
});

describe("sanitizeProgress", () => {
  it("非对象返回空进度", () => {
    expect(sanitizeProgress(null)).toEqual(emptyProgress());
    expect(sanitizeProgress("x")).toEqual(emptyProgress());
  });

  it("丢弃非法 stat、clamp 数值并过滤非法错题", () => {
    const p = sanitizeProgress({
      byChord: {
        "C:M": {
          attempts: 2,
          exacts: 9,
          timeMs: -5,
          streak: 1,
          box: 9,
          lastAt: 10,
          lastWrongAt: 5,
        },
        bad: "nope",
      },
      byType: { "omit:M": { attempts: 1 } },
      mistakes: [
        {
          drill: "notes",
          conceptKey: "C:M",
          label: "CM",
          at: 1,
          elapsedMs: 2,
          wrongPitchClasses: [4, 4, 99, -1, 1.5, 7],
          resolvedAt: null,
        },
        { drill: "bogus", conceptKey: "x" },
        { drill: "omit" },
      ],
      graduation: { at: 10, notes: 30, omit: 15, avoid: 20 },
      updatedAt: 7,
    });
    expect(p.byChord["C:M"]).toEqual({
      attempts: 2,
      exacts: 2,
      timeMs: 0,
      streak: 1,
      box: 3,
      lastAt: 10,
      lastWrongAt: 5,
    });
    expect(p.byChord["bad"]).toBeUndefined();
    expect(p.byType["omit:M"]).toEqual({ ...emptyStat(), attempts: 1 });
    expect(p.mistakes).toHaveLength(1);
    expect(p.mistakes[0]!.wrongPitchClasses).toEqual([4, 7]);
    expect(p.graduation).toEqual({ at: 10, notes: 20, omit: 15, avoid: 20 });
    expect(p.updatedAt).toBe(7);
  });
});

describe("quizProgressPersisted", () => {
  it("首次使用返回空进度", () => {
    const { value, source } = quizProgressPersisted.load();
    expect(source).toBe("empty");
    expect(value).toEqual(emptyProgress());
  });

  it("写入后可读回（信封 v1）", () => {
    const p = emptyProgress();
    fastRight(p, "C:M", 123);
    quizProgressPersisted.save(p);
    quizProgressPersisted.flush();
    const raw = JSON.parse(
      localStorage.getItem(QUIZ_PROGRESS_KEY) ?? "{}",
    ) as Record<string, unknown>;
    expect(raw.v).toBe(1);
    const { value } = quizProgressPersisted.load();
    expect(value.byChord["C:M"]?.attempts).toBe(1);
  });

  it("损坏数据回落空进度", () => {
    localStorage.setItem(QUIZ_PROGRESS_KEY, "{oops");
    expect(quizProgressPersisted.load().source).toBe("reset");
  });
});

describe("掌握概览与薄弱项", () => {
  it("summarizeMastery 按盒统计三类题型", () => {
    const p = emptyProgress();
    p.byChord["C:M"] = { ...emptyStat(), attempts: 2, box: 2 };
    p.byChord["D:M"] = { ...emptyStat(), attempts: 3, box: 3 };
    p.byType["omit:M"] = { ...emptyStat(), attempts: 3, box: 3 };
    p.byType["avoid:M"] = { ...emptyStat(), attempts: 2, box: 2 };
    p.byType["avoid:m"] = { ...emptyStat(), attempts: 1, box: 1 };
    const m = summarizeMastery(p, 43);
    expect(m.notes).toEqual({ total: 516, comfortable: 2, mastered: 1 });
    expect(m.omit).toEqual({ total: 43, comfortable: 1, mastered: 1 });
    expect(m.avoid).toEqual({ total: 43, comfortable: 1, mastered: 0 });
  });

  it("weakestConcepts 排除已掌握与未练过，按盒升序、次数降序", () => {
    const p = emptyProgress();
    p.byChord["C:M"] = { ...emptyStat(), attempts: 3, exacts: 1, box: 0 };
    p.byChord["D:M"] = { ...emptyStat(), attempts: 2, exacts: 2, box: 1 };
    p.byChord["E:M"] = { ...emptyStat(), attempts: 9, exacts: 9, box: 3 };
    p.byChord["F:M"] = { ...emptyStat(), attempts: 0, box: 0 };
    p.byType["omit:M"] = { ...emptyStat(), attempts: 5, exacts: 2, box: 0 };
    p.byType["avoid:M"] = { ...emptyStat(), attempts: 1, exacts: 1, box: 2 };
    const all = weakestConcepts(p, 10);
    expect(all.map((i) => `${i.drill}:${i.label}`)).toEqual([
      "omit:M",
      "notes:C:M",
      "notes:D:M",
      "avoid:M",
    ]);
    expect(weakestConcepts(p, 2)).toHaveLength(2);
    const notesItem = all.find((i) => i.drill === "notes" && i.label === "C:M");
    expect(notesItem).toMatchObject({ root: "C", chordType: "M" });
    const omitItem = all.find((i) => i.drill === "omit");
    expect(omitItem).toMatchObject({ root: "", chordType: "M" });
  });

  it("saveGraduation 写入结果并更新时间", () => {
    const p = emptyProgress();
    saveGraduation(p, { at: 500, notes: 19, omit: 18, avoid: 20 });
    expect(p.graduation).toEqual({ at: 500, notes: 19, omit: 18, avoid: 20 });
    expect(p.updatedAt).toBe(500);
  });
});
