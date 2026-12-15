<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useChordQuiz } from "@/composables/useChordQuiz";
import { useVstStore } from "@/stores/vst";
import type {
  DisplayMode,
  KeyboardRange,
  PracticeMode,
  ProgressionStyleChoice,
  QuizDifficulty,
  QuizQuestionCount,
} from "@/types";
import QuizSetupPanel from "./components/QuizSetupPanel.vue";
import QuizOverview from "./components/QuizOverview.vue";
import QuizSessionPanel from "./components/QuizSessionPanel.vue";
import QuizResultPanel from "./components/QuizResultPanel.vue";
import { modeOf, resolveModes, type QuizModeChoice } from "./constants";

const router = useRouter();
const vstStore = useVstStore();
const quiz = useChordQuiz();

const {
  settings,
  progress,
  currentQuestion,
  questionIndex,
  answers,
  answered,
  selectedIndex,
  stats,
  sessionDone,
  sessionUnlimited,
  sessionGraduation,
  graduationLive,
  drillBreakdown,
  mastery,
  weakest,
  totalCount,
  accuracy,
  scorePct,
  avgTime,
} = quiz;

const practiceMode = ref<PracticeMode>(settings.value.mode);
const difficulty = ref<QuizDifficulty>(settings.value.difficulty);
const quizMode = ref<QuizModeChoice>(modeOf(settings.value.modes));
const display = ref<DisplayMode>(settings.value.display);
const questionCount = ref<QuizQuestionCount>(settings.value.questionCount);
const keyboardRange = ref<KeyboardRange>(
  settings.value.keyboardRange ?? "medium",
);
const progressionStyle = ref<ProgressionStyleChoice>(
  settings.value.progressionStyle ?? "mix",
);
const includeLongProgressions = ref(settings.value.includeLongProgressions);
const adaptivePractice = ref(settings.value.adaptivePractice);

watch(settings, (value) => {
  practiceMode.value = value.mode;
  difficulty.value = value.difficulty;
  quizMode.value = modeOf(value.modes);
  display.value = value.display;
  keyboardRange.value = value.keyboardRange ?? "medium";
  questionCount.value = value.questionCount;
  progressionStyle.value = value.progressionStyle ?? "mix";
  includeLongProgressions.value = value.includeLongProgressions;
  adaptivePractice.value = value.adaptivePractice;
});

const sessionActive = computed(
  () => currentQuestion.value !== null && !sessionDone.value,
);
const answeredCount = computed(
  () => answers.value.filter((a) => a !== null).length,
);
const settingsDisplay = computed(() =>
  sessionActive.value ? settings.value.display : display.value,
);
const soundEnabled = computed(() => vstStore.soundEnabled);
const soundReady = computed(() => vstStore.canSound);
const currentResult = computed(
  () => answers.value[questionIndex.value] ?? null,
);

const hasProgress = computed(() => {
  const p = progress.value;
  return (
    Object.keys(p.byChord).length > 0 ||
    Object.keys(p.byType).length > 0 ||
    p.mistakes.length > 0
  );
});

const perQuestion = computed(() => {
  const questions = quiz.questions.value;
  const answerTimes = quiz.answerTimes.value;
  return questions.map((_, i) => {
    const answer = answers.value[i] ?? null;
    return {
      index: i,
      correct: answer === null ? null : answer.exact,
      time: answerTimes[i] ?? null,
      points: answer?.points ?? 0,
    };
  });
});

function start(): void {
  quiz.startSession({
    mode: practiceMode.value,
    difficulty: difficulty.value,
    modes: resolveModes(quizMode.value),
    display: display.value,
    keyboardRange: keyboardRange.value,
    questionCount: questionCount.value,
    progressionStyle: progressionStyle.value,
    includeLongProgressions: includeLongProgressions.value,
    adaptivePractice: adaptivePractice.value,
  });
}

