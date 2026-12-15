<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useVstStore } from "@/stores/vst";
import { isMobilePlatform } from "@/utils/platform";
const { t } = useI18n();
const vstStore = useVstStore();
const label = computed(() => {
  switch (vstStore.toneSource) {
    case "vst":
      return vstStore.pluginInfo?.name ?? t("vst.sourceVst");
    default:
      return t("vst.indicatorNone");
  }
});
const badgeClass = computed(() => {
  if (vstStore.toneSource === "vst") {
    if (vstStore.hasError) return "badge-error";
    return vstStore.isRunning ? "badge-primary" : "badge-ghost";
  }
  return "badge-ghost opacity-60";
});
const tooltip = computed(() => {
  if (vstStore.toneSource === "vst" && vstStore.errorMessage) {
    return t("vst.globalErrorTooltip", { message: vstStore.errorMessage });
  }
  return label.value;
});
</script>
<template>
  <!-- VST 页面是桌面专属；移动端徽标不可点击 -->
  <RouterLink
    v-if="!isMobilePlatform()"
    to="/vst"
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
