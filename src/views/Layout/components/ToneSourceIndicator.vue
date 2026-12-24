<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useVstStore } from "@/stores/vst";
import { pianoSamplerState } from "@/services/piano/pianoSampler";
import { isMobilePlatform } from "@/utils/platform";
import { isTauri } from "@/utils/tauri";
const { t } = useI18n();
const vstStore = useVstStore();
const sourceLink = isTauri() ? "/vst" : "/settings/general";
const label = computed(() => {
  switch (vstStore.toneSource) {
    case "vst":
      return vstStore.pluginInfo?.name ?? t("vst.sourceVst");
    case "piano": {
      const status = pianoSamplerState.status.value;
      if (status === "loading") return t("vst.indicatorPianoLoading");
      if (status === "error") return t("vst.indicatorPianoError");
      return t("vst.indicatorPiano");
    }
    default:
      return t("vst.indicatorNone");
  }
});
const badgeClass = computed(() => {
  if (vstStore.toneSource === "vst") {
    if (vstStore.hasError) return "badge-error";
    return vstStore.isRunning ? "badge-primary" : "badge-ghost";
  }
  if (vstStore.toneSource === "piano") {
    const status = pianoSamplerState.status.value;
    if (status === "error") return "badge-error";
    return status === "ready" ? "badge-primary" : "badge-ghost";
  }
  return "badge-ghost opacity-60";
});
const tooltip = computed(() => {
  if (vstStore.toneSource === "vst" && vstStore.errorMessage) {
    return t("vst.globalErrorTooltip", { message: vstStore.errorMessage });
  }
  if (vstStore.toneSource === "piano" && pianoSamplerState.error.value) {
    return t("vst.pianoErrorTooltip", {
      message: pianoSamplerState.error.value,
    });
  }
  return label.value;
});
</script>
<template>
  <!-- VST 页面是桌面专属；移动端徽标不可点击 -->
  <RouterLink
    v-if="!isMobilePlatform()"
    :to="sourceLink"
    class="badge badge-soft h-6 min-h-6 max-w-44 gap-1.5 px-2 font-normal"
    :class="badgeClass"
    :title="tooltip"
    :aria-label="tooltip"
  >
    <span class="truncate">{{ label }}</span>
  </RouterLink>
  <span
    v-else
    class="badge badge-soft h-6 min-h-6 max-w-44 gap-1.5 px-2 font-normal"
    :class="badgeClass"
    :title="tooltip"
    :aria-label="tooltip"
  >
    <span class="truncate">{{ label }}</span>
  </span>
</template>
