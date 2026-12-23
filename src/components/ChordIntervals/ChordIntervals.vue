<template>
  <div class="w-full">
    <div class="grid grid-cols-6 gap-1.5" role="list" :aria-label="ariaLabel">
      <div v-for="(label, index) in BASE_LABELS" :key="label" role="listitem">
        <div
          class="card"
          :class="cardClass(index)"
          :data-state="stateAttr(index)"
        >
          <div class="card-body">
            <div class="text-center font-bold" :class="textClass(index)">
              {{ formatSharpsFlats(label) }}
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { formatSharpsFlats } from "@/helpers";
import {
  INTERVALS,
  BASE_LABELS,
  isIncludedAs,
  getPlayedIntervals,
  type IntervalMarkState,
} from "./utils";
export interface ChordIntervalsProps {
  className?: string;
  intervals?: string[];
  targets?: string[];
  pitchClasses?: string[];
  tonic?: string | null;
  quizMode?: boolean;
  targetsTone?: "info" | "warning";
  /** 答题判定状态（按半音索引 0–11）；传入后覆盖 intervals/targets 着色 */
  states?: ReadonlyArray<IntervalMarkState | null> | null;
  /** 作答中已选音程的底色；默认 info，答题页传 primary 与琴键主题色一致 */
  activeTone?: "info" | "primary";
}
const props = withDefaults(defineProps<ChordIntervalsProps>(), {
  className: "",
  intervals: () => [],
  targets: () => [],
  pitchClasses: () => [],
  tonic: null,
  quizMode: false,
  targetsTone: "info",
  states: null,
  activeTone: "info",
});
const { t } = useI18n();
const ariaLabel = computed(() => t("chordIntervals.label", { count: 12 }));
const activeFromIntervals = computed(() =>
  INTERVALS.BASE.map((i) => isIncludedAs(i, props.intervals)),
);
const activeFromPitchClasses = computed(() => {
  if (props.intervals.length > 0) return Array(12).fill(null);
  const played = getPlayedIntervals(props.tonic, props.pitchClasses);
  return played.map((count) => (count > 0 ? true : null));
});
const activeAsMap = computed(() =>
  INTERVALS.BASE.map(
    (_, index) =>
      activeFromIntervals.value[index] || activeFromPitchClasses.value[index],
  ),
);
const targetAsMap = computed(() =>
  INTERVALS.BASE.map((i) => isIncludedAs(i, props.targets)),
);
function markState(index: number): IntervalMarkState | null {
  return props.states?.[index] ?? null;
}
function cardClass(index: number): string {
  if (props.states) {
    const state = markState(index);
    if (state === "hit") return "bg-success text-success-content";
    if (state === "extra") return "bg-error text-error-content line-through";
    if (state === "missing") return "bg-warning text-warning-content";
    return "bg-base-200 text-base-content/40";
  }
  if (activeAsMap.value[index]) {
    return props.activeTone === "primary" ? "bg-primary" : "bg-info";
  }
  if (targetAsMap.value[index]) {
    return props.targetsTone === "warning"
      ? "bg-warning/15 ring-1 ring-warning/60"
      : "bg-info";
  }
  return "bg-base-200";
}
function textClass(index: number): string {
  if (props.states) {
    const state = markState(index);
    if (state === "hit") return "text-success-content";
    if (state === "extra") return "text-error-content";
    if (state === "missing") return "text-warning-content";
    return "text-base-content/40";
  }
  if (activeAsMap.value[index]) {
    return props.activeTone === "primary"
      ? "text-primary-content"
      : "text-info-content";
  }
  if (targetAsMap.value[index]) {
    return props.targetsTone === "warning"
      ? "text-warning"
      : "text-info-content";
  }
  return "text-base-content";
}
function stateAttr(index: number): string {
  return markState(index) ?? "idle";
}
</script>
