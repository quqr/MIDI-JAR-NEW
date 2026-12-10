<script setup lang="ts">
import { computed, ref } from "vue";
import { PianoKeyboard } from "@/components/PianoKeyboard";
import { useSettingsStore } from "@/stores";
import { createKeyboardSettingsFromPiano } from "@/utils/pianoUtils";
import {
  aggregateProgression,
  judgeSelection,
  type ChordVerdict,
} from "@/utils/chordQuiz/judge";
import type { AnswerResult, KeyboardRange, ProgressionQuestion } from "@/types";
import { midiForPitchClass, midiToPc, pcName, RANGE_MIDI } from "../utils";
import PitchClassStrip from "./PitchClassStrip.vue";

const props = defineProps<{
  question: ProgressionQuestion;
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
const chordIndex = ref(0);
const phase = ref<"selecting" | "judged">("selecting");
const selected = ref<number[]>([]);
const selectedMidis = ref<number[]>([]);
const chordWrongClicks = ref(0);
const totalWrongClicks = ref(0);
const hintPlays = ref(0);
const verdicts = ref<ChordVerdict[]>([]);

const chords = computed(() => props.question.chords);
const current = computed(() => chords.value[chordIndex.value] ?? null);
const isLast = computed(() => chordIndex.value >= chords.value.length - 1);
const targetSet = computed(
  () => new Set(current.value?.targetPitchClasses ?? []),
);

const keyboard = computed(
  () =>
    ({
      ...createKeyboardSettingsFromPiano(settingsStore.settings.piano),
      from: RANGE_MIDI[props.keyboardRange].fromName,
      to: RANGE_MIDI[props.keyboardRange].toName,
    }) as ReturnType<typeof createKeyboardSettingsFromPiano>,
);

const canPlay = computed(() => props.soundEnabled && props.soundReady);

const lastVerdict = computed(() => verdicts.value[verdicts.value.length - 1]);

const missingMidis = computed(() => {
  if (phase.value !== "judged" || !lastVerdict.value) return [];
  return lastVerdict.value.missing.map((pc) =>
    midiForPitchClass(pc, props.keyboardRange),
  );
});

const progressText = computed(
  () => `${chordIndex.value + 1} / ${chords.value.length}`,
);

function resetSelection(): void {
  selected.value = [];
  selectedMidis.value = [];
  chordWrongClicks.value = 0;
}

function handleNoteClick(midi: number): void {
  if (props.answered || phase.value === "judged" || !current.value) return;
  const pc = midiToPc(midi);
  const index = selected.value.indexOf(pc);
  if (index >= 0) {
    selected.value.splice(index, 1);
    selectedMidis.value.splice(index, 1);
    return;
  }
  selected.value.push(pc);
  selectedMidis.value.push(midi);
  if (!targetSet.value.has(pc)) chordWrongClicks.value += 1;
  emit("play", [midi]);
}

function playCurrent(): void {
  if (!canPlay.value || !current.value) return;
  hintPlays.value += 1;
  emit("play", [...current.value.playMidi]);
}

function finish(): void {
  const aggregate = aggregateProgression(
    verdicts.value,
    totalWrongClicks.value,
    hintPlays.value,
  );
  emit("submit", {
    points: aggregate.points,
    exact: aggregate.exact,
    wrongClicks: aggregate.wrongClicks,
    hintPlays: aggregate.hintPlays,
    chordsTotal: aggregate.chordsTotal,
    chordsExact: aggregate.chordsExact,
  });
}

function submitChord(): void {
  if (!current.value || phase.value === "judged" || props.answered) return;
  if (!selected.value.length) return;
  const verdict = judgeSelection(
    current.value.targetPitchClasses,
    selected.value,
    chordWrongClicks.value,
  );
  verdicts.value.push({ ...verdict, symbol: current.value.symbol });
  totalWrongClicks.value += chordWrongClicks.value;
  phase.value = "judged";
  if (isLast.value) finish();
}

function nextChord(): void {
  if (isLast.value) return;
  chordIndex.value += 1;
  resetSelection();
  phase.value = "selecting";
}

function chipClass(index: number): string {
  const chord = chords.value[index];
  const done = verdicts.value[index];
  if (index === chordIndex.value && !props.answered) {
    return "border-primary bg-primary/10 text-primary";
  }
  if (done) {
    return done.exact
      ? "border-success/40 bg-success/10 text-success"
      : "border-base-content/20 bg-base-200 text-base-content/60";
  }
  if (props.answered) return "border-base-content/10 bg-base-200/60 opacity-60";
  if (chord) return "border-base-content/10 bg-base-200/60";
  return "";
}
</script>

<template>
  <div class="w-full flex flex-col items-center gap-3">
    <div class="w-full flex flex-wrap items-center justify-center gap-1.5">
      <span
        v-for="(chord, index) in chords"
        :key="`${chord.symbol}-${index}`"
        class="rounded-lg border px-2 py-1 text-xs font-mono leading-none"
        :class="chipClass(index)"
        :title="chord.roman"
      >
        <span class="opacity-60">{{ chord.roman }}</span>
        <span class="mx-1 font-semibold">{{ chord.symbol }}</span>
      </span>
    </div>

    <div class="w-full bg-base-200/60 rounded-2xl px-3 py-3 space-y-3">
      <div
        class="flex flex-wrap items-center justify-center gap-2 text-xs text-base-content/60"
      >
        <span class="badge badge-ghost badge-sm">
          {{ $t(`quiz.progression.styles.${question.style}`) }}
        </span>
        <span v-if="question.nameKey" class="badge badge-ghost badge-sm">
          {{ $t(`quiz.progression.names.${question.nameKey}`) }}
        </span>
        <span class="tabular-nums">{{ progressText }}</span>
      </div>

      <div class="text-center space-y-1">
        <p class="text-2xl font-bold font-mono tracking-wide leading-none">
          {{ current?.symbol }}
        </p>
        <p class="text-xs text-base-content/50">
          {{ current?.roman }} ·
          {{ $t("quiz.composition.instruction") }}
        </p>
      </div>

      <div v-if="!answered" class="w-full h-40 overflow-hidden">
        <PianoKeyboard
          id="quiz-progression-keyboard"
          :keyboard="keyboard"
          :midi="selectedMidis"
          :targets="missingMidis"
          :clickable="phase === 'selecting'"
          :sustain-mode="false"
          @note-click="handleNoteClick"
        />
      </div>

      <PitchClassStrip
        v-if="!answered"
        :targets="current?.targetPitchClasses ?? []"
        :selected="selected"
        :revealed="phase === 'judged'"
      />
    </div>

    <div
      v-if="!answered"
      class="flex items-center gap-3 flex-wrap justify-center"
    >
      <button
        type="button"
        class="btn btn-outline btn-sm rounded-full"
        :disabled="!canPlay || phase === 'judged'"
        @click="playCurrent"
      >
        {{ $t("quiz.composition.playChord") }}
      </button>
      <button
        v-if="phase === 'selecting'"
        type="button"
        class="btn btn-primary btn-sm rounded-full px-6"
        :disabled="!selected.length"
        @click="submitChord"
      >
        {{ $t("quiz.composition.submit") }}
      </button>
      <button
        v-else
        type="button"
        class="btn btn-primary btn-sm rounded-full px-6"
        @click="nextChord"
      >
        {{
          isLast
            ? $t("quiz.progression.done")
            : $t("quiz.progression.nextChord")
        }}
      </button>
    </div>

    <div
      v-if="phase === 'judged' && lastVerdict"
      class="w-full max-w-xl rounded-xl border px-3 py-2 text-sm"
      :class="
        lastVerdict.exact
          ? 'bg-success/10 border-success/30 text-success'
          : 'bg-base-200/60 border-base-content/10'
      "
      role="status"
    >
      <div class="flex items-center justify-between gap-3">
        <span class="font-medium">
          {{
            lastVerdict.exact
              ? $t("quiz.composition.exact")
              : $t("quiz.composition.partial")
          }}
        </span>
        <span class="tabular-nums text-base-content/70">
          {{ $t("quiz.composition.pointsLabel") }}
          {{ lastVerdict.points.toFixed(2) }}
        </span>
      </div>
      <div
        v-if="!lastVerdict.exact"
        class="mt-1 flex flex-wrap gap-x-4 gap-y-1"
      >
        <span v-if="lastVerdict.missing.length">
          {{ $t("quiz.composition.missingLabel") }}:
          <span class="font-mono">
            {{ lastVerdict.missing.map(pcName).join(" ") }}
          </span>
        </span>
        <span v-if="lastVerdict.extra.length">
          {{ $t("quiz.composition.extraLabel") }}:
          <span class="font-mono">
            {{ lastVerdict.extra.map(pcName).join(" ") }}
          </span>
        </span>
      </div>
    </div>

    <div
      v-if="answered && result"
      class="w-full max-w-xl rounded-xl border border-base-content/10 bg-base-200/60 px-3 py-2 text-sm text-base-content/70 text-center"
      role="status"
    >
      {{
        $t("quiz.progression.summary", {
          exact: result.chordsExact,
          total: result.chordsTotal,
          points: result.points.toFixed(2),
        })
      }}
    </div>
  </div>
</template>