function startGraduation(): void {
  quiz.startGraduation();
}

function goHome(): void {
  router.push("/home");
}

function restart(sameQuestions: boolean): void {
  quiz.restart(sameQuestions);
}
</script>

<template>
  <div class="h-full overflow-y-auto">
    <div class="max-w-3xl mx-auto px-4 py-6 sm:px-6 flex flex-col gap-6">
      <header class="flex items-center gap-3">
        <div
          class="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0"
        >
          <svg
            class="w-5 h-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        </div>
        <div class="min-w-0">
          <h1 class="text-lg font-bold leading-tight">
            {{ $t("nav.chordQuiz") }}
          </h1>
          <p class="text-xs text-base-content/50 mt-0.5">
            {{ $t("quiz.subtitle") }}
          </p>
        </div>
      </header>

      <QuizSetupPanel
        :practice-mode="practiceMode"
        :difficulty="difficulty"
        :quiz-mode="quizMode"
        :display="display"
        :question-count="questionCount"
        :keyboard-range="keyboardRange"
        :progression-style="progressionStyle"
        :include-long-progressions="includeLongProgressions"
        :adaptive-practice="adaptivePractice"
        :session-active="sessionActive"
        @update:practice-mode="practiceMode = $event"
        @update:difficulty="difficulty = $event"
        @update:quiz-mode="quizMode = $event"
        @update:display="display = $event"
        @update:question-count="questionCount = $event"
        @update:keyboard-range="keyboardRange = $event"
        @update:progression-style="progressionStyle = $event"
        @update:include-long-progressions="includeLongProgressions = $event"
        @update:adaptive-practice="adaptivePractice = $event"
        @start="start"
      />

      <QuizResultPanel
        v-if="sessionDone"
        :accuracy="accuracy"
        :score-pct="scorePct"
        :stats="stats"
        :total-count="totalCount"
        :avg-time="avgTime"
        :per-question="perQuestion"
        :drill-breakdown="drillBreakdown"
        :graduation="graduationLive"
        :is-graduation="sessionGraduation"
        @again="restart(false)"
        @redo="restart(true)"
        @home="goHome"
      />

      <template v-else-if="sessionActive && currentQuestion">
        <div v-if="sessionUnlimited" class="flex justify-end -mb-3">
          <button
            type="button"
            class="btn btn-ghost btn-xs rounded-full"
            @click="quiz.finish()"
          >
            {{ $t("quiz.finish") }}
          </button>
        </div>
        <QuizSessionPanel
          :key="`${currentQuestion.kind}-${questionIndex}`"
          :question="currentQuestion"
          :question-index="questionIndex"
          :total-count="totalCount"
          :answered-count="answeredCount"
          :stats="stats"
          :answered="answered"
          :selected-index="selectedIndex"
          :display-mode="settingsDisplay"
          :keyboard-range="keyboardRange"
          :sound-enabled="soundEnabled"
          :sound-ready="soundReady"
          :result="currentResult"
          :unlimited="sessionUnlimited"
          @select="quiz.selectAnswer($event)"
          @submit="quiz.submitAnswer($event)"
          @play="quiz.playNotes($event)"
          @prev="quiz.prev()"
          @next="quiz.next()"
        />
      </template>

      <template v-else>
        <QuizOverview
          :mastery="mastery"
          :weakest="weakest"
          :graduation="progress.graduation"
          :has-progress="hasProgress"
          @start-graduation="startGraduation"
        />
        <section
          class="card bg-base-100 shadow-sm border border-base-content/10 py-14 flex flex-col items-center gap-3 text-center"
        >
          <div
            class="w-12 h-12 rounded-full bg-base-200 flex items-center justify-center"
          >
            <svg
              class="w-6 h-6 text-base-content/40"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </div>
          <p class="text-sm text-base-content/60">{{ $t("quiz.startHint") }}</p>
        </section>
      </template>
    </div>
  </div>
</template>
