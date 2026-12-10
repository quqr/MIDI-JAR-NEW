import { computed, ref, watch } from "vue";
import { useVstAudio } from "./useVstAudio";
import { useVstStore } from "@/stores/vst";
import { quizSettingsPersisted as persisted } from "@/utils/chordQuiz/settings";
import {
  generateConstructionQuestion,
  generateProgressionQuestion,
  generateQuestion,
} from "@/utils/chordQuiz/generator";
import type {
  AnswerResult,
  QuizMode,
  QuizQuestion,
  QuizSettings,
  QuizStats,
} from "@/types";

function emptyStats(): QuizStats {
  return {
    total: 0,
    correct: 0,
    points: 0,
    streak: 0,
    bestStreak: 0,
    timings: [],
    correctSequence: [],
    hintPlays: 0,
  };
}

export function useChordQuiz() {
  const settings = ref<QuizSettings>(persisted.load().value);
  const questions = ref<QuizQuestion[]>([]);
  const questionIndex = ref(0);
  const answers = ref<Array<AnswerResult | null>>([]);
  const answerTimes = ref<Array<number | null>>([]);
  const stats = ref<QuizStats>(emptyStats());
  const sessionDone = ref(false);
  let questionStart = 0;

  const vstAudio = useVstAudio();
  const vstStore = useVstStore();

  watch(
    settings,
    (value) => {
      persisted.save(value);
    },
    { deep: true },
  );

  function pickMode(modes: readonly QuizMode[]): QuizMode {
    return modes[Math.floor(Math.random() * modes.length)] ?? "visual";
  }

  function buildFromSettings(id: number): QuizQuestion | null {
    const { questionType, difficulty } = settings.value;
    if (questionType === "construction") {
      return generateConstructionQuestion({ difficulty }, id);
    }
    if (questionType === "progression") {
      return generateProgressionQuestion(
        { difficulty, style: settings.value.progressionStyle },
        id,
      );
    }
    const modes = settings.value.modes.length
      ? settings.value.modes
      : (["visual"] as QuizMode[]);
    return generateQuestion({ difficulty, mode: pickMode(modes) }, id);
  }

  function buildQuestions(count: number): QuizQuestion[] {
    const list: QuizQuestion[] = [];
    let attempts = 0;
    while (list.length < count && attempts < count * 5) {
      attempts++;
      const q = buildFromSettings(list.length);
      if (q) list.push(q);
    }
    return list;
  }

  function startSession(overrides?: Partial<QuizSettings>) {
    if (overrides) settings.value = { ...settings.value, ...overrides };
    const list = buildQuestions(settings.value.questionCount);
    questions.value = list;
    answers.value = new Array<AnswerResult | null>(list.length).fill(null);
    answerTimes.value = new Array<number | null>(list.length).fill(null);
    questionIndex.value = 0;
    stats.value = emptyStats();
    sessionDone.value = false;
    questionStart = Date.now();
  }

  function isAnswered(index: number): boolean {
    return answers.value[index] !== null && answers.value[index] !== undefined;
  }

  function goTo(index: number): boolean {
    if (!questions.value.length) return false;
    const clamped = Math.max(0, Math.min(index, questions.value.length - 1));
    questionIndex.value = clamped;
    questionStart = Date.now();
    return true;
  }

  function prev(): boolean {
    return goTo(questionIndex.value - 1);
  }

  function next(): boolean {
    if (questionIndex.value + 1 >= questions.value.length) {
      sessionDone.value = true;
      return false;
    }
    questionIndex.value += 1;
    questionStart = Date.now();
    return true;
  }

  /** 提交一题的结果并结算统计 */
  function submitAnswer(result: AnswerResult) {
    if (answered.value || !questions.value.length) return;
    const index = questionIndex.value;
    answers.value[index] = result;
    const elapsed = Date.now() - questionStart;
    answerTimes.value[index] = elapsed;

    const s = stats.value;
    s.total += 1;
    s.points = Math.round((s.points + result.points) * 100) / 100;
    s.hintPlays += result.hintPlays;
    s.timings.push(elapsed);
    s.correctSequence.push(result.exact);
    if (result.exact) {
      s.correct += 1;
      s.streak += 1;
      s.bestStreak = Math.max(s.bestStreak, s.streak);
    } else {
      s.streak = 0;
    }
  }

  /** 识别题：选项序号即结果 */
  function selectAnswer(index: number) {
    if (answered.value || !questions.value.length) return;
    const current = questions.value[questionIndex.value];
    if (!current || current.kind !== "recognition") return;
    const exact = index === current.correctIndex;
    submitAnswer({
      points: exact ? 1 : 0,
      exact,
      wrongClicks: 0,
      hintPlays: 0,
      chordsTotal: 1,
      chordsExact: exact ? 1 : 0,
      selectedOptionIndex: index,
    });
  }

  function restart(sameQuestions: boolean) {
    if (sameQuestions && questions.value.length) {
      answers.value = new Array<AnswerResult | null>(
        questions.value.length,
      ).fill(null);
      answerTimes.value = new Array<number | null>(questions.value.length).fill(
        null,
      );
      questionIndex.value = 0;
      stats.value = emptyStats();
      sessionDone.value = false;
      questionStart = Date.now();
    } else {
      startSession();
    }
  }

  function playNotes(midis: readonly number[]): boolean {
    if (!vstStore.soundEnabled || !vstStore.canSound) return false;
    if (!midis.length) return false;
    vstAudio.stopAllNotes();
    for (const midi of midis) vstAudio.playNote(midi, 100, 1100);
    return true;
  }

  function stopNotes(): void {
    vstAudio.stopAllNotes();
  }

  const currentQuestion = computed<QuizQuestion | null>(
    () => questions.value[questionIndex.value] ?? null,
  );
  const answered = computed(() => isAnswered(questionIndex.value));
  /** 仅识别题有意义；构成/进行题由各自组件维护选择态 */
  const selectedIndex = computed(() => {
    const current = questions.value[questionIndex.value];
    const answer = answers.value[questionIndex.value];
    if (!current || current.kind !== "recognition" || !answer) return -1;
    return answer.selectedOptionIndex ?? -1;
  });
  const totalCount = computed(() => questions.value.length);
  const accuracy = computed(() =>
    stats.value.total > 0
      ? Math.round((stats.value.correct / stats.value.total) * 100)
      : 0,
  );
  const scorePct = computed(() =>
    stats.value.total > 0
      ? Math.round((stats.value.points / stats.value.total) * 100)
      : 0,
  );
  const avgTime = computed(() => {
    const timings = stats.value.timings;
    if (!timings.length) return 0;
    return Math.round(timings.reduce((a, b) => a + b, 0) / timings.length);
  });

  return {
    settings,
    questions,
    questionIndex,
    answers,
    answerTimes,
    answered,
    selectedIndex,
    stats,
    sessionDone,
    currentQuestion,
    totalCount,
    accuracy,
    scorePct,
    avgTime,
    startSession,
    selectAnswer,
    submitAnswer,
    goTo,
    prev,
    next,
    isAnswered,
    restart,
    playNotes,
    stopNotes,
  };
}
