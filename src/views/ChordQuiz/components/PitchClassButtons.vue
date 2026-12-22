<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { formatSharpsFlats } from "@/helpers";
import { PITCH_CLASS_ORDER, pcName } from "../utils";

const props = withDefaults(
  defineProps<{
    selected: number[];
    correct?: number[];
    wrong?: number[];
    missing?: number[];
    disabled?: boolean;
  }>(),
  {
    correct: () => [],
    wrong: () => [],
    missing: () => [],
    disabled: false,
  },
);

const emit = defineEmits<{
  (e: "pc-click", pc: number): void;
}>();

const { t } = useI18n();

const selectedSet = computed(() => new Set(props.selected));
const correctSet = computed(() => new Set(props.correct));
const wrongSet = computed(() => new Set(props.wrong));
const missingSet = computed(() => new Set(props.missing));

type CellState = "idle" | "active" | "correct" | "wrong" | "missing";

function stateOf(pc: number): CellState {
  if (missingSet.value.has(pc)) return "missing";
  if (wrongSet.value.has(pc)) return "wrong";
  if (correctSet.value.has(pc)) return "correct";
  if (selectedSet.value.has(pc)) return "active";
  return "idle";
}

const STATE_CLASS: Record<CellState, string> = {
  active: "bg-primary text-primary-content ring-2 ring-primary/40",
  correct: "bg-success/20 text-success ring-1 ring-success/40",
  wrong: "bg-error/15 text-error ring-1 ring-error/40 line-through",
  missing: "bg-warning/15 text-warning ring-1 ring-warning/60",
  idle: "",
};

function cellClass(pc: number): string {
  const state = stateOf(pc);
  if (state !== "idle") return STATE_CLASS[state];
  return pcName(pc).includes("#")
    ? "bg-base-content/10 text-base-content/60"
    : "bg-base-200 text-base-content/70";
}

function label(pc: number): string {
  return formatSharpsFlats(pcName(pc));
}

function stateLabel(pc: number): string {
  const state = stateOf(pc);
  return state === "idle" ? "" : ` · ${t(`quiz.answerInput.states.${state}`)}`;
}

function toggle(pc: number): void {
  if (props.disabled) return;
  emit("pc-click", pc);
}
</script>

<template>
  <div class="w-full">
    <div
      class="grid grid-cols-6 sm:grid-cols-12 gap-1.5"
      role="group"
      :aria-label="$t('quiz.answerInput.pitchStripLabel')"
    >
      <button
        v-for="pc in PITCH_CLASS_ORDER"
        :key="pc"
        type="button"
        class="rounded-lg py-2 text-center text-xs font-mono leading-none transition-colors min-h-9 disabled:cursor-default"
        :class="cellClass(pc)"
        :disabled="disabled"
        :data-pc="pc"
        :data-state="stateOf(pc)"
        :aria-pressed="selectedSet.has(pc)"
        :title="`${label(pc)}${stateLabel(pc)}`"
        @click="toggle(pc)"
      >
        {{ label(pc) }}
      </button>
    </div>
  </div>
</template>
