<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import {
  ChordIntervals,
  INTERVALS,
  type IntervalMarkState,
} from "@/components/ChordIntervals";
import { pitchClassOf } from "@/components/PianoKeyboard/utils";

const props = defineProps<{
  show: boolean;
  root: string;
  selectedPitchClasses: number[];
  targetPitchClasses: number[];
  revealed: boolean;
}>();

const { t } = useI18n();

const rootPc = computed(() => pitchClassOf(props.root));

function toIntervals(pcs: readonly number[]): string[] {
  const root = rootPc.value;
  if (root === null) return [];
  return pcs.map(
    (pc) => INTERVALS.BASE[(((pc - root) % 12) + 12) % 12] as string,
  );
}

const selectedIntervals = computed(() =>
  toIntervals(props.selectedPitchClasses),
);

/**
 * 判定后的音程状态（按半音索引 0–11）：选对=hit、多选=extra、漏选=missing；
 * 未判定时返回 null，沿用「已选音程用主题色」的作答中样式。
 */
const markStates = computed<Array<IntervalMarkState | null> | null>(() => {
  if (!props.revealed) return null;
  const root = rootPc.value;
  if (root === null) return null;
  const selectedSet = new Set(props.selectedPitchClasses);
  const targetSet = new Set(props.targetPitchClasses);
  const states: Array<IntervalMarkState | null> = Array.from(
    { length: 12 },
    () => null,
  );
  const indexOf = (pc: number) => (((pc - root) % 12) + 12) % 12;
  for (const pc of selectedSet) {
    states[indexOf(pc)] = targetSet.has(pc) ? "hit" : "extra";
  }
  for (const pc of targetSet) {
    if (!selectedSet.has(pc)) states[indexOf(pc)] = "missing";
  }
  return states;
});
</script>

<template>
  <div
    v-if="show && rootPc !== null"
    class="w-full space-y-1.5"
    data-answer-intervals
  >
    <p class="text-[11px] font-medium text-base-content/60">
      {{ t("quiz.answerInput.intervalsLabel") }}
    </p>
    <ChordIntervals
      :intervals="selectedIntervals"
      :states="markStates"
      active-tone="primary"
    />
  </div>
</template>
