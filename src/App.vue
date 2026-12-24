<script setup lang="ts">
import { onMounted, ref } from "vue";
import { RouterView } from "vue-router";
import { useI18n } from "vue-i18n";
import AppNavbar from "@/views/Layout/AppNavbar.vue";
import CustomCursor from "@/components/CustomCursor.vue";
import FpsOverlay from "@/components/common/FpsOverlay.vue";
import ToastHost from "@/components/common/ToastHost.vue";
import { useBrowserSupport } from "@/composables/useBrowserSupport";
import { useVstAudio } from "@/composables/useVstAudio";
import { useVstStore } from "@/stores/vst";
import { isTauri } from "@/utils/tauri";
import { createLogger } from "@/utils/logger";
import { useMagicSpotlight } from "@/composables/useMagicSpotlight";
import { ensureAudioReady } from "@/composables/useAudioContext";
const logger = createLogger("App");
const { t } = useI18n();
const { showMidiWarning } = useBrowserSupport();
const inTauri = isTauri();
const midiWarningVisible = ref(true);
function dismissMidiWarning() {
  midiWarningVisible.value = false;
}
const vstAudio = useVstAudio();
const vstStore = useVstStore();
vstAudio.installToneSourceWatcher();
onMounted(() => {
  ensureAudioReady();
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
      vstStore.toneSource === "vst" &&
      vstStore.selectedPluginPath &&
      !vstStore.isRunning
    ) {
      void vstStore
        .selectPlugin(vstStore.selectedPluginPath, true)
        .catch(() => {});
    }
  } catch (err) {
    logger.warn("[App] VST bootstrap failed: %s", err);
  }
}
</script>
<template>
  <CustomCursor />
  <FpsOverlay />
  <ToastHost />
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
