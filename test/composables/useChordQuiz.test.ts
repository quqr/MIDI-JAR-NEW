import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useChordQuiz } from "@/composables/useChordQuiz";
import type { AnswerResult, DrillQuestion, QuizQuestion } from "@/types";

beforeEach(() => {
  setActivePinia(createPinia());
  localStorage.clear();
  vi.restoreAllMocks();
});

function result(overrides: Partial<AnswerResult> = {}): AnswerResult {
  return {
    points: 1,
    exact: true,
    wrongClicks: 0,
    hintPlays: 0,
    chordsTotal: 1,
    chordsExact: 1,
    ...overrides,
  };
}

function asDrill(q: QuizQuestion | null): DrillQuestion {
  if (!q || (q.kind !== "notes" && q.kind !== "omit" && q.kind !== "avoid")) {
    throw new Error("题型不符");
  }
  return q;
}

function answerKeyOf(q: DrillQuestion): number[] {
  return q.kind === "notes" ? q.targetPitchClasses : q.answerPitchClasses;
}

describe("useChordQuiz 出题", () => {
  it("notes 模式按题量与难度出题", () => {
    const quiz = useChordQuiz();
    quiz.startSession({
      mode: "notes",
      difficulty: "easy",
      questionCount: 10,
    });
    expect(quiz.questions.value).toHaveLength(10);
    expect(
      quiz.questions.value.every(
        (q) =>
          q.kind === "notes" &&
          q.targetPitchClasses.length >= 2 &&
          q.targetPitchClasses.length <= 3,
      ),
    ).toBe(true);
    expect(quiz.answers.value).toHaveLength(10);
    expect(quiz.answered.value).toBe(false);
    expect(quiz.sessionUnlimited.value).toBe(false);
  });

  it("smart 模式混合三种核心题型", () => {
    const quiz = useChordQuiz();
    quiz.startSession({
      mode: "smart",
      difficulty: "easy",
      questionCount: 20,
    });
    const kinds = new Set(quiz.questions.value.map((q) => q.kind));
    for (const kind of kinds) {
      expect(["notes", "omit", "avoid"]).toContain(kind);
    }
    expect(kinds.size).toBeGreaterThanOrEqual(2);
  });

  it("omit / avoid 题带合法选项与答案", () => {
    const quiz = useChordQuiz();
    quiz.startSession({
      mode: "omit",
      difficulty: "easy",
      questionCount: 10,
    });
    for (const raw of quiz.questions.value) {
      const q = asDrill(raw);
      if (q.kind !== "omit") throw new Error("应为省略题");
      expect(["omit", "keep"]).toContain(q.variant);
      expect(q.fastMs).toBeGreaterThan(1500);
      for (const answerPc of q.answerPitchClasses) {
        expect(q.targetPitchClasses).toContain(answerPc);
      }
    }
    quiz.startSession({ mode: "avoid", difficulty: "easy", questionCount: 10 });
    for (const raw of quiz.questions.value) {
      const q = asDrill(raw);
      if (q.kind !== "avoid") throw new Error("应为避免音题");
      expect(q.fastMs).toBe(2200);
    }
  });

  it("进行题出题且每题都带和弦序列", () => {
    const quiz = useChordQuiz();
    quiz.startSession({
      mode: "progression",
      difficulty: "easy",
      progressionStyle: "jazz",
      questionCount: 10,
    });
    const list = quiz.questions.value;
    expect(list).toHaveLength(10);
    for (const q of list) {
      if (q.kind !== "progression") throw new Error("题型不符");
      expect(q.chords.length).toBeGreaterThan(2);
      expect(q.chords.length).toBeLessThanOrEqual(4);
    }
  });

  it("notes 题面设置随会话写入 settings", () => {
    const quiz = useChordQuiz();
    quiz.startSession({
      mode: "notes",
      difficulty: "easy",
      notesDisplay: "aural",
      questionCount: 10,
    });
    expect(quiz.settings.value.notesDisplay).toBe("aural");
    expect(quiz.questions.value.every((q) => q.kind === "notes")).toBe(true);
  });

  it("关闭钢琴与实时音程设置随会话写入 settings", () => {
    const quiz = useChordQuiz();
    quiz.startSession({
      mode: "notes",
      difficulty: "easy",
      showPiano: false,
      showIntervals: true,
      questionCount: 10,
    });
    expect(quiz.settings.value.showPiano).toBe(false);
    expect(quiz.settings.value.showIntervals).toBe(true);
  });
});

