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
      mode: "mixed",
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

describe("useChordQuiz 进度记录", () => {
  it("写入进度与错题，答错不改题目序列", () => {
    const quiz = useChordQuiz();
    quiz.startSession({ mode: "notes", difficulty: "easy", questionCount: 10 });
    const q0 = asDrill(quiz.questions.value[0]);
    const snapshot = quiz.questions.value.map((q) => ({ ...q }));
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
    expect(quiz.questions.value).toEqual(snapshot);

    quiz.next();
    const current = asDrill(quiz.currentQuestion.value);
    quiz.submitAnswer(
      result({ selectedPitchClasses: [...current.targetPitchClasses] }),
    );
    const updated = quiz.progress.value.byChord[key]!;
    expect(updated.attempts).toBe(1);
    expect(quiz.questions.value).toEqual(snapshot);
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

  it("一轮内不重复：池子足够时所有题目互不相同", () => {
    const keyOf = (q: QuizQuestion): string => {
      if (q.kind === "progression") return `${q.entryId}@${q.tonic}`;
      if (q.kind === "omit")
        return `omit:${q.variant}:${q.root}:${q.chordType}`;
      if (q.kind === "avoid") return `avoid:${q.root}:${q.chordType}`;
      return `notes:${q.root}:${q.chordType}`;
    };
    for (const difficulty of ["easy", "intermediate", "expert"] as const) {
      for (const mode of ["mixed", "notes", "omit"] as const) {
        const quiz = useChordQuiz();
        quiz.startSession({ mode, difficulty, questionCount: 20 });
        const keys = quiz.questions.value.map(keyOf);
        expect(new Set(keys).size, `${difficulty}/${mode}`).toBe(keys.length);
      }
    }
  });

  it("混合模式三种题型均匀分配，且相邻不同题型", () => {
    const quiz = useChordQuiz();
    quiz.startSession({ mode: "mixed", difficulty: "easy", questionCount: 20 });
    const drills = quiz.questions.value.map((q) => q.kind);
    const counts = {
      notes: drills.filter((d) => d === "notes").length,
      omit: drills.filter((d) => d === "omit").length,
      avoid: drills.filter((d) => d === "avoid").length,
    };
    for (const count of Object.values(counts)) {
      expect(count).toBeGreaterThanOrEqual(6);
      expect(count).toBeLessThanOrEqual(7);
    }
    expect(counts.notes + counts.omit + counts.avoid).toBe(20);
    for (let i = 1; i < drills.length; i++) {
      expect(drills[i]).not.toBe(drills[i - 1]);
    }
  });

  it("进行题一轮内分散出题且不与上一题重复", () => {
    const quiz = useChordQuiz();
    quiz.startSession({
      mode: "progression",
      difficulty: "easy",
      progressionStyle: "mix",
      questionCount: 20,
    });
    const keys = quiz.questions.value.map((q) =>
      q.kind === "progression" ? `${q.entryId}@${q.tonic}` : "",
    );
    expect(new Set(keys).size).toBeGreaterThanOrEqual(10);
    for (let i = 1; i < keys.length; i++) {
      expect(keys[i]).not.toBe(keys[i - 1]);
    }
  });

  it("相邻两题不共用同一和弦类型（含换根音与进行题换调）", () => {
    for (const difficulty of ["easy", "intermediate", "expert"] as const) {
      for (const mode of ["mixed", "notes", "progression"] as const) {
        const quiz = useChordQuiz();
        quiz.startSession({ mode, difficulty, questionCount: 20 });
        for (let i = 0; i < 20; i++) {
          quiz.goTo(i);
          quiz.submitAnswer(
            result({ points: 0, exact: false, chordsExact: 0 }),
          );
        }
        const types = quiz.questions.value.map((q) => {
          if (q.kind === "progression") return q.entryId;
          return q.chordType;
        });
        for (let i = 1; i < types.length; i++) {
          expect(
            types[i],
            `${difficulty}/${mode} index=${i} 出现相邻同类型`,
          ).not.toBe(types[i - 1]);
        }
      }
    }
  });

  it("完全随机：相同随机序列下进度不影响出题，独立会话顺序不同", () => {
    const signatures = (quiz: ReturnType<typeof useChordQuiz>): string =>
      quiz.questions.value
        .map((q) =>
          q.kind === "progression"
            ? `${q.entryId}@${q.tonic}`
            : `${q.kind}:${q.root}:${q.chordType}`,
        )
        .join("|");

    let seed = 12345;
    vi.spyOn(Math, "random").mockImplementation(() => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    });
    const a = useChordQuiz();
    a.startSession({ mode: "notes", difficulty: "expert", questionCount: 20 });
    const withFreshProgress = signatures(a);
    for (let i = 0; i < 20; i++) {
      a.goTo(i);
      a.submitAnswer(result({ points: 0, exact: false, chordsExact: 0 }));
    }
    seed = 12345;
    a.startSession({ mode: "notes", difficulty: "expert", questionCount: 20 });
    expect(signatures(a)).toBe(withFreshProgress);
    vi.restoreAllMocks();

    const b = useChordQuiz();
    b.startSession({ mode: "notes", difficulty: "expert", questionCount: 20 });
    expect(signatures(b)).not.toBe(withFreshProgress);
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

describe("useChordQuiz 单和弦专项练习", () => {
  it("只围绕指定和弦生成三类题", () => {
    const quiz = useChordQuiz();
    expect(quiz.startSingleChordSession("C#m7b5")).toBe(true);
    expect(quiz.singleChord.value).toBe("C#m7b5");
    expect(quiz.questions.value).toHaveLength(3);
    expect(quiz.questions.value.map((q) => q.kind)).toEqual([
      "notes",
      "omit",
      "avoid",
    ]);
    for (const raw of quiz.questions.value) {
      const q = asDrill(raw);
      expect(q.symbol).toBe("C#m7b5");
      expect(q.root).toBe("C#");
      expect(q.chordType).toBe("m7b5");
    }
    expect(quiz.sessionMode.value).toBe("mixed");
    expect(quiz.sessionGraduation.value).toBe(false);
  });

  it("再来一轮保持同一和弦；退出后清空", () => {
    const quiz = useChordQuiz();
    expect(quiz.startSingleChordSession("Cmaj7")).toBe(true);
    quiz.restart(false);
    expect(quiz.singleChord.value).toBe("Cmaj7");
    expect(quiz.questions.value).toHaveLength(3);
    expect(
      quiz.questions.value.every((q) => asDrill(q).symbol === "Cmaj7"),
    ).toBe(true);
    quiz.exitSingleChord();
    expect(quiz.singleChord.value).toBeNull();
    expect(quiz.questions.value).toHaveLength(0);
    expect(quiz.answers.value).toHaveLength(0);
  });

  it("不支持的和弦返回 false 且不产生题目", () => {
    const quiz = useChordQuiz();
    expect(quiz.startSingleChordSession("Cmaj7#11")).toBe(false);
    expect(quiz.singleChord.value).toBeNull();
    expect(quiz.questions.value).toHaveLength(0);
  });
});
