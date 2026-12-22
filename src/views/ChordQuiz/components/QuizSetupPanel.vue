<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import RangeSlider from "@/components/common/RangeSlider.vue";
import type { RangeSliderValue } from "@/components/common/rangeSlider";
import type {
  KeyboardRange,
  NotesDisplay,
  PracticeMode,
  ProgressionStyleChoice,
  QuizDifficulty,
  QuizQuestionCount,
} from "@/types";
import {
  DIFFICULTY_OPTIONS,
  NOTES_DISPLAY_OPTIONS,
  PRACTICE_MODE_OPTIONS,
  PROGRESSION_STYLE_OPTIONS,
  QUESTION_COUNT_OPTIONS,
  RANGE_OPTIONS,
} from "../constants";

const props = defineProps<{
  practiceMode: PracticeMode;
  difficulty: QuizDifficulty;
  notesDisplay: NotesDisplay;
  questionCount: QuizQuestionCount;
  keyboardRange: KeyboardRange;
  showPiano: boolean;
  showIntervals: boolean;
  progressionStyle: ProgressionStyleChoice;
  includeLongProgressions: boolean;
  adaptivePractice: boolean;
  sessionActive: boolean;
}>();

const emit = defineEmits<{
  "update:practiceMode": [value: PracticeMode];
  "update:difficulty": [value: QuizDifficulty];
  "update:notesDisplay": [value: NotesDisplay];
  "update:questionCount": [value: QuizQuestionCount];
  "update:keyboardRange": [value: KeyboardRange];
  "update:showPiano": [value: boolean];
  "update:showIntervals": [value: boolean];
  "update:progressionStyle": [value: ProgressionStyleChoice];
  "update:includeLongProgressions": [value: boolean];
  "update:adaptivePractice": [value: boolean];
  start: [];
}>();

const { t } = useI18n();

const isProgression = computed(() => props.practiceMode === "progression");
const isNotesPrompt = computed(
  () => props.practiceMode === "notes" || props.practiceMode === "smart",
);
const isDrill = computed(
  () =>
    props.practiceMode === "smart" ||
    props.practiceMode === "notes" ||
    props.practiceMode === "omit" ||
    props.practiceMode === "avoid",
);

const typeIndex = computed(() =>
  PRACTICE_MODE_OPTIONS.indexOf(props.practiceMode),
);
const difficultyIndex = computed(() =>
  DIFFICULTY_OPTIONS.indexOf(props.difficulty),
);
const notesDisplayIndex = computed(() =>
  NOTES_DISPLAY_OPTIONS.indexOf(props.notesDisplay),
);
const questionCountIndex = computed(() =>
  QUESTION_COUNT_OPTIONS.indexOf(props.questionCount),
);
const styleIndex = computed(() =>
  PROGRESSION_STYLE_OPTIONS.indexOf(props.progressionStyle),
);

const typeLabels = computed(() =>
  PRACTICE_MODE_OPTIONS.map((k) => t(`quiz.type.${k}`)),
);
const difficultyLabels = computed(() =>
  DIFFICULTY_OPTIONS.map((k) => t(`quiz.difficulty.${k}`)),
);
const notesDisplayLabels = computed(() =>
  NOTES_DISPLAY_OPTIONS.map((k) => t(`quiz.notesDisplay.${k}`)),
);
const styleLabels = computed(() =>
  PROGRESSION_STYLE_OPTIONS.map((k) => t(`quiz.progression.styles.${k}`)),
);
const questionCountLabels = computed(() =>
  QUESTION_COUNT_OPTIONS.map((v) =>
    v === "unlimited" ? t("quiz.countUnlimited") : String(v),
  ),
);

const difficultyHint = computed(() =>
  t(`quiz.difficultyHint.${props.practiceMode}`),
);

function setType(index: RangeSliderValue): void {
  const v = PRACTICE_MODE_OPTIONS[Number(index)];
  if (v) emit("update:practiceMode", v);
}
function setDifficulty(index: RangeSliderValue): void {
  const v = DIFFICULTY_OPTIONS[Number(index)];
  if (v) emit("update:difficulty", v);
}
function setNotesDisplay(index: RangeSliderValue): void {
  const v = NOTES_DISPLAY_OPTIONS[Number(index)];
  if (v) emit("update:notesDisplay", v);
}
function setQuestionCount(index: RangeSliderValue): void {
  const v = QUESTION_COUNT_OPTIONS[Number(index)];
  if (v !== undefined) emit("update:questionCount", v);
}
function setStyle(index: RangeSliderValue): void {
  const v = PROGRESSION_STYLE_OPTIONS[Number(index)];
  if (v) emit("update:progressionStyle", v);
}
function onToggle(
  event: Event,
  key:
    | "includeLongProgressions"
    | "adaptivePractice"
    | "showPiano"
    | "showIntervals",
): void {
  const checked = (event.target as HTMLInputElement).checked;
  if (key === "includeLongProgressions") {
    emit("update:includeLongProgressions", checked);
  } else if (key === "showPiano") {
    emit("update:showPiano", !checked);
  } else if (key === "showIntervals") {
    emit("update:showIntervals", checked);
  } else {
    emit("update:adaptivePractice", checked);
  }
}
</script>