describe("useChordQuiz 结算", () => {
  it("得分与全对率各自独立累计，核心题写入用时与 fast", () => {
    const quiz = useChordQuiz();
    quiz.startSession({
      mode: "notes",
      difficulty: "easy",
      questionCount: 10,
    });

    quiz.submitAnswer(result());
    const first = quiz.answers.value[0]!;
    expect(first.elapsedMs).toBeGreaterThanOrEqual(0);
    expect(first.fast).toBe(true);
    expect(quiz.stats.value.total).toBe(1);
    expect(quiz.stats.value.correct).toBe(1);
    expect(quiz.stats.value.streak).toBe(1);

    quiz.next();
    quiz.submitAnswer(
      result({
        points: 0.67,
        exact: false,
        wrongClicks: 2,
        hintPlays: 1,
        chordsExact: 0,
      }),
    );
    expect(quiz.stats.value.total).toBe(2);
    expect(quiz.stats.value.correct).toBe(1);
    expect(quiz.stats.value.points).toBe(1.67);
    expect(quiz.stats.value.hintPlays).toBe(1);
    expect(quiz.stats.value.streak).toBe(0);
    expect(quiz.stats.value.bestStreak).toBe(1);
    expect(quiz.scorePct.value).toBe(84);
    expect(quiz.accuracy.value).toBe(50);
    expect(quiz.answers.value[1]!.fast).toBeFalsy();
  });

  it("同一题重复提交只结算一次", () => {
    const quiz = useChordQuiz();
    quiz.startSession({ mode: "notes", questionCount: 10 });
    quiz.submitAnswer(result());
    quiz.submitAnswer(result());
    expect(quiz.stats.value.total).toBe(1);
  });

  it("重做同题只清空作答，不重新出题", () => {
    const quiz = useChordQuiz();
    quiz.startSession({ mode: "notes", questionCount: 10 });
    const first = quiz.questions.value[0];
    quiz.submitAnswer(result());
    quiz.restart(true);
    expect(quiz.questions.value[0]).toEqual(first);
    expect(quiz.stats.value.total).toBe(0);
    expect(quiz.answered.value).toBe(false);
    expect(quiz.answers.value[0]).toBeNull();
  });

  it("超时答对不计 fast，盒不升", () => {
    const quiz = useChordQuiz();
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000);
    quiz.startSession({ mode: "notes", difficulty: "easy", questionCount: 10 });
    const q = asDrill(quiz.questions.value[0]);
    now.mockReturnValue(1_000 + q.fastMs + 200);
    quiz.submitAnswer(
      result({ selectedPitchClasses: [...q.targetPitchClasses] }),
    );
    const stored = quiz.answers.value[0]!;
    expect(stored.exact).toBe(true);
    expect(stored.fast).toBe(false);
    expect(stored.elapsedMs).toBe(q.fastMs + 200);
    const stat = quiz.progress.value.byChord[`${q.root}:${q.chordType}`]!;
    expect(stat.attempts).toBe(1);
    expect(stat.box).toBe(0);
  });
});

