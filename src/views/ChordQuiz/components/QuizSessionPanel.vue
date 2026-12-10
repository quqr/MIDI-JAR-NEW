<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type {
  AnswerResult,
  DisplayMode,
  KeyboardRange,
  QuizQuestion,
  QuizStats,
} from "@/types";
import AnswerArea from "./AnswerArea.vue";

const props = defineProps<{
  question: QuizQuestion;
  questionIndex: number;
  totalCount: number;
  answeredCount: number;
  stats: QuizStats;
  answered: boolean;
  selectedIndex: number;
  displayMode: DisplayMode;
  keyboardRange: KeyboardRange;
  soundEnabled: boolean;
  soundReady: boolean;
  result: AnswerResult | null;
}>();

const emit = defineEmits<{
  select: [index: number];
  submit: [result: AnswerResult];
  play: [midis: number[]];
  prev: [];
  next: [];
}>();

const { t } = useI18n();

const isLast = computed(() => props.questionIndex >= props.totalCount - 1);

const badgeText = computed(() =>
  props.question.kind === "recognition"
    ? t(`quiz.mode.${props.question.mode}`)
    : t(`quiz.type.${props.question.kind}`),
);

/** 构成/进行题必须先提交，避免「下一题」被误当成「下一个和弦」 */
const canAdvance = computed(
  () => props.question.kind === "recognition" || props.answered,
);
</script>

<template>
  <section
    class="card bg-base-100 shadow-sm border border-base-content/10 p-4 sm:p-6 space-y-5"
  >
    <div class="flex flex-wrap items-center gap-3">
      <span class="badge badge-soft badge-sm whitespace-nowrap">
        {{ badgeText }}
      </span>
      <span class="text-sm font-semibold tabular-nums whitespace-nowrap">
        {{ questionIndex + 1 }} / {{ totalCount }}
      </span>
      <progress
        class="progress progress-primary flex-1 min-w-24 h-1.5"
        :value="answeredCount"
        :max="totalCount"
      ></progress>
      <div class="flex items-center gap-1.5 whitespace-nowrap">
        <span class="badge badge-primary badge-sm gap-1">
          {{ $t("quiz.score") }} {{ stats.correct }}
        </span>
        <span class="badge badge-ghost badge-sm gap-1">
          {{ $t("quiz.streak") }} {{ stats.streak }}
        </span>
      </div>
    </div>

    <AnswerArea
      :question="question"
      :display-mode="displayMode"
      :keyboard-range="keyboardRange"
      :sound-enabled="soundEnabled"
      :sound-ready="soundReady"
      :answered="answered"
      :selected-index="selectedIndex"
      :result="result"
      @select="emit('select', $event)"
      @submit="emit('submit', $event)"
      @play="emit('play', $event)"
    />

    <div
      v-if="answered && question.kind === 'recognition'"
      class="flex items-center justify-center gap-2 text-sm"
      role="status"
    >
      <span
        class="badge gap-1 border py-2"
        :class="
          selectedIndex === question.correctIndex
            ? 'badge-soft bg-success/15 border-success/30 text-success'
            : 'badge-soft bg-error/15 border-error/30 text-error'
        "
      >
        <svg
          class="w-3.5 h-3.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <polyline
            v-if="selectedIndex === question.correctIndex"
            points="20 6 9 17 4 12"
          />
          <path v-else d="M18 6l-12 12M6 6l12 12" />
        </svg>
        {{ $t("quiz.correctAnswer") }}:
        <span class="font-mono font-bold">{{ question.symbol }}</span>
      </span>
    </div>

    <div class="flex items-center justify-between gap-3 pt-1">
      <button
        type="button"
        class="btn btn-outline btn-md min-w-28 rounded-full min-h-11"
        :disabled="questionIndex === 0"
        @click="emit('prev')"
      >
        {{ $t("quiz.prev") }}
      </button>
      <button
        type="button"
        class="btn btn-primary btn-md min-w-28 rounded-full min-h-11"
        :disabled="!canAdvance"
        :title="canAdvance ? undefined : $t('quiz.submitFirst')"
        @click="emit('next')"
      >
        <template v-if="isLast">
          {{ $t("quiz.showResult") }}
        </template>
        <template v-else>
          {{ $t("quiz.next") }}
        </template>
      </button>
    </div>
  </section>
</template>
