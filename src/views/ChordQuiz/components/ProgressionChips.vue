<script setup lang="ts">
import ChordName from "@/components/ChordName/ChordName.vue";
import type { ChordVerdict } from "@/utils/chordQuiz/judge";
import type { ProgressionQuestion } from "@/types";

const props = defineProps<{
  progression: ProgressionQuestion;
  chordIndex: number;
  phase: "selecting" | "judged";
  answered: boolean;
  verdicts: Array<ChordVerdict | undefined>;
}>();

function chipClass(index: number): string {
  const done = props.verdicts[index];
  if (
    index === props.chordIndex &&
    props.phase === "selecting" &&
    !props.answered
  ) {
    return "border-primary bg-primary/10 text-primary";
  }
  if (done) {
    return done.exact
      ? "border-success/40 bg-success/10 text-success"
      : "border-error/40 bg-error/10 text-error";
  }
  if (props.answered) return "border-base-content/10 bg-base-200/60 opacity-60";
  return "border-base-content/10 bg-base-200/60";
}
</script>

<template>
  <div class="w-full flex flex-col items-center gap-2">
    <div class="w-full flex flex-wrap items-center justify-center gap-1.5">
      <span
        v-for="(chord, index) in progression.chords"
        :key="`${chord.symbol}-${index}`"
        class="rounded-lg border px-2 py-1 text-xs leading-none"
        :class="chipClass(index)"
        :title="chord.roman"
      >
        <span class="font-mono opacity-60">{{ chord.roman }}</span>
        <ChordName :chord="chord.symbol" size="sm" class="mx-1" />
      </span>
    </div>
    <div
      class="flex flex-wrap items-center justify-center gap-2 text-xs text-base-content/60"
    >
      <span class="badge badge-ghost badge-sm">
        {{ $t(`quiz.progression.styles.${progression.style}`) }}
      </span>
      <span v-if="progression.nameKey" class="badge badge-ghost badge-sm">
        {{ $t(`quiz.progression.names.${progression.nameKey}`) }}
      </span>
      <span class="tabular-nums">
        {{ chordIndex + 1 }} / {{ progression.chords.length }}
      </span>
    </div>
  </div>
</template>
