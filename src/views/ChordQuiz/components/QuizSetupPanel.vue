<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import RangeSlider from "@/components/common/RangeSlider.vue";
import type { RangeSliderValue } from "@/components/common/rangeSlider";
import type { DisplayMode, KeyboardRange, QuizDifficulty } from "@/types";
import {
  DIFFICULTY_OPTIONS,
  DISPLAY_OPTIONS,
  MODE_OPTIONS,
  QUESTION_COUNT_OPTIONS,
  RANGE_OPTIONS,
  type QuizModeChoice,
} from "../constants";
const props = defineProps<{
  difficulty: QuizDifficulty;
  mode: QuizModeChoice;
  display: DisplayMode;
  questionCount: 5 | 10 | 20;
  keyboardRange: KeyboardRange;
  sessionActive: boolean;
}>();
const emit = defineEmits<{
  "update:difficulty": [value: QuizDifficulty];
  "update:mode": [value: QuizModeChoice];
  "update:display": [value: DisplayMode];
  "update:questionCount": [value: 5 | 10 | 20];
  "update:keyboardRange": [value: KeyboardRange];
  start: [];
}>();
const { t } = useI18n();
const difficultyIndex = computed(() =>
  DIFFICULTY_OPTIONS.indexOf(props.difficulty),
);
const modeIndex = computed(() => MODE_OPTIONS.indexOf(props.mode));
const displayIndex = computed(() => DISPLAY_OPTIONS.indexOf(props.display));
const questionCountIndex = computed(() =>
  QUESTION_COUNT_OPTIONS.indexOf(props.questionCount),
);
const difficultyLabels = computed(() =>
  DIFFICULTY_OPTIONS.map((k) => t(`quiz.difficulty.${k}`)),
);
const modeLabels = computed(() => MODE_OPTIONS.map((k) => t(`quiz.mode.${k}`)));
const displayLabels = computed(() =>
  DISPLAY_OPTIONS.map((k) => t(`quiz.display.${k}`)),
);
const questionCountLabels = QUESTION_COUNT_OPTIONS.map(String);
function setDifficulty(index: RangeSliderValue): void {
  const v = DIFFICULTY_OPTIONS[Number(index)];
  if (v) emit("update:difficulty", v);
}
function setMode(index: RangeSliderValue): void {
  const v = MODE_OPTIONS[Number(index)];
  if (v) emit("update:mode", v);
}
function setDisplay(index: RangeSliderValue): void {
  const v = DISPLAY_OPTIONS[Number(index)];
  if (v) emit("update:display", v);
}
function setQuestionCount(index: RangeSliderValue): void {
  const v = QUESTION_COUNT_OPTIONS[Number(index)];
  if (v !== undefined) emit("update:questionCount", v);
}
</script>
<template>
  <section
    class="bg-base-200/40 rounded-2xl border border-base-content/5 p-4 sm:p-5"
  >
    <div
      class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-3"
    >
      <fieldset class="fieldset w-full lg:w-56">
        <legend class="fieldset-legend text-xs">
          {{ $t("quiz.difficultyLabel") }}
        </legend>
        <RangeSlider
          :model-value="difficultyIndex"
          :min="0"
          :max="DIFFICULTY_OPTIONS.length - 1"
          :step="1"
          :tick-labels="difficultyLabels"
          no-fill
          :disabled="sessionActive"
          :aria-label="$t('quiz.difficultyLabel')"
          @update:model-value="setDifficulty"
        />
      </fieldset>
      <fieldset class="fieldset w-full lg:w-60">
        <legend class="fieldset-legend text-xs">
          {{ $t("quiz.modeLabel") }}
        </legend>
        <RangeSlider
          :model-value="modeIndex"
          :min="0"
          :max="MODE_OPTIONS.length - 1"
          :step="1"
          :tick-labels="modeLabels"
          no-fill
          :disabled="sessionActive"
          :aria-label="$t('quiz.modeLabel')"
          @update:model-value="setMode"
        />
      </fieldset>
      <fieldset class="fieldset w-full lg:w-56">
        <legend class="fieldset-legend text-xs">
          {{ $t("quiz.displayLabel") }}
        </legend>
        <RangeSlider
          :model-value="displayIndex"
          :min="0"
          :max="DISPLAY_OPTIONS.length - 1"
          :step="1"
          :tick-labels="displayLabels"
          no-fill
          :disabled="sessionActive"
          :aria-label="$t('quiz.displayLabel')"
          @update:model-value="setDisplay"
        />
      </fieldset>
      <fieldset class="fieldset w-full lg:w-28">
        <legend class="fieldset-legend text-xs">
          {{ $t("quiz.countLabel") }}
        </legend>
        <RangeSlider
          :model-value="questionCountIndex"
          :min="0"
          :max="QUESTION_COUNT_OPTIONS.length - 1"
          :step="1"
          :tick-labels="questionCountLabels"
          no-fill
          :disabled="sessionActive"
          :aria-label="$t('quiz.countLabel')"
          @update:model-value="setQuestionCount"
        />
      </fieldset>
    </div>

    <div
      class="mt-4 pt-4 border-t border-base-content/10 flex flex-wrap items-center justify-between gap-3"
    >
      <div>
        <div class="flex items-center gap-1.5">
          <span class="text-xs font-medium text-base-content/70">
            {{ $t("quiz.keyboardRange.label") }}
          </span>
          <span class="badge badge-ghost badge-xs">
            {{ $t("quiz.keyboardRange.hint") }}
          </span>
        </div>
        <div class="join mt-1.5" role="group">
          <button
            v-for="range in RANGE_OPTIONS"
            :key="range"
            type="button"
            class="btn btn-sm join-item w-16"
            :class="keyboardRange === range ? 'btn-primary' : 'btn-ghost'"
            :aria-pressed="keyboardRange === range"
            @click="emit('update:keyboardRange', range)"
          >
            {{ $t(`quiz.keyboardRange.${range}Short`) }}
          </button>
        </div>
      </div>
      <button
        v-if="!sessionActive"
        type="button"
        class="btn btn-primary btn-sm rounded-full px-6 min-h-11"
        @click="emit('start')"
      >
        <svg
          class="w-4 h-4"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <polygon points="6 3 20 12 6 21 6 3" />
        </svg>
        {{ $t("quiz.start") }}
      </button>
    </div>
  </section>
</template>
