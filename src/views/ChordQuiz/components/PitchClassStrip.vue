<script setup lang="ts">
import { computed } from "vue";
import { PITCH_CLASS_ORDER, pcName } from "../utils";

const props = withDefaults(
  defineProps<{
    targets: number[];
    selected: number[];
    revealed: boolean;
    /** 为空时不显示图例 */
    showLegend?: boolean;
  }>(),
  { showLegend: true },
);

type CellState = "idle" | "ok" | "extra" | "missing";

const targetSet = computed(() => new Set(props.targets));
const selectedSet = computed(() => new Set(props.selected));

function stateOf(pc: number): CellState {
  const isSel = selectedSet.value.has(pc);
  const isTarget = targetSet.value.has(pc);
  if (props.revealed) {
    if (isTarget && isSel) return "ok";
    if (isTarget) return "missing";
    if (isSel) return "extra";
    return "idle";
  }
  if (!isSel) return "idle";
  return isTarget ? "ok" : "extra";
}

function cellClass(pc: number): string {
  const state = stateOf(pc);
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

function stateLabel(pc: number): string {
  const state = stateOf(pc);
  if (state === "ok") return "ok";
  if (state === "extra") return "extra";
  if (state === "missing") return "missing";
  return "";
}
</script>

<template>
  <div class="w-full space-y-1.5">
    <div
      class="grid grid-cols-12 gap-1"
      role="group"
      :aria-label="$t('quiz.composition.pitchStripLabel')"
    >
      <div
        v-for="pc in PITCH_CLASS_ORDER"
        :key="pc"
        class="rounded-md py-1.5 text-center text-[11px] font-mono leading-none transition-colors"
        :class="cellClass(pc)"
        :data-state="stateOf(pc)"
        :title="`${pcName(pc)} ${stateLabel(pc)}`.trim()"
      >
        {{ pcName(pc) }}
      </div>
    </div>
    <div
      v-if="showLegend"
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
      <span v-if="revealed" class="inline-flex items-center gap-1">
        <span
          class="w-2.5 h-2.5 rounded-sm bg-warning/40 ring-1 ring-warning/60"
        ></span>
        {{ $t("quiz.composition.legendMissing") }}
      </span>
    </div>
  </div>
</template>
