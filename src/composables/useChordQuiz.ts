import { computed, ref, watch } from "vue";
import { useVstAudio } from "./useVstAudio";
import { useVstStore } from "@/stores/vst";
import { quizSettingsPersisted as persisted } from "@/utils/chordQuiz/settings";
import {
  generateProgressionQuestion,
  generateQuestion,
} from "@/utils/chordQuiz/generator";
import {
  createPickerState,
  pickDrillSpec,
  siblingTypes,
} from "@/utils/chordQuiz/picker";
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
  type ScheduledItem,
} from "@/utils/chordQuiz/sessionHelpers";
import { DrillScheduler } from "@/utils/chordQuiz/sessionScheduler";
import { ALL_CATALOG_TYPES } from "@/utils/chordQuiz/catalog";
import type {
  AnswerResult,
  DrillKind,
  GraduationResult,
  PracticeMode,
  QuizMode,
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
  let questionStart = 0;
  let nextId = 0;
  let pickerState = createPickerState();
  const scheduler = new DrillScheduler();
  let sessionBalanceCount = 20;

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

  function buildNextQuestion(
    slotIndex: number,
    forceDrill?: DrillKind,
  ): QuizQuestion | null {
    if (isDrillMode(sessionMode.value)) {
      if (!forceDrill && sessionUnlimited.value) {
        const queued = scheduler.takeQueued(slotIndex);
        if (queued) {
          const q = buildDrillQuestion(
            settings.value.difficulty,
            queued,
            nextId++,
          );
          if (q) return q;
        }
      }
      const mode =
        sessionMode.value === "smart"
          ? "smart"
          : (sessionMode.value as "notes" | "omit" | "avoid");
      const spec = pickDrillSpec({
        mode,
        difficulty: settings.value.difficulty,
        poolDifficulty: sessionGraduation.value ? "all" : undefined,
        progress: progress.value,
        state: pickerState,
        adaptive: settings.value.adaptivePractice,
        questionCount: sessionBalanceCount,
        forceDrill,
        now: Date.now(),
        rng: Math.random,
      });
      if (!spec) return null;
      return buildDrillQuestion(settings.value.difficulty, spec, nextId++);
    }
    if (sessionMode.value === "progression") {
      return generateProgressionQuestion(
        {
          difficulty: settings.value.difficulty,
          style: settings.value.progressionStyle,
          includeLong: settings.value.includeLongProgressions,
        },
        nextId++,
      );
    }
    const modes = settings.value.modes.length
      ? settings.value.modes
      : (["visual"] as QuizMode[]);
    return generateQuestion(
      { difficulty: settings.value.difficulty, mode: pickMode(modes) },
      nextId++,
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
    scheduler.reset();
    stats.value = emptyStats();
    sessionDone.value = false;
    questionIndex.value = 0;
  }

  /** 开始一轮普通练习（或识别/进行） */
  function startSession(overrides?: Partial<QuizSettings>) {
    if (overrides) settings.value = { ...settings.value, ...overrides };
    const mode = settings.value.mode;
    const unlimited = isDrillMode(mode) && settings.value.questionCount === "unlimited";
    const rawCount = settings.value.questionCount;
    const count =
      rawCount === "unlimited" && !isDrillMode(mode) ? 20 : rawCount;
    resetSessionState(mode, unlimited, false);
    const list: QuizQuestion[] = [];
    const target = unlimited ? 1 : (count as number);
    sessionBalanceCount = unlimited ? 20 : (target as number);
    for (let i = 0; i < target; i++) {
      const q = buildNextQuestion(list.length);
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
    resetSessionState("smart", false, true);
    const list: QuizQuestion[] = [];
    const drills: DrillKind[] = ["notes", "omit", "avoid"];
    sessionBalanceCount = GRADUATION_PER_DRILL * drills.length;
    for (const drill of drills) {
      for (let i = 0; i < GRADUATION_PER_DRILL; i++) {
        const q = buildNextQuestion(list.length, drill);
        if (!q) break;
        list.push(q);
      }
    }
    questions.value = list;
    answers.value = new Array<AnswerResult | null>(list.length).fill(null);
    answerTimes.value = new Array<number | null>(list.length).fill(null);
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
        const q = buildNextQuestion(questions.value.length);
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

  const scheduleContext = {
    unlimited: false,
    length: 0,
    isAnswered: (index: number): boolean =>
      answers.value[index] !== null && answers.value[index] !== undefined,
    build: (item: ScheduledItem) =>
      buildDrillQuestion(settings.value.difficulty, item, nextId++),
    apply: (target: number, question: QuizQuestion): void => {
      questions.value[target] = question;
      answers.value[target] = null;
      answerTimes.value[target] = null;
    },
  };

  /** 提交一题的结果并结算统计 */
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
      if (!sessionGraduation.value) {
        scheduleContext.unlimited = sessionUnlimited.value;
        scheduleContext.length = questions.value.length;
        if (!stored.exact) {
          scheduler.schedule(
            "requeue",
            {
              drill: question.kind,
              root: question.root,
              chordType: question.chordType,
              variant: question.kind === "omit" ? question.variant : undefined,
            },
            index,
            [2, 3],
            scheduleContext,
          );
        }
        if (
          question.kind === "notes" &&
          (!stored.exact || Math.random() < 0.35)
        ) {
          const siblings = siblingTypes(question.chordType);
          if (siblings.length) {
            const sibling =
              siblings[Math.floor(Math.random() * siblings.length)]!;
            scheduler.schedule(
              "contrast",
              { drill: "notes", root: question.root, chordType: sibling },
              index,
              [2, 3],
              scheduleContext,
            );
          }
        }
      }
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
    } else if (sessionGraduation.value) {
      startGraduation();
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
  /** 仅识别题有意义；其余题型由各自组件维护选择态 */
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
    selectedIndex,
    stats,
    sessionDone,
    sessionMode,
    sessionUnlimited,
    sessionGraduation,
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
    selectAnswer,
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
