<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { judgeDrillSelection } from "@/utils/chordQuiz/judge";
import type { AnswerResult, NotesQuestion } from "@/types";
import DrillKeyboard from "./DrillKeyboard.vue";
import DrillFeedback from "./DrillFeedback.vue";
import RuleSummary from "./RuleSummary.vue";

const props = defineProps<{
  question: NotesQuestion;
  answered: boolean;
  result: AnswerResult | null;
  soundEnabled: boolean;
  soundReady: boolean;
}>();

const emit = defineEmits<{
  submit: [result: AnswerResult];
  play: [midis: number[]];
}>();

const selected = ref<number[]>([]);
const hintPlays = ref(0);

const canPlay = computed(() => props.soundEnabled && props.soundReady);
const verdict = computed(() =>
  judgeDrillSelection(props.question.targetPitchClasses, selected.value),
);

function restore(): void {
  if (!props.answered || !props.result) {
    selected.value = [];
    hintPlays.value = 0;
    return;
  }
  selected.value = [...(props.result.selectedPitchClasses ?? [])];
  hintPlays.value = props.result.hintPlays;
}

onMounted(restore);
watch(() => props.answered, restore);

function playChord(): void {
  if (!canPlay.value) return;
  hintPlays.value += 1;
  emit("play", [...props.question.playMidi]);
}

function submit(): void {
  if (props.answered || !selected.value.length) return;
  const v = verdict.value;
  emit("submit", {
    points: v.exact ? 1 : 0,
    exact: v.exact,
    wrongClicks: 0,
    hintPlays: hintPlays.value,
    chordsTotal: 1,
    chordsExact: v.exact ? 1 : 0,
    selectedPitchClasses: [...selected.value],
  });
}
</script>

<template>
  <div class="w-full flex flex-col items-center gap-3">
    <div class="w-full bg-base-200/60 rounded-2xl px-3 py-3 space-y-3">
      <div class="text-center space-y-1">
        <p class="text-2xl font-bold font-mono tracking-wide leading-none">
          {{ question.symbol }}
        </p>
        <p class="text-xs text-base-content/50">
          {{ $t("quiz.drill.notesInstruction") }}
        </p>
      </div>
      <DrillKeyboard
        v-model="selected"
        :disabled="answered"
        :revealed="answered"
        :target-pitch-classes="question.targetPitchClasses"
        :aria-label="$t('quiz.drill.notesInstruction')"
      />
    </div>

    <div class="flex items-center gap-3 flex-wrap justify-center">
      <button
        type="button"
        class="btn btn-outline btn-sm rounded-full"
        :disabled="!canPlay || answered"
        @click="playChord"
      >
        {{ $t("quiz.composition.playChord") }}
      </button>
      <span class="text-sm text-base-content/60 tabular-nums">
        {{ $t("quiz.drill.selectedCount", { count: selected.length }) }}
      </span>
      <button
        v-if="!answered"
        type="button"
        class="btn btn-primary btn-sm rounded-full px-6"
        :disabled="!selected.length"
        @click="submit"
      >
        {{ $t("quiz.drill.submit") }}
      </button>
    </div>

    <template v-if="answered && result">
      <DrillFeedback
        :exact="verdict.exact"
        :fast-ms="question.fastMs"
        :elapsed-ms="result.elapsedMs"
        :fast="result.fast"
        :missing="verdict.missing"
        :extra="verdict.extra"
        :hint-plays="hintPlays"
      />
      <RuleSummary :chord-type="question.chordType" :root="question.root" />
    </template>
  </div>
</template>
