import { computed, ref, watch } from "vue";
import { useVstAudio } from "./useVstAudio";
import { useVstStore } from "@/stores/vst";
import { quizSettingsPersisted as persisted } from "@/utils/chordQuiz/settings";
import {
  createProgressionPickerState,
  generateProgressionQuestion,
} from "@/utils/chordQuiz/generator";
import { createPickerState, pickDrillSpec } from "@/utils/chordQuiz/picker";
import {
  saveGraduation,
  summarizeMastery,
  weakestConcepts,
  quizProgressPersisted,
  type MasterySummary,
  type WeakConcept,
} from "@/utils/chordQuiz/progress";
import {
  buildDrillQuestion,
  computeDrillBreakdown,
  emptyStats,
  graduationFromBreakdown,
  isDrillMode,
  isDrillQuestion,
  recordConceptAnswer,
  type DrillBreakdown,
  type DrillSlice,
} from "@/utils/chordQuiz/sessionHelpers";
import { ALL_CATALOG_TYPES } from "@/utils/chordQuiz/catalog";
import {
  createSingleChordQuestions,
  resolveSingleChordPractice,
} from "@/utils/chordQuiz/singleChord";
import type {
  AnswerResult,
  DrillKind,
  GraduationResult,
  PracticeMode,
  QuizProgress,
  QuizQuestion,
  QuizSettings,
  QuizStats,
} from "@/types";
import { GRADUATION_PER_DRILL } from "@/types";

export type { DrillBreakdown, DrillSlice };