<template>
  <section
    class="bg-base-200/40 rounded-2xl border border-base-content/5 p-4 sm:p-5"
  >
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
      <fieldset class="fieldset w-full min-w-0">
        <legend class="fieldset-legend text-xs">
          {{ $t("quiz.typeLabel") }}
        </legend>
        <RangeSlider
          :model-value="typeIndex"
          :min="0"
          :max="PRACTICE_MODE_OPTIONS.length - 1"
          :step="1"
          :tick-labels="typeLabels"
          no-fill
          :disabled="sessionActive"
          :aria-label="$t('quiz.typeLabel')"
          @update:model-value="setType"
        />
      </fieldset>
      <fieldset class="fieldset w-full min-w-0">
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
        <p class="text-[11px] text-base-content/45 leading-tight mt-1">
          {{ difficultyHint }}
        </p>
      </fieldset>

      <fieldset v-if="isNotesPrompt" class="fieldset w-full min-w-0">
        <legend class="fieldset-legend text-xs">
          {{ $t("quiz.notesDisplay.label") }}
        </legend>
        <RangeSlider
          :model-value="notesDisplayIndex"
          :min="0"
          :max="NOTES_DISPLAY_OPTIONS.length - 1"
          :step="1"
          :tick-labels="notesDisplayLabels"
          no-fill
          :disabled="sessionActive"
          :aria-label="$t('quiz.notesDisplay.label')"
          @update:model-value="setNotesDisplay"
        />
      </fieldset>

      <fieldset v-if="isProgression" class="fieldset w-full min-w-0">
        <legend class="fieldset-legend text-xs">
          {{ $t("quiz.progression.styleLabel") }}
        </legend>
        <RangeSlider
          :model-value="styleIndex"
          :min="0"
          :max="PROGRESSION_STYLE_OPTIONS.length - 1"
          :step="1"
          :tick-labels="styleLabels"
          no-fill
          :disabled="sessionActive"
          :aria-label="$t('quiz.progression.styleLabel')"
          @update:model-value="setStyle"
        />
      </fieldset>

      <fieldset class="fieldset w-full min-w-0">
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

    <div class="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
      <label class="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          class="toggle toggle-sm toggle-primary"
          :checked="!showPiano"
          :disabled="sessionActive"
          @change="onToggle($event, 'showPiano')"
        />
        <span class="text-xs text-base-content/70">
          {{ $t("quiz.switches.hidePiano") }}
        </span>
      </label>
      <label class="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          class="toggle toggle-sm toggle-primary"
          :checked="showIntervals"
          :disabled="sessionActive"
          @change="onToggle($event, 'showIntervals')"
        />
        <span class="text-xs text-base-content/70">
          {{ $t("quiz.switches.showIntervals") }}
        </span>
      </label>
      <label v-if="isDrill" class="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          class="toggle toggle-sm toggle-primary"
          :checked="adaptivePractice"
          :disabled="sessionActive"
          @change="onToggle($event, 'adaptivePractice')"
        />
        <span class="text-xs text-base-content/70">
          {{ $t("quiz.switches.adaptive") }}
        </span>
      </label>
      <label
        v-if="isProgression"
        class="flex items-center gap-2 cursor-pointer"
      >
        <input
          type="checkbox"
          class="toggle toggle-sm toggle-primary"
          :checked="includeLongProgressions"
          :disabled="sessionActive"
          @change="onToggle($event, 'includeLongProgressions')"
        />
        <span class="text-xs text-base-content/70">
          {{ $t("quiz.switches.includeLong") }}
        </span>
      </label>
    </div>

    <div
      class="mt-4 pt-4 border-t border-base-content/10 flex flex-wrap items-center justify-between gap-3"
    >
      <div v-if="showPiano">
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
      <p v-else class="text-xs text-base-content/60">
        {{ $t("quiz.answerInput.pitchFallbackHint") }}
      </p>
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
