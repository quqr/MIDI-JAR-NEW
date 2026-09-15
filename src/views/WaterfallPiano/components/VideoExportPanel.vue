<template>
  <div class="flex flex-col gap-2">
    
    <p v-if="!hasContent" class="text-sm text-base-content/60">
      {{ t("videoExport.noContent") }}
    </p>
    <template v-else>
      
      <div
        v-if="!webCodecsSupported"
        class="rounded-lg bg-warning/10 px-3 py-2 text-sm text-warning"
      >
        {{ t("videoExport.unsupported") }}
      </div>
      <template v-else>
        
        <SettingsSelect
          v-if="supportedCodecOptions.length > 0"
          :model-value="codec"
          :label="t('videoExport.codec')"
          :options="supportedCodecOptions"
          :disabled="isExporting"
          @update:model-value="(v) => (codec = v as VideoCodecValue)"
        />
        <p v-else-if="codecProbeDone" class="text-sm text-error">
          {{ t("videoExport.noCodec") }}
        </p>
        <SettingsSelect
          :model-value="shortSide"
          :label="t('videoExport.resolution')"
          :options="resolutionOptions"
          :disabled="isExporting"
          @update:model-value="(v) => (shortSide = Number(v))"
        />
        <SettingsSelect
          :model-value="fps"
          :label="t('videoExport.fps')"
          :options="fpsOptions"
          :disabled="isExporting"
          @update:model-value="(v) => (fps = Number(v))"
        />
        
        <div
          v-if="encodingMode"
          class="flex items-center gap-2 text-sm text-base-content/70"
        >
          <span>{{ t("videoExport.encodingMode") }}</span>
          <span
            class="badge badge-sm"
            :class="encodingMode === 'gpu' ? 'badge-success' : 'badge-warning'"
          >
            {{
              encodingMode === "gpu"
                ? t("videoExport.gpu")
                : t("videoExport.cpu")
            }}
          </span>
        </div>
        
        <button
          v-if="!isExporting"
          class="btn btn-primary btn-sm"
          :disabled="supportedCodecOptions.length === 0"
          @click="startExport"
        >
          {{ t("videoExport.start") }}
        </button>
        <div v-else class="flex flex-col gap-2">
          <progress
            class="progress progress-primary w-full"
            :value="Math.round(progress * 100)"
            max="100"
          ></progress>
          <div class="flex items-center justify-between gap-2 text-sm">
            <span class="tabular-nums text-base-content/60">
              {{ t("videoExport.progress") }} {{ Math.round(progress * 100) }}%
              <template v-if="realtimeFactor !== null">
                · ×{{ realtimeFactor.toFixed(1) }}
                {{ t("videoExport.realtime") }}
              </template>
            </span>
            <button class="btn btn-warning btn-xs" @click="cancel">
              {{ t("videoExport.cancel") }}
            </button>
          </div>
        </div>
        
        <p
          v-if="done"
          class="rounded-lg bg-success/10 px-3 py-2 text-sm text-success"
        >
          {{ t("videoExport.done") }}
          <template v-if="realtimeFactor !== null">
            （×{{ realtimeFactor.toFixed(1) }} {{ t("videoExport.realtime") }}）
          </template>
        </p>
        
        <p
          v-if="error"
          class="rounded-lg bg-error/10 px-3 py-2 text-sm text-error"
        >
          {{ t("videoExport.error") }}: {{ error }}
        </p>
      </template>
    </template>
  </div>
</template>
<script setup lang="ts">
import { computed, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import SettingsSelect from "@/components/Settings/SettingsSelect.vue";
import {
  VIDEO_CODECS,
  VIDEO_FPS,
  VIDEO_RESOLUTIONS,
  type VideoCodecValue,
} from "@/utils/video/videoExport";
import { useWaterfallVideoExport } from "../composables/useWaterfallVideoExport";
const { t } = useI18n();
const {
  isExporting,
  progress,
  error,
  done,
  codec,
  shortSide,
  fps,
  hasContent,
  codecSupport,
  codecProbeDone,
  encodingMode,
  realtimeFactor,
  webCodecsSupported,
  probeCodecs,
  startExport,
  cancel,
} = useWaterfallVideoExport();
onMounted(() => void probeCodecs());
const CODEC_LABELS: Record<VideoCodecValue, string> = {
  avc: "H.264",
  hevc: "H.265",
  av1: "AV1",
};
const supportedCodecOptions = computed(() =>
  VIDEO_CODECS.filter((c) => codecSupport.value[c.value]).map((c) => ({
    value: c.value,
    label: CODEC_LABELS[c.value],
  })),
);
const resolutionOptions = VIDEO_RESOLUTIONS.map((r) => ({
  value: r,
  label: `${r}p`,
}));
const fpsOptions = VIDEO_FPS.map((f) => ({ value: f, label: `${f} fps` }));
</script>
