import { computed, ref, watch } from "vue";
import { useSamplerService } from "./useSamplerService";
import { useSamplerStore } from "@/stores/sampler";
import { generateQuestion } from "@/utils/chordQuiz/generator";
import type { QuizMode, QuizQuestion, QuizSettings, QuizStats } from "@/types";
import { DEFAULT_QUIZ_SETTINGS } from "@/types";
const STORAGE_KEY = "chord-quiz-settings";
function emptyStats(): QuizStats {
  return {
    total: 0,
    correct: 0,
    streak: 0,
    bestStreak: 0,
    timings: [],
    correctSequence: [],
  };
}
function isValidCount(n: unknown): n is 5 | 10 | 20 {
  return n === 5 || n === 10 || n === 20;
}
function loadSettings(): QuizSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_QUIZ_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<QuizSettings>;
    const difficulty =
      parsed.difficulty === "easy" ||
      parsed.difficulty === "intermediate" ||
      parsed.difficulty === "expert"
        ? parsed.difficulty
        : DEFAULT_QUIZ_SETTINGS.difficulty;
    const modes = Array.isArray(parsed.modes)
      ? (parsed.modes as QuizMode[]).filter(
          (m) => m === "visual" || m === "scrambled" || m === "aural",
        )
      : DEFAULT_QUIZ_SETTINGS.modes;
    return {
      difficulty,
      modes: modes.length ? modes : DEFAULT_QUIZ_SETTINGS.modes,
      display:
        parsed.display === "keyboard" ||
        parsed.display === "notation" ||
        parsed.display === "both" ||
        parsed.display === "auto"
          ? parsed.display
          : DEFAULT_QUIZ_SETTINGS.display,
      keyboardRange:
        parsed.keyboardRange === "narrow" ||
        parsed.keyboardRange === "medium" ||
        parsed.keyboardRange === "wide"
          ? parsed.keyboardRange
          : DEFAULT_QUIZ_SETTINGS.keyboardRange,
      questionCount: isValidCount(parsed.questionCount)
        ? parsed.questionCount
        : DEFAULT_QUIZ_SETTINGS.questionCount,
    };
  } catch {
    return { ...DEFAULT_QUIZ_SETTINGS };
  }
}
export function useChordQuiz() {
  const settings = ref<QuizSettings>(loadSettings());
  const questions = ref<QuizQuestion[]>([]);
  const questionIndex = ref(0);
  const answers = ref<Array<number | null>>([]);
  const answerTimes = ref<Array<number | null>>([]);
  const stats = ref<QuizStats>(emptyStats());
  const sessionDone = ref(false);
  let questionStart = 0;
  const samplerService = useSamplerService();
  const samplerStore = useSamplerStore();
  watch(
    settings,
    (value) => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    },
    { deep: true },
  );
  function pickMode(modes: readonly QuizMode[]): QuizMode {
    return modes[Math.floor(Math.random() * modes.length)];
  }
  function startSession(overrides?: Partial<QuizSettings>) {
    if (overrides) {
      settings.value = { ...settings.value, ...overrides };
    }
    const count = settings.value.questionCount;
    const modes = settings.value.modes.length
      ? settings.value.modes
      : [pickMode(["visual", "scrambled", "aural"] as QuizMode[])];
    const list: QuizQuestion[] = [];
    for (let i = 0; i < count; i++) {
      list.push(
        generateQuestion(
          {
            difficulty: settings.value.difficulty,
            mode: pickMode(modes),
          },
          i,
        ),
      );
    }
    questions.value = list;
    answers.value = new Array<number | null>(count).fill(null);
    answerTimes.value = new Array<number | null>(count).fill(null);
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
  function selectAnswer(index: number) {
    if (answered.value || !questions.value.length) return;
    answers.value[questionIndex.value] = index;
    stats.value.total += 1;
    const current = questions.value[questionIndex.value];
    const isCorrect = index === current.correctIndex;
    const elapsed = Date.now() - questionStart;
    answerTimes.value[questionIndex.value] = elapsed;
    if (isCorrect) {
      stats.value.correct += 1;
      stats.value.streak += 1;
      stats.value.bestStreak = Math.max(
        stats.value.bestStreak,
        stats.value.streak,
      );
    } else {
      stats.value.streak = 0;
    }
    stats.value.timings.push(elapsed);
    stats.value.correctSequence.push(isCorrect);
  }
  function restart(sameQuestions: boolean) {
    if (sameQuestions) {
      answers.value = new Array<number | null>(questions.value.length).fill(
        null,
      );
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
  function playQuestion(): boolean {
    if (!samplerStore.soundEnabled || !samplerStore.isReady) return false;
    const current = questions.value[questionIndex.value];
    if (!current) return false;
    samplerService.stopAllNotes();
    for (const midi of current.playMidi) {
      samplerService.playNote(midi, 100, 1100);
    }
    return true;
  }
  const currentQuestion = computed<QuizQuestion | null>(
    () => questions.value[questionIndex.value] ?? null,
  );
  const answered = computed(() => isAnswered(questionIndex.value));
  const selectedIndex = computed(
    () => answers.value[questionIndex.value] ?? -1,
  );
  const progress = computed(
    () => questions.value.length, // 供 UI 显示 total；当前进度用 questionIndex
  );
  const accuracy = computed(() =>
    stats.value.total > 0
      ? Math.round((stats.value.correct / stats.value.total) * 100)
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
    totalCount: progress,
    accuracy,
    avgTime,
    startSession,
    selectAnswer,
    goTo,
    prev,
    next,
    isAnswered,
    restart,
    playQuestion,
  };
}
