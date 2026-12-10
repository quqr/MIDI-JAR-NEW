import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useChordQuiz } from "@/composables/useChordQuiz";

beforeEach(() => {
  setActivePinia(createPinia());
  localStorage.clear();
});

describe("useChordQuiz 会话", () => {
  it("按题型出题，题量与设置一致", async () => {
    const quiz = useChordQuiz();
    quiz.startSession({
      questionType: "construction",
      difficulty: "easy",
      questionCount: 5,
    });
    expect(quiz.questions.value).toHaveLength(5);
    expect(quiz.questions.value.every((q) => q.kind === "construction")).toBe(
      true,
    );
    expect(quiz.answers.value).toHaveLength(5);
    expect(quiz.answered.value).toBe(false);
  });

  it("进行题出题且每题都带和弦序列", async () => {
    const quiz = useChordQuiz();
    quiz.startSession({
      questionType: "progression",
      difficulty: "easy",
      progressionStyle: "jazz",
      questionCount: 5,
    });
    const list = quiz.questions.value;
    expect(list).toHaveLength(5);
    for (const q of list) {
      if (q.kind !== "progression") throw new Error("题型不符");
      expect(q.chords.length).toBeGreaterThan(2);
    }
  });

  it("得分与全对率各自独立累计", async () => {
    const quiz = useChordQuiz();
    quiz.startSession({
      questionType: "construction",
      difficulty: "easy",
      questionCount: 5,
    });

    // 第 1 题：全对
    quiz.submitAnswer({
      points: 1,
      exact: true,
      wrongClicks: 0,
      hintPlays: 0,
      chordsTotal: 1,
      chordsExact: 1,
    });
    expect(quiz.stats.value.total).toBe(1);
    expect(quiz.stats.value.correct).toBe(1);
    expect(quiz.stats.value.points).toBe(1);
    expect(quiz.stats.value.streak).toBe(1);
    expect(quiz.scorePct.value).toBe(100);
    expect(quiz.accuracy.value).toBe(100);

    quiz.next();
    // 第 2 题：漏一个音，0.67，用过提示
    quiz.submitAnswer({
      points: 0.67,
      exact: false,
      wrongClicks: 2,
      hintPlays: 1,
      chordsTotal: 1,
      chordsExact: 0,
    });

    expect(quiz.stats.value.total).toBe(2);
    expect(quiz.stats.value.correct).toBe(1);
    expect(quiz.stats.value.points).toBe(1.67);
    expect(quiz.stats.value.hintPlays).toBe(1);
    expect(quiz.stats.value.streak).toBe(0);
    expect(quiz.stats.value.bestStreak).toBe(1);
    expect(quiz.scorePct.value).toBe(84); // 1.67 / 2
    expect(quiz.accuracy.value).toBe(50);
  });

  it("同一题重复提交只结算一次", async () => {
    const quiz = useChordQuiz();
    quiz.startSession({ questionCount: 5 });
    const payload = {
      points: 1,
      exact: true,
      wrongClicks: 0,
      hintPlays: 0,
      chordsTotal: 1,
      chordsExact: 1,
    };
    quiz.submitAnswer(payload);
    quiz.submitAnswer(payload);
    expect(quiz.stats.value.total).toBe(1);
  });

  it("重做同题只清空作答，不重新出题", async () => {
    const quiz = useChordQuiz();
    quiz.startSession({ questionCount: 5 });
    const first = quiz.questions.value[0];
    quiz.selectAnswer(0);
    quiz.restart(true);
    expect(quiz.questions.value[0]).toEqual(first);
    expect(quiz.stats.value.total).toBe(0);
    expect(quiz.answered.value).toBe(false);
  });

  it("识别题选中正确项记为全对", async () => {
    const quiz = useChordQuiz();
    quiz.startSession({ questionType: "recognition", questionCount: 5 });
    const q = quiz.questions.value[0];
    if (q.kind !== "recognition") throw new Error("题型不符");
    quiz.selectAnswer(q.correctIndex);
    expect(quiz.answered.value).toBe(true);
    expect(quiz.stats.value.correct).toBe(1);
    expect(quiz.selectedIndex.value).toBe(q.correctIndex);
  });
});
