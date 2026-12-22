<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type {
  AnswerResult,
  KeyboardRange,
  NotesDisplay,
  QuizQuestion,
  QuizStats,
} from "@/types";
import AnswerPad from "./AnswerPad.vue";

const props = defineProps<{
  question: QuizQuestion;
  questionIndex: number;
  totalCount: number;
  answeredCount: number;
  stats: QuizStats;
  answered: boolean;
  keyboardRange: KeyboardRange;
  showPiano: boolean;
  showIntervals: boolean;
  notesDisplay: NotesDisplay;
  soundEnabled: boolean;
  soundReady: boolean;
  result: AnswerResult | null;
  unlimited?: boolean;
}>();

const emit = defineEmits<{
  submit: [result: AnswerResult];
  play: [midis: number[]];
  "update:showPiano": [value: boolean];
  "update:showIntervals": [value: boolean];
  prev: [];
  next: [];
}>();

const { t } = useI18n();

const isLast = computed(() => props.questionIndex >= props.totalCount - 1);

const nextLabel = computed(() =>
  isLast.value && !props.unlimited ? t("quiz.showResult") : t("quiz.next"),
);

const badgeText = computed(() => t(`quiz.type.${props.question.kind}`));

/** 作答页统一：所有题型都必须先提交，才能进入下一题 */
const canAdvance = computed(() => props.answered);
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

    <AnswerPad
      :question="question"
      :keyboard-range="keyboardRange"
      :show-piano="showPiano"
      :show-intervals="showIntervals"
      :notes-display="notesDisplay"
      :sound-enabled="soundEnabled"
      :sound-ready="soundReady"
      :answered="answered"
      :result="result"
      @submit="emit('submit', $event)"
      @play="emit('play', $event)"
      @update:show-piano="emit('update:showPiano', $event)"
      @update:show-intervals="emit('update:showIntervals', $event)"
    />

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
        {{ nextLabel }}
      </button>
    </div>
  </section>
</template>
