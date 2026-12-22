<template>
  <div class="relative w-full h-full min-h-0 bg-black overflow-hidden">
    <Suspense>
      <WaterfallCanvas
        ref="waterfallCanvasRef"
        :settings="store.settings"
        :mode="engine.mode.value"
        @ready="engine.onEngineReady"
      />
      <template #fallback>
        <div
          class="absolute inset-0 flex items-center justify-center bg-black text-sm text-white/60"
        >
          {{ t("WaterfallPiano.loading") }}
        </div>
      </template>
    </Suspense>

    <Teleport defer to="#app-navbar-page-zone">
      <WaterfallNavbarControls
        v-if="!ui.uiHidden.value"
        :current-time="midi.currentTime.value"
        :duration="midi.duration.value"
        :is-playing="ui.isPlaying.value"
        :is-paused="ui.isPaused.value"
        :is-recording="midi.isRecording.value"
        :has-content="midi.contentType.value !== 'none'"
        :panel-open="ui.panelOpen.value"
        :exporting="videoExport.isExporting.value"
        @play="midi.onPlay"
        @pause="midi.onPause"
        @stop="midi.onStop"
        @seek="midi.onSeek"
        @toggle-record="midi.onToggleRecord"
        @toggle-panel="ui.togglePanel"
        @toggle-immersive="toggleImmersive"
      />
    </Teleport>

    <WaterfallSidePanel
      v-if="!ui.uiHidden.value"
      v-model="ui.panelOpen.value"
      v-model:tab="ui.panelTab.value"
      :mode="engine.mode.value"
      :file-name="midi.fileName.value"
      :tracks="midi.tracks.value"
      :selected-tracks="midi.selectedTracks.value"
      :playback-speed="store.settings.midiFile.playbackSpeed"
      :loop="store.settings.midiFile.loop"
      @update:mode="engine.onModeChange"
      @load-midi="midi.onLoadMidi"
      @load-music-xml="midi.onLoadMusicXml"
      @select-tracks="midi.onSelectTracks"
      @set-speed="midi.onSetSpeed"
      @toggle-loop="midi.onToggleLoop"
    />
    <!-- 右下角轻提示：导出中优先（前台渲染已停，画面静止属预期），
         否则为沉浸模式提示（UI 隐藏） -->
    <transition name="fade">
      <div
        v-if="videoExport.isExporting.value"
        class="absolute bottom-4 right-4 pointer-events-none rounded-lg bg-black/40 backdrop-blur px-3 py-1.5 text-xs text-white/70"
      >
        {{ t("WaterfallPiano.exportingHint") }}
      </div>
      <div
        v-else-if="ui.uiHidden.value"
        class="absolute bottom-4 right-4 pointer-events-none rounded-lg bg-black/40 backdrop-blur px-3 py-1.5 text-xs text-white/50"
      >
        {{ t("WaterfallPiano.uiHiddenHint") }}
      </div>
    </transition>

    <button
      v-if="ui.uiHidden.value"
      type="button"
      class="btn btn-sm btn-circle absolute top-3 right-3 z-30"
      :title="t('WaterfallPiano.exitImmersive')"
      :aria-label="t('WaterfallPiano.exitImmersive')"
      aria-pressed="true"
      @click="setImmersive(false)"
    >
      <Icon name="visible" :size="16" aria-hidden="true" />
    </button>

    <VideoExportOverlay
      :open="videoExport.isExporting.value"
      :progress="videoExport.progress.value"
      :realtime-factor="videoExport.realtimeFactor.value"
      @cancel="videoExport.cancel"
    />

    <div
      v-if="ui.isError.value"
      class="absolute inset-0 flex items-center justify-center bg-black/60 z-modal"
    >
      <div
        class="card bg-base-100 border border-base-300 shadow-xl max-w-md text-center"
      >
        <div class="card-body p-6 items-center">
          <div class="text-error mb-4">
            <Icon name="alert-circle" :size="48" aria-hidden="true" />
          </div>
          <h3 class="text-lg font-bold text-base-content mb-2">
            {{ t("WaterfallPiano.errors.playbackFailed") }}
          </h3>
          <p class="text-sm text-base-content/70 mb-4">
            {{ ui.errorMessage.value }}
          </p>
          <button class="btn btn-primary btn-sm" @click="ui.onRetry">
            {{ t("common.retry") }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
<script setup lang="ts">
import { defineAsyncComponent, ref, watch, toRaw, onUnmounted } from "vue";
import { useI18n } from "vue-i18n";
import Icon from "@/components/Icon/Icon.vue";
import VideoExportOverlay from "@/components/common/VideoExportOverlay.vue";
import { isTextEntryTarget } from "@/shared/keyboard";
// 渲染引擎（pixi）体积大：异步组件让页面壳先渲染，引擎再按需加载
const WaterfallCanvas = defineAsyncComponent(
  () => import("./components/WaterfallCanvas.vue"),
);
import WaterfallNavbarControls from "./components/WaterfallNavbarControls.vue";
import WaterfallSidePanel from "./components/WaterfallSidePanel.vue";
import { useWaterfallPianoStore } from "./stores/WaterfallPiano";
import { PlayerStateMachine } from "./state/PlayerStateMachine";
import {
  useWaterfallUi,
  isImmersiveShortcut,
} from "./composables/useWaterfallUi";
import { useWaterfallEngine } from "./composables/useWaterfallEngine";
import { useWaterfallMidi } from "./composables/useWaterfallMidi";
import { useWaterfallVideoExport } from "./composables/useWaterfallVideoExport";
import type { PlaybackStrategy } from "./strategies/modeStrategies";
const { t } = useI18n();
const store = useWaterfallPianoStore();
const stateMachine = new PlayerStateMachine();
const ui = useWaterfallUi(stateMachine);
const waterfallCanvasRef = ref<{ retryAudio?: () => Promise<void> } | null>(
  null,
);
let _getStrategy: () => PlaybackStrategy | null = () => null;
let _onEngineInit: (() => void) | undefined;
const engine = useWaterfallEngine({
  stateMachine,
  getStrategy: () => _getStrategy(),
  onEngineInit: () => _onEngineInit?.(),
});
async function ensureAudioReady(): Promise<void> {
  await waterfallCanvasRef.value?.retryAudio?.();
}
const midi = useWaterfallMidi({
  stateMachine,
  engineRef: engine.engineRef,
  mode: engine.mode,
  isPlaying: ui.isPlaying,
  isPaused: ui.isPaused,
  errorMessage: ui.errorMessage,
  ensureAudioReady,
  store,
});
_getStrategy = midi.getStrategy;
_onEngineInit = midi.onEngineInit;
const videoExport = useWaterfallVideoExport();
videoExport.bindExportSource(() => {
  const src = midi.getExportSource();
  if (!src) return null;
  const vp = engine.engineRef.value?.getViewportSize();
  const aspectRatio =
    vp && vp.height > 0
      ? vp.width / vp.height
      : window.innerWidth / Math.max(1, window.innerHeight);
  const settings = structuredClone(toRaw(store.settings));
  return { ...src, settings, aspectRatio };
});
watch(
  () => midi.contentType.value,
  (ct) => videoExport.setContentAvailable(ct === "midi"),
  { immediate: true },
);
videoExport.bindExportSuspender({
  suspend: () => {
    engine.engineRef.value?.suspendRendering();
    if (ui.isPlaying.value) midi.onPause();
  },
  resume: () => {
    engine.engineRef.value?.resumeRendering();
  },
});
function setImmersive(hidden: boolean): void {
  ui.uiHidden.value = hidden;
  if (hidden) {
    ui.panelOpen.value = false;
  }
}
function toggleImmersive(): void {
  setImmersive(!ui.uiHidden.value);
}
function onGlobalKeyDown(e: KeyboardEvent): void {
  if (!isImmersiveShortcut(e)) return;
  if (isTextEntryTarget(e.target)) return;
  e.preventDefault();
  toggleImmersive();
}
window.addEventListener("keydown", onGlobalKeyDown);
onUnmounted(() => {
  window.removeEventListener("keydown", onGlobalKeyDown);
  videoExport.unbindExportSource();
  videoExport.bindExportSuspender(null);
});
</script>
<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
