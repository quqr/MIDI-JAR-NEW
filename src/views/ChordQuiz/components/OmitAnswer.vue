<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { judgeDrillSelection } from "@/utils/chordQuiz/judge";
import { prettyDegree } from "@/utils/chordQuiz/chordRules";
import type { AnswerResult, OmitQuestion } from "@/types";
import DrillFeedback from "./DrillFeedback.vue";
import RuleSummary from "./RuleSummary.vue";

const props = defineProps<{
  question: OmitQuestion;
  answered: boolean;
  result: AnswerResult | null;
  soundEnabled: boolean;
  soundReady: boolean;
}>();

const emit = defineEmits<{
  submit: [result: AnswerResult];
  play: [midis: number[]];
}>();

const { t } = useI18n();
const selected = ref<number[]>([]);
const hintPlays = ref(0);

const canPlay = computed(() => props.soundEnabled && props.soundReady);
const verdict = computed(() =>
  judgeDrillSelection(props.question.answerPitchClasses, selected.value),
);
const prompt = computed(() =>
  props.question.variant === "omit"
    ? t("quiz.drill.omitPrompt")
    : t("quiz.drill.keepPrompt"),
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

function isSelected(pc: number): boolean {
  return selected.value.includes(pc);
}

function toggle(pc: number): void {
  if (props.answered) return;
  selected.value = isSelected(pc)
    ? selected.value.filter((item) => item !== pc)
    : [...selected.value, pc];
}

function optionClass(pc: number): string {
  const picked = isSelected(pc);
  if (!props.answered) {
    return picked
      ? "btn-primary"
      : "bg-base-100 border border-base-content/15 text-base-content/75";
  }
  const target = props.question.answerPitchClasses.includes(pc);
  if (target && picked) return "bg-success/20 text-success border border-success/40";
  if (target) return "bg-warning/15 text-warning border border-warning/60";
  if (picked) return "bg-error/15 text-error border border-error/40 line-through";
  return "bg-base-100 border border-base-content/10 text-base-content/45";
}

function playChord(): void {
  if (!canPlay.value) return;
  hintPlays.value += 1;
  emit("play", [...props.question.playMidi]);
}

function submit(): void {
  if (props.answered) return;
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
    <div class="w-full bg-base-200/60 rounded-2xl px-3 py-4 space-y-3">
      <div class="text-center space-y-1">
        <p class="text-2xl font-bold font-mono tracking-wide leading-none">
          {{ question.symbol }}
        </p>
        <span
          class="badge badge-sm"
          :class="
            question.variant === 'omit'
              ? 'badge-soft badge-warning'
              : 'badge-soft badge-primary'
          "
        >
          {{
            question.variant === "omit"
              ? $t("quiz.drill.omitTag")
              : $t("quiz.drill.keepTag")
          }}
        </span>
        <p class="text-xs text-base-content/60 pt-1">{{ prompt }}</p>
      </div>
      <div
        class="flex flex-wrap items-center justify-center gap-2"
        role="group"
        :aria-label="prompt"
      >
        <button
          v-for="opt in question.options"
          :key="`${opt.pc}-${opt.degree}`"
          type="button"
          class="btn btn-sm rounded-full font-mono min-w-16 disabled:cursor-default"
          :class="optionClass(opt.pc)"
          :disabled="answered"
          :data-pc="opt.pc"
          :aria-pressed="isSelected(opt.pc)"
          @click="toggle(opt.pc)"
        >
          {{ opt.name }}
          <span class="text-[10px] opacity-70">{{
            prettyDegree(opt.degree ?? "")
          }}</span>
        </button>
      </div>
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
