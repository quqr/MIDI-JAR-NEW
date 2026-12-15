<script setup lang="ts">
import { computed } from "vue";
import { PITCH_CLASS_ORDER, pcName } from "../utils";

const props = withDefaults(
  defineProps<{
    modelValue: number[];
    disabled?: boolean;
    revealed?: boolean;
    targetPitchClasses?: number[];
    ariaLabel?: string;
  }>(),
  {
    disabled: false,
    revealed: false,
    targetPitchClasses: () => [],
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: number[]];
}>();

const selectedSet = computed(() => new Set(props.modelValue));
const targetSet = computed(() => new Set(props.targetPitchClasses));

type CellState = "idle" | "selected" | "ok" | "extra" | "missing";

function stateOf(pc: number): CellState {
  const selected = selectedSet.value.has(pc);
  const target = targetSet.value.has(pc);
  if (props.revealed) {
    if (selected && target) return "ok";
    if (selected) return "extra";
    if (target) return "missing";
    return "idle";
  }
  return selected ? "selected" : "idle";
}

function cellClass(pc: number): string {
  const state = stateOf(pc);
  if (state === "selected")
    return "bg-primary text-primary-content ring-2 ring-primary/40";
  if (state === "ok")
    return "bg-success/20 text-success ring-1 ring-success/40";
  if (state === "extra")
    return "bg-error/15 text-error ring-1 ring-error/40 line-through";
  if (state === "missing")
    return "bg-warning/15 text-warning ring-1 ring-warning/60";
  const isBlack = pcName(pc).includes("#");
  return isBlack
    ? "bg-base-content/10 text-base-content/60"
    : "bg-base-200 text-base-content/70";
}

function cellStateLabel(pc: number): string {
  const state = stateOf(pc);
  if (state === "ok") return "ok";
  if (state === "extra") return "extra";
  if (state === "missing") return "missing";
  return "";
}

function toggle(pc: number): void {
  if (props.disabled) return;
  const exists = selectedSet.value.has(pc);
  const next = exists
    ? props.modelValue.filter((item) => item !== pc)
    : [...props.modelValue, pc];
  emit("update:modelValue", next);
}
</script>

<template>
  <div class="w-full space-y-2">
    <div
      class="grid grid-cols-6 sm:grid-cols-12 gap-1.5"
      role="group"
      :aria-label="ariaLabel"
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
        :title="`${pcName(pc)} ${cellStateLabel(pc)}`.trim()"
        @click="toggle(pc)"
      >
        {{ pcName(pc) }}
      </button>
    </div>
    <div
      v-if="revealed"
      class="flex flex-wrap items-center justify-center gap-3 text-[11px] text-base-content/50"
    >
      <span class="inline-flex items-center gap-1">
        <span class="w-2.5 h-2.5 rounded-sm bg-success/40"></span>
        {{ $t("quiz.composition.legendOk") }}
      </span>
      <span class="inline-flex items-center gap-1">
        <span class="w-2.5 h-2.5 rounded-sm bg-error/40"></span>
        {{ $t("quiz.composition.legendExtra") }}
      </span>
      <span class="inline-flex items-center gap-1">
        <span
          class="w-2.5 h-2.5 rounded-sm bg-warning/40 ring-1 ring-warning/60"
        ></span>
        {{ $t("quiz.composition.legendMissing") }}
      </span>
    </div>
  </div>
</template>
