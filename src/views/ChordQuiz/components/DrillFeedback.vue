<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { pcName } from "../utils";

const props = defineProps<{
  exact: boolean;
  /** 未定义表示该题型不设流畅度阈值（进行题） */
  fastMs?: number;
  elapsedMs?: number;
  fast?: boolean;
  missing: number[];
  extra: number[];
  hintPlays: number;
}>();

const { t } = useI18n();

const hasThreshold = computed(() => props.fastMs !== undefined);

const tone = computed(() => {
  if (!props.exact) return "bg-base-200/60 border-base-content/10";
  if (!hasThreshold.value) {
    return "bg-success/10 border-success/30 text-success";
  }
  return props.fast
    ? "bg-success/10 border-success/30 text-success"
    : "bg-warning/10 border-warning/30 text-warning";
});

const headline = computed(() => {
  if (!props.exact) return t("quiz.drill.partial");
  if (!hasThreshold.value) return t("quiz.drill.exact");
  return props.fast ? t("quiz.drill.fast") : t("quiz.drill.slow");
});
</script>

<template>
  <div
    class="w-full max-w-xl rounded-xl border px-3 py-2 text-sm space-y-1.5"
    :class="tone"
    role="status"
  >
    <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <span class="font-medium">{{ headline }}</span>
      <span
        v-if="hasThreshold || hintPlays"
        class="tabular-nums text-xs text-base-content/65"
      >
        <template v-if="hasThreshold">
          {{ t("quiz.drill.time") }} {{ elapsedMs ?? 0 }}ms ·
          {{ t("quiz.drill.threshold") }} {{ fastMs }}ms
        </template>
        <template v-if="hasThreshold && hintPlays"> · </template>
        <template v-if="hintPlays">
          {{ t("quiz.composition.hints", { count: hintPlays }) }}
        </template>
      </span>
    </div>
    <div
      v-if="!exact"
      class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-base-content/70"
    >
      <span v-if="missing.length">
        {{ t("quiz.drill.missing") }}:
        <span class="font-mono">{{ missing.map(pcName).join(" ") }}</span>
      </span>
      <span v-if="extra.length">
        {{ t("quiz.drill.extra") }}:
        <span class="font-mono">{{ extra.map(pcName).join(" ") }}</span>
      </span>
    </div>
  </div>
</template>
