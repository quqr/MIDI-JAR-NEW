<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { PianoKeyboard } from "@/components/PianoKeyboard";
import AnswerIntervals from "./AnswerIntervals.vue";
import PitchClassButtons from "./PitchClassButtons.vue";
import { midiForPitchClass, midiToPc } from "../utils";
import type { KeyboardRange } from "@/types";
import type { KeyboardSettings } from "@/types/settings";

const props = defineProps<{
  showPiano: boolean;
  showIntervals: boolean;
  keyboard: KeyboardSettings;
  keyboardRange: KeyboardRange;
  active: number[];
  correct: number[];
  wrong: number[];
  missing: number[];
  root: string;
  selectedPitchClasses: number[];
  targetPitchClasses: number[];
  revealed: boolean;
  clickable: boolean;
}>();

const emit = defineEmits<{
  "note-click": [midi: number];
  "update:showPiano": [value: boolean];
  "update:showIntervals": [value: boolean];
}>();

const { t } = useI18n();

function toPcs(midis: readonly number[]): number[] {
  return midis.map(midiToPc);
}

const activePcs = computed(() => toPcs(props.active));
const correctPcs = computed(() => toPcs(props.correct));
const wrongPcs = computed(() => toPcs(props.wrong));
const missingPcs = computed(() => toPcs(props.missing));

function handlePcClick(pc: number): void {
  emit("note-click", midiForPitchClass(pc, props.keyboardRange));
}
</script>

<template>
  <div class="w-full flex flex-col gap-2">
    <div class="flex justify-end items-center gap-1 flex-wrap">
      <button
        type="button"
        class="btn btn-ghost btn-xs rounded-full"
        @click="emit('update:showIntervals', !showIntervals)"
      >
        {{
          showIntervals
            ? t("quiz.answerInput.hideIntervals")
            : t("quiz.answerInput.showIntervals")
        }}
      </button>
      <button
        type="button"
        class="btn btn-ghost btn-xs rounded-full"
        @click="emit('update:showPiano', !showPiano)"
      >
        {{
          showPiano
            ? t("quiz.answerInput.hidePiano")
            : t("quiz.answerInput.showPiano")
        }}
      </button>
    </div>
    <div v-if="showPiano" class="w-full h-40 overflow-hidden">
      <PianoKeyboard
        id="quiz-answer-keyboard"
        :keyboard="keyboard"
        :midi="active"
        :correct="correct"
        :wrong="wrong"
        :missing="missing"
        :clickable="clickable"
        :sustain-mode="false"
        @note-click="emit('note-click', $event)"
      />
    </div>
    <PitchClassButtons
      v-else
      :selected="activePcs"
      :correct="correctPcs"
      :wrong="wrongPcs"
      :missing="missingPcs"
      :disabled="!clickable"
      @pc-click="handlePcClick"
    />
    <AnswerIntervals
      :show="showIntervals"
      :root="root"
      :selected-pitch-classes="selectedPitchClasses"
      :target-pitch-classes="targetPitchClasses"
      :revealed="revealed"
    />
  </div>
</template>
