<template>
  <fieldset class="fieldset">
    <legend v-if="label" class="fieldset-legend pb-1 text-sm">
      {{ label }}
    </legend>
    <RangeSlider
      v-if="options.length > 1"
      :model-value="indices"
      dual
      :min="0"
      :max="options.length - 1"
      :step="1"
      :tick-labels="optionLabels"
      color="primary"
      :disabled="disabled"
      :aria-label="label"
      @update:model-value="onSlide"
    />
    <span v-else class="label text-base-content/70">–</span>
    <span v-if="description" class="label text-base-content/70">{{
      description
    }}</span>
  </fieldset>
</template>
<script setup lang="ts">
import { computed } from "vue";
import RangeSlider from "@/components/common/RangeSlider.vue";
import { optionIndexOf } from "@/components/common/rangeSlider";
import type { RangeSliderValue } from "@/components/common/rangeSlider";
interface Props {
  label?: string;
  description?: string;
  options: { value: string | number; label: string }[];
  from: string | number | null | undefined;
  to: string | number | null | undefined;
  disabled?: boolean;
}
const props = defineProps<Props>();
const emit = defineEmits<{
  (e: "update", range: [string | number, string | number]): void;
}>();
const optionLabels = computed(() => props.options.map((o) => o.label));
const indices = computed<[number, number]>(() => {
  const last = props.options.length - 1;
  const loRaw =
    props.from == null ? -1 : optionIndexOf(props.options, props.from);
  const hiRaw = props.to == null ? -1 : optionIndexOf(props.options, props.to);
  const lo = loRaw < 0 ? 0 : loRaw;
  const hi = hiRaw < 0 ? last : hiRaw;
  return [Math.min(lo, hi), Math.max(lo, hi)];
});
function onSlide(value: RangeSliderValue) {
  if (!Array.isArray(value)) return;
  const lo = props.options[value[0]];
  const hi = props.options[value[1]];
  if (lo && hi) emit("update", [lo.value, hi.value]);
}
</script>
