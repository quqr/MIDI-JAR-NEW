<script setup lang="ts">
import {
  computed,
  onMounted,
  onUnmounted,
  ref,
  shallowRef,
  toRef,
  watch,
} from "vue";
import { useI18n } from "vue-i18n";
import { useFilePicker } from "@/composables/useFilePicker";
import { readCssVar } from "@/helpers/color";
import VideoExportOverlay from "@/components/common/VideoExportOverlay.vue";
import { useThemeStore } from "@/stores/theme";
import { useOsmd } from "./composables/useOsmd";
import { useScoreScrollStore } from "./stores/ScoreScroll";
import {
  useScoreSync,
  type ScoreSyncViewport,
} from "./composables/useScoreSync";
import ScoreViewport from "./components/ScoreViewport.vue";
import SourcePanel from "./components/SourcePanel.vue";
import TransportBar from "./components/TransportBar.vue";
import ScoreDisplaySettings from "./components/ScoreDisplaySettings.vue";
import ScoreAppearanceSettings from "./components/ScoreAppearanceSettings.vue";
import VideoExportPanel from "./components/VideoExportPanel.vue";
import { useVideoExport } from "./composables/useVideoExport";
import {
  cameraContentRect,
  clampCameraRect,
  type CameraFrameRect,
} from "./utils/scoreFrameBuilder";
import { videoCanvasSizeForRatio } from "@/utils/video/videoExport";
import type { ScoreMetaInfo } from "./types";
const { t } = useI18n();
const store = useScoreScrollStore();
const themeStore = useThemeStore();
const { openFile } = useFilePicker();
const ZOOM_MIN = 0.02;
const ZOOM_MAX = 50;
const zoom = ref(1);
function onZoomChange(z: number): void {
  zoom.value = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
}
const viewportRef = ref<InstanceType<typeof ScoreViewport>>();
const osmdTarget = computed(() => viewportRef.value?.osmdEl);
const osmd = useOsmd(osmdTarget);
const viewportApi = shallowRef<ScoreSyncViewport | null>(null);
watch(
  viewportRef,
  (v) => {
    viewportApi.value = v ?? null;
  },
  { immediate: true, flush: "post" },
);
const sync = useScoreSync({
  viewport: viewportApi,
  scanlinePosition: toRef(() => store.settings.display.scanlinePosition),
});
const scoreName = ref<string | null>(null);
const parseError = ref(false);
const meta = ref<ScoreMetaInfo | null>(null);
const errorText = computed(() =>
  parseError.value ? t("scoreScroll.source.parseError") : "",
);
async function onPickScore(): Promise<void> {
  const picked = await openFile(".musicxml,.xml,.mxl");
  if (!picked) return;
  let result;
  try {
    result = await osmd.loadScore(picked.data);
  } catch {
    parseError.value = true;
    return;
  }
  if (!result) return;
  scoreName.value = picked.name;
  parseError.value = false;
  meta.value = result.meta;
  sync.setScoreData(result);
}
function onClearScore(): void {
  osmd.clear();
  sync.clearScore();
  scoreName.value = null;
  parseError.value = false;
  meta.value = null;
}
function onSeek(seconds: number): void {
  sync.seek(seconds);
}
const videoExport = useVideoExport();
const exportSuspended = ref(false);
onMounted(() => {
  void videoExport.probeCodecs();
});
videoExport.bindExportSuspender({
  suspend: () => {
    sync.pause();
    exportSuspended.value = true;
  },
  resume: () => {
    exportSuspended.value = false;
  },
});
onUnmounted(() => {
  videoExport.bindExportSuspender(null);
});
watch(
  () => sync.contentHeightPx.value,
  (h) => videoExport.initCamera(h),
);
watch(
  () => sync.duration.value,
  (duration) => {
    videoExport.setContentAvailable(
      osmd.primitives.items.length > 0 && duration > 0,
    );
  },
  { immediate: true },
);
const cameraFrame = computed<CameraFrameRect | null>(() => {
  if (sync.contentHeightPx.value <= 0) return null;
  const rect = clampCameraRect(
    videoExport.cameraWidth.value,
    videoExport.cameraHeight.value,
    videoExport.cameraCenterY.value,
    sync.contentHeightPx.value,
  );
  const { width, height } = videoCanvasSizeForRatio(
    rect.width / rect.height,
    videoExport.shortSide.value,
  );
  const zoomE = height / rect.height;
  return cameraContentRect(
    sync.playheadX.value,
    width,
    store.settings.display.scanlinePosition,
    zoomE,
    rect.top,
    rect.height,
  );
});
function onCameraUpdate(r: {
  width: number;
  height: number;
  top: number;
}): void {
  const ch = sync.contentHeightPx.value;
  if (ch <= 0) return;
  videoExport.cameraWidth.value = r.width;
  videoExport.cameraHeight.value = r.height;
  videoExport.cameraCenterY.value = ((r.top + r.height / 2) / ch) * 100;
}
function onExportVideo(): void {
  void startVideoExport();
}
function resolveExportColors() {
  return {
    scanlineColor: readCssVar("--color-primary", "#3b82f6"),
    baseColor: readCssVar("--color-base-300", "#d4d4d8"),
    dotColor: readCssVar("--color-base-content", "#52525b"),
  };
}
async function startVideoExport(): Promise<void> {
  await videoExport.run({
    primitives: osmd.primitives,
    beatXMap: sync.beatXMap.value,
    tempoMap: sync.tempoMap.value,
    contentHeightPx: sync.contentHeightPx.value,
    durationSec: sync.duration.value,
    frameInputs: {
      scanlinePosition: store.settings.display.scanlinePosition,
      showScanline: store.settings.display.showScanline,
      showFlyIn: store.settings.display.showFlyIn,
      flyInDistance: store.settings.display.flyInDistance,
      flyInScatter: store.settings.display.flyInScatter,
      flyInDelay: store.settings.display.flyInDelay,
      flyInDuration: store.settings.display.flyInDuration,
      showFlyOut: store.settings.display.showFlyOut,
      flyOutDistance: store.settings.display.flyOutDistance,
      flyOutScatter: store.settings.display.flyOutScatter,
      flyOutDelay: store.settings.display.flyOutDelay,
      flyOutDuration: store.settings.display.flyOutDuration,
      showGlow: store.settings.display.showGlow,
      glowRange: store.settings.display.glowRange,
      glowIntensity: store.settings.display.glowIntensity,
      glowFullBand: store.settings.display.glowFullBand,
      tintColor: store.settings.display.tintColor,
      background: store.settings.appearance.background,
      customColor: store.settings.appearance.customColor,
      ...resolveExportColors(),
      activated: true,
    },
  });
}
watch(
  () => themeStore.isDark,
  async (dark) => {
    const result = await osmd.setDark(dark);
    if (result) {
      sync.setScoreData(result);
    }
  },
  { immediate: true },
);
</script>
<template>
  <div class="flex-1 min-h-0 flex flex-col bg-base-300">
    <div class="flex-1 flex min-h-0">
      <div class="flex-1 min-w-0">
        <ScoreViewport
          ref="viewportRef"
          :zoom="zoom"
          :scanline-position="store.settings.display.scanlinePosition"
          :show-scanline="store.settings.display.showScanline"
          :show-fly-in="store.settings.display.showFlyIn"
          :fly-in-distance="store.settings.display.flyInDistance"
          :fly-in-scatter="store.settings.display.flyInScatter"
          :fly-in-delay="store.settings.display.flyInDelay"
          :fly-in-duration="store.settings.display.flyInDuration"
          :show-fly-out="store.settings.display.showFlyOut"
          :fly-out-distance="store.settings.display.flyOutDistance"
          :fly-out-scatter="store.settings.display.flyOutScatter"
          :fly-out-delay="store.settings.display.flyOutDelay"
          :fly-out-duration="store.settings.display.flyOutDuration"
          :show-glow="store.settings.display.showGlow"
          :glow-range="store.settings.display.glowRange"
          :glow-intensity="store.settings.display.glowIntensity"
          :glow-full-band="store.settings.display.glowFullBand"
          :tint-color="store.settings.display.tintColor"
          :background="store.settings.appearance.background"
          :custom-color="store.settings.appearance.customColor"
          :camera-rect="cameraFrame"
          :show-camera-overlay="videoExport.cameraPreview.value"
          @camera-update="onCameraUpdate"
          :dark="themeStore.isDark"
          :primitives="osmd.primitives"
          :primitives-version="osmd.primitivesVersion.value"
          :loading="osmd.loading.value"
          :playhead-x="sync.playheadX.value"
          :playhead-y="sync.playheadY.value"
          :playback-state="sync.playbackState.value"
          :suspended="exportSuspended"
          @update:zoom="onZoomChange"
        />
      </div>

      <aside
        class="w-72 shrink-0 overflow-y-auto border-l border-base-content/10 bg-base-100 p-3 flex flex-col gap-4"
      >
        <details open class="collapse collapse-arrow bg-base-200/40">
          <summary
            class="collapse-title min-h-0 py-2 text-sm font-bold text-base-content/80"
          >
            {{ t("scoreScroll.source.title") }}
          </summary>
          <div class="collapse-content px-0 pb-1">
            <SourcePanel
              :score-name="scoreName"
              :loading="osmd.loading.value"
              :error-text="errorText"
              @pick-score="onPickScore"
              @clear-score="onClearScore"
            />
          </div>
        </details>

        <details open class="collapse collapse-arrow bg-base-200/40">
          <summary
            class="collapse-title min-h-0 py-2 text-sm font-bold text-base-content/80"
          >
            {{ t("scoreScroll.display.title") }}
          </summary>
          <div class="collapse-content px-0 pb-1">
            <ScoreDisplaySettings />
          </div>
        </details>

        <details open class="collapse collapse-arrow bg-base-200/40">
          <summary
            class="collapse-title min-h-0 py-2 text-sm font-bold text-base-content/80"
          >
            {{ t("scoreScroll.appearance.title") }}
          </summary>
          <div class="collapse-content px-0 pb-1">
            <ScoreAppearanceSettings />
          </div>
        </details>

        <details open class="collapse collapse-arrow bg-base-200/40">
          <summary
            class="collapse-title min-h-0 py-2 text-sm font-bold text-base-content/80"
          >
            {{ t("videoExport.title") }}
          </summary>
          <div class="collapse-content px-0 pb-1">
            <VideoExportPanel @start="startVideoExport" />
          </div>
        </details>
      </aside>
    </div>

    <TransportBar
      :playback-state="sync.playbackState.value"
      :current-time="sync.currentTime.value"
      :duration="sync.duration.value"
      :current-measure-index="sync.currentMeasureIndex.value"
      :meta="meta"
      :exporting="videoExport.isExporting.value"
      @play="sync.play"
      @pause="sync.pause"
      @stop="sync.stop"
      @seek="onSeek"
      @export="onExportVideo"
    />

    <VideoExportOverlay
      :open="videoExport.isExporting.value"
      :progress="videoExport.progress.value"
      :realtime-factor="videoExport.realtimeFactor.value"
      @cancel="videoExport.cancel"
    />
  </div>
</template>
