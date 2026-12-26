<template>
  <select
    class="select select-bordered w-full max-w-md"
    :value="selected"
    :disabled="disabled"
    :aria-label="t('settings.generalSettings.toneSource')"
    @change="onChange"
  >
    <option v-for="option in options" :key="option.value" :value="option.value">
      {{ option.label }}
    </option>
  </select>
</template>
<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { isTauri } from "@/utils/tauri";
import type { ToneSource } from "@/types/vst";

const props = withDefaults(
  defineProps<{
    modelValue?: unknown;
    field?: unknown;
    disabled?: boolean;
  }>(),
  { disabled: false },
);
const emit = defineEmits<{
  "update:modelValue": [value: ToneSource];
}>();
const { t } = useI18n();
const inDesktop = isTauri();
const options = computed<{ value: ToneSource; label: string }[]>(() =>
  inDesktop
    ? [
        { value: "piano", label: t("vst.sourcePiano") },
        { value: "vst", label: t("vst.sourceVst") },
        { value: "none", label: t("vst.sourceNone") },
      ]
    : [
        { value: "piano", label: t("vst.sourcePiano") },
        { value: "none", label: t("vst.sourceNone") },
      ],
);
const selected = computed(() =>
  typeof props.modelValue === "string" ? props.modelValue : "piano",
);
function onChange(event: Event) {
  const target = event.target as HTMLSelectElement | null;
  if (target) emit("update:modelValue", target.value as ToneSource);
}
</script>
