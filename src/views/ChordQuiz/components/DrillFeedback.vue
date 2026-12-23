<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { formatSharpsFlats } from "@/helpers";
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
  /** 用户实际选择的音级（升序） */
  selected: number[];
  /** 正确答案音级（升序） */
  target: number[];
  /** 正确答案行的题型语义标签 i18n key（构成音 / 可省略 / 必须保留 / 应避免） */
  answerLabelKey: string;
}>();

const { t } = useI18n();

const hasThreshold = computed(() => props.fastMs !== undefined);

const tone = computed(() => {
  if (!props.exact) return "border-error/30";
  if (!hasThreshold.value) return "border-success/30";
  return props.fast ? "border-success/30" : "border-warning/30";
});

const headlineTone = computed(() => {
  if (!props.exact) return "text-error";
  if (!hasThreshold.value) return "text-success";
  return props.fast ? "text-success" : "text-warning";
});

const headline = computed(() => {
  if (!props.exact) return t("quiz.drill.headlineWrong");
  if (!hasThreshold.value) return t("quiz.drill.headlineCorrect");
  return props.fast
    ? t("quiz.drill.headlineFast")
    : t("quiz.drill.headlineSlow");
});

const missingSet = computed(() => new Set(props.missing));
const extraSet = computed(() => new Set(props.extra));

const hitCount = computed(
  () => props.target.filter((pc) => !missingSet.value.has(pc)).length,
);

const summaryText = computed(() =>
  t("quiz.drill.summary", {
    hit: hitCount.value,
    missing: props.missing.length,
    extra: props.extra.length,
  }),
);

function pcLabel(pc: number): string {
  return formatSharpsFlats(pcName(pc));
}

/** 你的选择行：选对=绿、多选=红（删除线） */
function selectedTone(pc: number): string {
  return extraSet.value.has(pc)
    ? "bg-error/15 text-error ring-1 ring-error/40 line-through"
    : "bg-success/20 text-success ring-1 ring-success/40";
}

/** 正确答案行：选对=绿、漏选=黄 */
function targetTone(pc: number): string {
  return missingSet.value.has(pc)
    ? "bg-warning/15 text-warning ring-1 ring-warning/60"
    : "bg-success/20 text-success ring-1 ring-success/40";
}

function selectedState(pc: number): "hit" | "extra" {
  return extraSet.value.has(pc) ? "extra" : "hit";
}

function targetState(pc: number): "hit" | "missing" {
  return missingSet.value.has(pc) ? "missing" : "hit";
}
</script>

<template>
  <div
    class="w-full max-w-xl rounded-xl border bg-base-100 px-3 py-2.5 text-sm space-y-2"
    :class="tone"
    role="status"
  >
    <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <span class="font-medium" :class="headlineTone">{{ headline }}</span>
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

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
      <div
        class="rounded-lg bg-base-200/50 px-2 py-1.5 space-y-1"
        data-feedback-row="selection"
      >
        <p class="text-[11px] font-medium text-base-content/55">
          {{ t("quiz.drill.yourSelection") }}
        </p>
        <div class="flex flex-wrap gap-1 font-mono text-xs">
          <span
            v-if="!selected.length"
            class="italic text-base-content/45"
            data-tone="empty"
          >
            {{ t("quiz.drill.emptySelection") }}
          </span>
          <span
            v-for="pc in selected"
            :key="pc"
            class="rounded-md px-1.5 py-0.5"
            :class="selectedTone(pc)"
            :data-tone="selectedState(pc)"
          >
            {{ pcLabel(pc) }}
          </span>
        </div>
      </div>

      <div
        class="rounded-lg bg-base-200/50 px-2 py-1.5 space-y-1"
        data-feedback-row="answer"
      >
        <p class="text-[11px] font-medium text-base-content/55">
          {{ t(answerLabelKey) }}
        </p>
        <div class="flex flex-wrap gap-1 font-mono text-xs">
          <span
            v-if="!target.length"
            class="italic text-base-content/45"
            data-tone="empty"
          >
            {{ t("quiz.drill.emptyAnswer") }}
          </span>
          <span
            v-for="pc in target"
            :key="pc"
            class="rounded-md px-1.5 py-0.5"
            :class="targetTone(pc)"
            :data-tone="targetState(pc)"
          >
            {{ pcLabel(pc) }}
          </span>
        </div>
      </div>
    </div>

    <div
      class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"
      data-feedback-summary
    >
      <span class="text-xs text-base-content/70 tabular-nums">
        {{ summaryText }}
      </span>
      <span class="text-[11px] text-base-content/50">
        {{ t("quiz.drill.legend") }}
      </span>
    </div>
  </div>
</template>
