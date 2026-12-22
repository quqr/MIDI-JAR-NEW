<template>
  <div class="flex flex-col gap-2">
    <div
      v-if="!webCodecsSupported"
      class="rounded-lg bg-warning/10 px-3 py-2 text-sm text-warning"
    >
      {{ t("videoExport.unsupported") }}
    </div>
    <template v-else>
      <p v-if="!hasContent" class="text-sm text-base-content/60">
        {{ t("videoExport.noContent") }}
      </p>
      <p class="text-xs leading-5 text-base-content/60">
        {{ t("videoExport.cameraHint") }}
      </p>
      <SettingsToggle
        :model-value="cameraPreview"
        :label="t('videoExport.cameraPreview')"
        :disabled="isExporting"
        @update:model-value="(v) => (cameraPreview = v)"
      />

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
      <div
        v-if="
          lastBlock?.code === 'codec-unsupported' &&
          lastBlock.supportedCodecs &&
          lastBlock.supportedCodecs.length > 0
        "
        class="rounded-lg bg-warning/10 px-3 py-2 text-xs space-y-1.5"
        role="group"
        :aria-label="t('videoExport.availableCodecs')"
      >
        <span class="block text-base-content/70">
          {{ t("videoExport.availableCodecs") }}
        </span>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="alt in lastBlock.supportedCodecs"
            :key="alt"
            type="button"
            class="btn btn-xs btn-outline"
            @click="pickCodec(alt)"
          >
            {{ VIDEO_CODEC_LABELS[alt] }}
          </button>
        </div>
      </div>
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
            encodingMode === "gpu" ? t("videoExport.gpu") : t("videoExport.cpu")
          }}
        </span>
      </div>

      <button
        v-if="!isExporting"
        class="btn btn-primary btn-sm"
        @click="$emit('start')"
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
        {{ t("videoExport.doneWithFile", { file: savedFile ?? "" }) }}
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
  </div>
</template>
<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import SettingsSelect from "@/components/Settings/SettingsSelect.vue";
import SettingsToggle from "@/components/Settings/SettingsToggle.vue";
import {
  VIDEO_CODECS,
  VIDEO_CODEC_LABELS,
  VIDEO_FPS,
  VIDEO_RESOLUTIONS,
  type VideoCodecValue,
} from "@/utils/video/videoExport";
import { useVideoExport } from "../composables/useVideoExport";
defineEmits<{
  (e: "start"): void;
}>();
const { t } = useI18n();
const {
  isExporting,
  progress,
  error,
  done,
  savedFile,
  lastBlock,
  hasContent,
  codec,
  shortSide,
  fps,
  cameraPreview,
  codecSupport,
  codecProbeDone,
  encodingMode,
  realtimeFactor,
  webCodecsSupported,
  cancel,
} = useVideoExport();
function pickCodec(next: VideoCodecValue) {
  codec.value = next;
  lastBlock.value = null;
  error.value = null;
}
const supportedCodecOptions = computed(() =>
  VIDEO_CODECS.filter((c) => codecSupport.value[c.value]).map((c) => ({
    value: c.value,
    label: VIDEO_CODEC_LABELS[c.value],
  })),
);
const resolutionOptions = VIDEO_RESOLUTIONS.map((r) => ({
  value: r,
  label: `${r}p`,
}));
const fpsOptions = VIDEO_FPS.map((f) => ({ value: f, label: `${f} fps` }));
</script>
