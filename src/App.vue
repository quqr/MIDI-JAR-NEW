<script setup lang="ts">
import { onMounted, ref } from "vue";
import { RouterView } from "vue-router";
import { useI18n } from "vue-i18n";
import AppNavbar from "@/views/Layout/AppNavbar.vue";
import CustomCursor from "@/components/CustomCursor.vue";
import FpsOverlay from "@/components/common/FpsOverlay.vue";
import { useBrowserSupport } from "@/composables/useBrowserSupport";
import { useSamplerService } from "@/composables/useSamplerService";
import { useSamplerStore } from "@/stores/sampler";
import { useVstStore } from "@/stores/vst";
import { isTauri } from "@/utils/tauri";
import { createLogger } from "@/utils/logger";
import { useMagicSpotlight } from "@/composables/useMagicSpotlight";
const logger = createLogger("App");
const { t } = useI18n();
const { showMidiWarning } = useBrowserSupport();
const inTauri = isTauri();
const midiWarningVisible = ref(true);
function dismissMidiWarning() {
  midiWarningVisible.value = false;
}
const samplerService = useSamplerService();
const samplerStore = useSamplerStore();
const vstStore = useVstStore();
samplerService.installToneSourceWatcher();
onMounted(() => {
  if (inTauri) void bootstrapVst();
  useMagicSpotlight();
});
async function bootstrapVst() {
  try {
    await vstStore.subscribeEvents();
    await vstStore.restoreScanPaths();
    await vstStore.loadCachedScan();
    await vstStore.refreshStatus();
    void vstStore.scan();
    if (
      samplerStore.toneSource === "vst" &&
      vstStore.selectedPluginPath &&
      !vstStore.isRunning
    ) {
      void vstStore
        .selectPlugin(vstStore.selectedPluginPath, true)
        .catch(() => {
        });
    }
  } catch (err) {
    logger.warn("[App] VST bootstrap failed: %s", err);
  }
}
</script>
<template>
  <CustomCursor />
  <FpsOverlay />
  <div
    v-if="!inTauri && showMidiWarning && midiWarningVisible"
    class="alert alert-warning m-2"
    role="alert"
  >
    <span>{{ t("app.webMidiUnsupported") }}</span>
    <button
      class="btn btn-ghost btn-xs"
      :aria-label="t('common.close')"
      @click="dismissMidiWarning"
    >
      ✕
    </button>
  </div>
  
  <div class="grid grid-rows-[auto_1fr_auto] h-screen w-full bg-base-200">
    <AppNavbar />
    <RouterView />
  </div>
</template>