describe("useChordQuiz 进度与回炉", () => {
  it("写入进度、错题，并在回炉题答对后标记解决", () => {
    const quiz = useChordQuiz();
    quiz.startSession({ mode: "notes", difficulty: "easy", questionCount: 10 });
    const q0 = asDrill(quiz.questions.value[0]);
    const key = `${q0.root}:${q0.chordType}`;

    quiz.submitAnswer(
      result({
        points: 0,
        exact: false,
        chordsExact: 0,
        selectedPitchClasses: [],
      }),
    );
    const stat = quiz.progress.value.byChord[key]!;
    expect(stat.attempts).toBe(1);
    expect(stat.box).toBe(0);
    expect(quiz.progress.value.mistakes).toHaveLength(1);
    expect(quiz.progress.value.mistakes[0]!.conceptKey).toBe(key);

    // 错题回炉排在 2 题后（index 2）
    const requeued = asDrill(quiz.questions.value[2]);
    expect(requeued.kind).toBe("notes");
    expect(requeued.root).toBe(q0.root);
    expect(requeued.chordType).toBe(q0.chordType);
    expect(quiz.answers.value[2]).toBeNull();

    quiz.next();
    quiz.next();
    expect(quiz.questionIndex.value).toBe(2);
    const current = asDrill(quiz.currentQuestion.value);
    quiz.submitAnswer(
      result({ selectedPitchClasses: [...current.targetPitchClasses] }),
    );
    const updated = quiz.progress.value.byChord[key]!;
    expect(updated.attempts).toBe(2);
    expect(updated.exacts).toBe(1);
    expect(updated.box).toBe(1);
    expect(quiz.progress.value.mistakes[0]!.resolvedAt).not.toBeNull();
  });

  it("错题回炉跳过已作答槽位，顺延到下一未答槽位", () => {
    const quiz = useChordQuiz();
    quiz.startSession({ mode: "notes", difficulty: "easy", questionCount: 10 });
    const original2 = quiz.questions.value[2];
    quiz.goTo(2);
    quiz.submitAnswer(result());
    quiz.goTo(0);
    const q0 = asDrill(quiz.questions.value[0]);
    quiz.submitAnswer(result({ points: 0, exact: false, chordsExact: 0 }));
    expect(quiz.questions.value[2]).toEqual(original2);
    const slot3 = asDrill(quiz.questions.value[3]);
    expect(slot3.root).toBe(q0.root);
    expect(slot3.chordType).toBe(q0.chordType);
  });

  it("不限题量：懒出题并可提前结束", () => {
    const quiz = useChordQuiz();
    quiz.startSession({
      mode: "notes",
      difficulty: "easy",
      questionCount: "unlimited",
    });
    expect(quiz.sessionUnlimited.value).toBe(true);
    expect(quiz.questions.value).toHaveLength(1);
    expect(quiz.next()).toBe(true);
    expect(quiz.questions.value).toHaveLength(2);
    expect(quiz.questionIndex.value).toBe(1);
    expect(quiz.next()).toBe(true);
    expect(quiz.questions.value).toHaveLength(3);
    quiz.finish();
    expect(quiz.sessionDone.value).toBe(true);
  });

  it("掌握概览与薄弱项由进度派生", () => {
    const quiz = useChordQuiz();
    expect(quiz.mastery.value.notes).toEqual({
      total: 516,
      comfortable: 0,
      mastered: 0,
    });
    expect(quiz.mastery.value.omit.total).toBe(43);
    expect(quiz.mastery.value.avoid.total).toBe(43);
    expect(quiz.weakest.value).toEqual([]);
  });
});

describe("useChordQuiz 毕业自测", () => {
  it("生成三类各 20 题，全部快速答对后达标并存档", () => {
    const quiz = useChordQuiz();
    quiz.startGraduation();
    expect(quiz.sessionGraduation.value).toBe(true);
    expect(quiz.questions.value).toHaveLength(60);
    const counts = { notes: 0, omit: 0, avoid: 0 };
    for (const raw of quiz.questions.value) {
      const q = asDrill(raw);
      counts[q.kind] += 1;
    }
    expect(counts).toEqual({ notes: 20, omit: 20, avoid: 20 });

    for (let i = 0; i < 60; i++) {
      const q = asDrill(quiz.currentQuestion.value);
      quiz.submitAnswer(result({ selectedPitchClasses: [...answerKeyOf(q)] }));
      if (i < 59) expect(quiz.next()).toBe(true);
      else quiz.next();
    }
    expect(quiz.sessionDone.value).toBe(true);
    expect(quiz.stats.value.total).toBe(60);
    expect(quiz.graduationLive.value).toEqual({
      at: 0,
      notes: 20,
      omit: 20,
      avoid: 20,
    });
    const saved = quiz.progress.value.graduation!;
    expect(saved.notes).toBe(20);
    expect(saved.omit).toBe(20);
    expect(saved.avoid).toBe(20);
    expect(saved.at).toBeGreaterThan(0);
  });

  it("毕业自测不插入回炉与易混题，题量固定 60", () => {
    const quiz = useChordQuiz();
    quiz.startGraduation();
    const slot2 = quiz.questions.value[2];
    const slot3 = quiz.questions.value[3];
    quiz.submitAnswer(result({ points: 0, exact: false, chordsExact: 0 }));
    expect(quiz.questions.value).toHaveLength(60);
    expect(quiz.questions.value[2]).toBe(slot2);
    expect(quiz.questions.value[3]).toBe(slot3);
  });
});