export function useChordQuiz() {
  const settings = ref<QuizSettings>(persisted.load().value);
  const progress = ref<QuizProgress>(quizProgressPersisted.load().value);
  const questions = ref<QuizQuestion[]>([]);
  const questionIndex = ref(0);
  const answers = ref<Array<AnswerResult | null>>([]);
  const answerTimes = ref<Array<number | null>>([]);
  const stats = ref<QuizStats>(emptyStats());
  const sessionDone = ref(false);
  const sessionMode = ref<PracticeMode>(settings.value.mode);
  const sessionUnlimited = ref(false);
  const sessionGraduation = ref(false);
  const singleChord = ref<string | null>(null);
  let questionStart = 0;
  let nextId = 0;
  let pickerState = createPickerState();
  let progressionState = createProgressionPickerState();

  const vstAudio = useVstAudio();
  const vstStore = useVstStore();

  watch(
    settings,
    (value) => {
      persisted.save(value);
    },
    { deep: true },
  );

  function buildNextQuestion(forceDrill?: DrillKind): QuizQuestion | null {
    if (isDrillMode(sessionMode.value)) {
      const mode =
        sessionMode.value === "mixed"
          ? "mixed"
          : (sessionMode.value as "notes" | "omit" | "avoid");
      const spec = pickDrillSpec({
        mode,
        difficulty: settings.value.difficulty,
        poolDifficulty: sessionGraduation.value ? "all" : undefined,
        state: pickerState,
        forceDrill,
      });
      if (!spec) return null;
      return buildDrillQuestion(settings.value.difficulty, spec, nextId++);
    }
    return generateProgressionQuestion(
      {
        difficulty: settings.value.difficulty,
        style: settings.value.progressionStyle,
        includeLong: settings.value.includeLongProgressions,
      },
      nextId++,
      Math.random,
      progressionState,
    );
  }

  function resetSessionState(
    mode: PracticeMode,
    unlimited: boolean,
    graduation: boolean,
  ): void {
    sessionMode.value = mode;
    sessionUnlimited.value = unlimited;
    sessionGraduation.value = graduation;
    nextId = 0;
    pickerState = createPickerState();
    progressionState = createProgressionPickerState();
    stats.value = emptyStats();
    sessionDone.value = false;
    questionIndex.value = 0;
    singleChord.value = null;
  }

  /** 开始一轮普通练习（或混合 / 进行） */
  function startSession(overrides?: Partial<QuizSettings>) {
    if (overrides) settings.value = { ...settings.value, ...overrides };
    const mode = settings.value.mode;
    const unlimited =
      isDrillMode(mode) && settings.value.questionCount === "unlimited";
    const rawCount = settings.value.questionCount;
    const count =
      rawCount === "unlimited" && !isDrillMode(mode) ? 20 : rawCount;
    resetSessionState(mode, unlimited, false);
    const list: QuizQuestion[] = [];
    const target = unlimited ? 1 : (count as number);
    for (let i = 0; i < target; i++) {
      const q = buildNextQuestion();
      if (!q) break;
      list.push(q);
    }
    questions.value = list;
    answers.value = new Array<AnswerResult | null>(list.length).fill(null);
    answerTimes.value = new Array<number | null>(list.length).fill(null);
    questionStart = Date.now();
  }

  /** 毕业自测：全目录随机，notes/omit/avoid 各 20 题，不插回炉与易混题 */
  function startGraduation() {
    resetSessionState("mixed", false, true);
    const list: QuizQuestion[] = [];
    const drills: DrillKind[] = ["notes", "omit", "avoid"];
    for (const drill of drills) {
      for (let i = 0; i < GRADUATION_PER_DRILL; i++) {
        const q = buildNextQuestion(drill);
        if (!q) break;
        list.push(q);
      }
    }
    questions.value = list;
    answers.value = new Array<AnswerResult | null>(list.length).fill(null);
    answerTimes.value = new Array<number | null>(list.length).fill(null);
    questionStart = Date.now();
  }

  /** 单和弦专项练习：只生成当前和弦的 notes/omit/avoid 各一题 */
  function startSingleChordSession(chordName: string): boolean {
    const practice = resolveSingleChordPractice(chordName);
    if (!practice) return false;
    const list = createSingleChordQuestions(chordName, 0);
    if (!list) return false;
    resetSessionState("mixed", false, false);
    singleChord.value = practice.symbol;
    questions.value = list;
    answers.value = new Array<AnswerResult | null>(list.length).fill(null);
    answerTimes.value = new Array<number | null>(list.length).fill(null);
    nextId = list.length;
    questionStart = Date.now();
    return true;
  }

  /** 退出单和弦专项练习，回到普通设置/概览 */
  function exitSingleChord(): void {
    resetSessionState(settings.value.mode, false, false);
    questions.value = [];
    answers.value = [];
    answerTimes.value = [];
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

  function completeSession(): void {
    sessionDone.value = true;
    if (sessionGraduation.value) {
      const live = graduationLive.value;
      if (live) {
        saveGraduation(progress.value, {
          at: Date.now(),
          notes: live.notes,
          omit: live.omit,
          avoid: live.avoid,
        });
        quizProgressPersisted.save(progress.value);
      }
    }
  }

  function next(): boolean {
    if (!questions.value.length) return false;
    if (questionIndex.value + 1 >= questions.value.length) {
      if (sessionUnlimited.value) {
        const q = buildNextQuestion();
        if (!q) {
          completeSession();
          return false;
        }
        questions.value.push(q);
        answers.value.push(null);
        answerTimes.value.push(null);
        questionIndex.value += 1;
        questionStart = Date.now();
        return true;
      }
      completeSession();
      return false;
    }
    questionIndex.value += 1;
    questionStart = Date.now();
    return true;
  }

  /** 仅不限题量模式使用：提前结束并查看成绩 */
  function finish(): void {
    if (!sessionDone.value) completeSession();
  }

  /** 提交一题的结果并结算统计；答题不改变题目序列 */
  function submitAnswer(result: AnswerResult) {
    if (answered.value || !questions.value.length) return;
    const index = questionIndex.value;
    const question = questions.value[index];
    const elapsed = Date.now() - questionStart;
    const stored: AnswerResult = { ...result, elapsedMs: elapsed };
    if (question && isDrillQuestion(question)) {
      stored.fast = result.exact && elapsed <= question.fastMs;
    }
    answers.value[index] = stored;
    answerTimes.value[index] = elapsed;

    const s = stats.value;
    s.total += 1;
    s.points = Math.round((s.points + stored.points) * 100) / 100;
    s.hintPlays += stored.hintPlays;
    s.timings.push(elapsed);
    s.correctSequence.push(stored.exact);
    if (stored.exact) {
      s.correct += 1;
      s.streak += 1;
      s.bestStreak = Math.max(s.bestStreak, s.streak);
    } else {
      s.streak = 0;
    }

    if (question && isDrillQuestion(question)) {
      recordConceptAnswer(progress.value, question, stored, elapsed);
      quizProgressPersisted.save(progress.value);
    }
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
    } else if (sessionGraduation.value) {
      startGraduation();
    } else if (singleChord.value) {
      startSingleChordSession(singleChord.value);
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

  const drillBreakdown = computed<DrillBreakdown>(() =>
    computeDrillBreakdown(questions.value, answers.value),
  );
  const graduationLive = computed<GraduationResult | null>(() =>
    sessionGraduation.value
      ? graduationFromBreakdown(drillBreakdown.value)
      : null,
  );

  const mastery = computed<MasterySummary>(() =>
    summarizeMastery(progress.value, ALL_CATALOG_TYPES.length),
  );
  const weakest = computed<WeakConcept[]>(() =>
    weakestConcepts(progress.value, 5),
  );

  return {
    settings,
    progress,
    questions,
    questionIndex,
    answers,
    answerTimes,
    answered,
    stats,
    sessionDone,
    sessionMode,
    sessionUnlimited,
    sessionGraduation,
    singleChord,
    graduationLive,
    currentQuestion,
    totalCount,
    accuracy,
    scorePct,
    avgTime,
    drillBreakdown,
    mastery,
    weakest,
    startSession,
    startGraduation,
    startSingleChordSession,
    exitSingleChord,
    submitAnswer,
    goTo,
    prev,
    next,
    finish,
    isAnswered,
    restart,
    playNotes,
    stopNotes,
  };
}
