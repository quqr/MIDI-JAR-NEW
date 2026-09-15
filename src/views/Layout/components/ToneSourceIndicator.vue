<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useSamplerStore } from "@/stores/sampler";
import { useVstStore } from "@/stores/vst";
const { t } = useI18n();
const samplerStore = useSamplerStore();
const vstStore = useVstStore();
const label = computed(() => {
  switch (samplerStore.toneSource) {
    case "vst":
      return vstStore.pluginInfo?.name ?? t("vst.sourceVst");
    case "sampler":
      return t("vst.indicatorSampler");
    default:
      return t("vst.indicatorNone");
  }
});
const badgeClass = computed(() => {
  if (samplerStore.toneSource === "vst") {
    if (vstStore.hasError) return "badge-error";
    return vstStore.isRunning ? "badge-primary" : "badge-ghost";
  }
  return samplerStore.toneSource === "none"
    ? "badge-ghost opacity-60"
    : "badge-ghost";
});
const tooltip = computed(() => {
  if (samplerStore.toneSource === "vst" && vstStore.errorMessage) {
    return t("vst.globalErrorTooltip", { message: vstStore.errorMessage });
  }
  return label.value;
});
</script>
<template>
  <RouterLink
    to="/vst"
    class="badge badge-soft h-6 min-h-6 max-w-44 gap-1.5 px-2 font-normal"
    :class="badgeClass"
    :title="tooltip"
    :aria-label="tooltip"
  >
    <span class="truncate">{{ label }}</span>
  </RouterLink>
</template>
