<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { ChordIntervals, INTERVALS } from "@/components/ChordIntervals";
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
const targetIntervals = computed(() =>
  props.revealed ? toIntervals(props.targetPitchClasses) : [],
);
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
      :targets="targetIntervals"
      targets-tone="warning"
    />
  </div>
</template>
