<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { PianoKeyboard } from "@/components/PianoKeyboard";
import { useSettingsStore } from "@/stores";
import { createKeyboardSettingsFromPiano } from "@/utils/pianoUtils";
import { judgeSelection, type SelectionVerdict } from "@/utils/chordQuiz/judge";
import type {
  AnswerResult,
  ConstructionQuestion,
  KeyboardRange,
} from "@/types";
import { midiForPitchClass, midiToPc, pcName, RANGE_MIDI } from "../utils";
import PitchClassStrip from "./PitchClassStrip.vue";

const props = defineProps<{
  question: ConstructionQuestion;
  keyboardRange: KeyboardRange;
  answered: boolean;
  result: AnswerResult | null;
  soundEnabled: boolean;
  soundReady: boolean;
}>();

const emit = defineEmits<{
  submit: [result: AnswerResult];
  play: [midis: number[]];
}>();

const settingsStore = useSettingsStore();
const selected = ref<number[]>([]);
const selectedMidis = ref<number[]>([]);
const wrongClicks = ref(0);
const hintPlays = ref(0);
const verdict = ref<SelectionVerdict | null>(null);

const targetSet = computed(() => new Set(props.question.targetPitchClasses));

const keyboard = computed(
  () =>
    ({
      ...createKeyboardSettingsFromPiano(settingsStore.settings.piano),
      from: RANGE_MIDI[props.keyboardRange].fromName,
      to: RANGE_MIDI[props.keyboardRange].toName,
    }) as ReturnType<typeof createKeyboardSettingsFromPiano>,
);

const canPlay = computed(() => props.soundEnabled && props.soundReady);

const missingMidis = computed(() => {
  if (!props.answered || !verdict.value) return [];
  return verdict.value.missing.map((pc) =>
    midiForPitchClass(pc, props.keyboardRange),
  );
});

function restoreFromResult(): void {
  if (!props.answered || !props.result) return;
  const pcs = props.result.selectedPitchClasses ?? [];
  selected.value = [...pcs];
  selectedMidis.value = pcs.map((pc) =>
    midiForPitchClass(pc, props.keyboardRange),
  );
  wrongClicks.value = props.result.wrongClicks;
  hintPlays.value = props.result.hintPlays;
  verdict.value = judgeSelection(
    props.question.targetPitchClasses,
    pcs,
    props.result.wrongClicks,
  );
}

onMounted(restoreFromResult);
watch(() => props.answered, restoreFromResult);

function handleNoteClick(midi: number): void {
  if (props.answered) return;
  const pc = midiToPc(midi);
  const index = selected.value.indexOf(pc);
  if (index >= 0) {
    selected.value.splice(index, 1);
    selectedMidis.value.splice(index, 1);
    return;
  }
  selected.value.push(pc);
  selectedMidis.value.push(midi);
  if (!targetSet.value.has(pc)) wrongClicks.value += 1;
  emit("play", [midi]);
}

function playChord(): void {
  if (!canPlay.value) return;
  hintPlays.value += 1;
  emit("play", [...props.question.playMidi]);
}

function submit(): void {
  if (props.answered || !selected.value.length) return;
  const result = judgeSelection(
    props.question.targetPitchClasses,
    selected.value,
    wrongClicks.value,
  );
  verdict.value = result;
  emit("submit", {
    points: result.points,
    exact: result.exact,
    wrongClicks: wrongClicks.value,
    hintPlays: hintPlays.value,
    chordsTotal: 1,
    chordsExact: result.exact ? 1 : 0,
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
          {{ $t("quiz.composition.instruction") }}
        </p>
      </div>
      <div class="w-full h-40 overflow-hidden">
        <PianoKeyboard
          id="quiz-construction-keyboard"
          :keyboard="keyboard"
          :midi="selectedMidis"
          :targets="missingMidis"
          :clickable="!answered"
          :sustain-mode="false"
          @note-click="handleNoteClick"
        />
      </div>
      <PitchClassStrip
        :targets="question.targetPitchClasses"
        :selected="selected"
        :revealed="answered"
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
        {{
          $t("quiz.composition.selectedCount", {
            count: selected.length,
            total: question.targetPitchClasses.length,
          })
        }}
      </span>
      <button
        v-if="!answered"
        type="button"
        class="btn btn-primary btn-sm rounded-full px-6"
        :disabled="!selected.length"
        @click="submit"
      >
        {{ $t("quiz.composition.submit") }}
      </button>
    </div>

    <div
      v-if="answered && verdict"
      class="w-full max-w-xl rounded-xl border px-3 py-2 text-sm"
      :class="
        verdict.exact
          ? 'bg-success/10 border-success/30 text-success'
          : 'bg-base-200/60 border-base-content/10'
      "
      role="status"
    >
      <div class="flex items-center justify-between gap-3">
        <span class="font-medium">
          {{
            verdict.exact
              ? $t("quiz.composition.exact")
              : $t("quiz.composition.partial")
          }}
        </span>
        <span class="tabular-nums text-base-content/70">
          {{ $t("quiz.composition.pointsLabel") }}
          {{ verdict.points.toFixed(2) }}
          <template v-if="wrongClicks">
            · {{ $t("quiz.composition.wrongClicks", { count: wrongClicks }) }}
          </template>
          <template v-if="hintPlays">
            · {{ $t("quiz.composition.hints", { count: hintPlays }) }}
          </template>
        </span>
      </div>
      <div v-if="!verdict.exact" class="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        <span v-if="verdict.missing.length">
          {{ $t("quiz.composition.missingLabel") }}:
          <span class="font-mono">
            {{ verdict.missing.map(pcName).join(" ") }}
          </span>
        </span>
        <span v-if="verdict.extra.length">
          {{ $t("quiz.composition.extraLabel") }}:
          <span class="font-mono">
            {{ verdict.extra.map(pcName).join(" ") }}
          </span>
        </span>
      </div>
    </div>
  </div>
</template>
