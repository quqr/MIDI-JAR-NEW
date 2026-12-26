<template>
  <div class="relative h-full w-full overflow-hidden">
    <Score3dCanvas @ready="onEngineReady" />

    <div
      ref="osmdContainer"
      aria-hidden="true"
      class="pointer-events-none absolute -left-[10000px] top-0 w-[1200px] opacity-0"
    />

    <div
      v-if="error"
      class="alert alert-error absolute left-1/2 top-4 z-20 w-[min(92%,36rem)] -translate-x-1/2"
    >
      <span class="text-sm">{{ error }}</span>
    </div>

    <div
      v-if="!loaded"
      class="absolute inset-0 flex items-center justify-center pointer-events-none"
    >
      <p class="text-base-content/60 text-sm">
        {{ $t("score3d.emptyHint") }}
      </p>
    </div>

    <div
      v-if="loading"
      class="absolute inset-0 flex items-center justify-center bg-black/30"
    >
      <span class="loading loading-spinner loading-lg text-primary" />
    </div>

    <div
      class="absolute bottom-0 left-0 right-0 z-10 bg-base-200/80 backdrop-blur px-4 py-3 space-y-3"
    >
      <div class="flex items-center gap-3">
        <label class="btn btn-primary btn-sm">
          {{ $t("score3d.load") }}
          <input
            type="file"
            accept=".musicxml,.mxl,.xml"
            class="hidden"
            @change="onFileChange"
          />
        </label>
        <button
          class="btn btn-square btn-sm"
          :disabled="!loaded"
          :aria-label="$t('score3d.play')"
          @click="play()"
        >
          <Icon name="play" :size="16" />
        </button>
        <button
          class="btn btn-square btn-sm"
          :disabled="!loaded"
          :aria-label="$t('score3d.pause')"
          @click="pause()"
        >
          <Icon name="pause" :size="16" />
        </button>
        <button
          class="btn btn-square btn-sm"
          :disabled="!loaded"
          :aria-label="$t('score3d.stop')"
          @click="stop()"
        >
          <Icon name="stop" :size="16" />
        </button>
        <button
          class="btn btn-square btn-sm"
          :disabled="!loaded"
          :title="$t('score3d.recenter')"
          :aria-label="$t('score3d.recenter')"
          @click="recenter()"
        >
          <Icon name="reset" :size="16" />
        </button>
        <RouterLink
          to="/settings/score"
          class="btn btn-square btn-sm"
          :title="$t('settings.openFullSettings')"
          :aria-label="$t('settings.openFullSettings')"
        >
          <Icon name="cog" :size="16" />
        </RouterLink>
        <input
          type="range"
          class="range range-primary range-xs flex-1"
          min="0"
          :max="Math.max(duration, 0.001)"
          step="0.01"
          :value="currentTime"
          :disabled="!loaded"
          :aria-label="$t('score3d.progress')"
          @input="onSeek"
        />
        <span class="font-mono text-xs text-base-content/70 tabular-nums">
          {{ formatTime(currentTime) }} / {{ formatTime(duration) }}
        </span>
      </div>

      <p
        v-if="loaded"
        class="text-[11px] leading-none text-base-content/40 select-none"
      >
        {{ $t("score3d.viewHint") }}
      </p>
    </div>
  </div>
</template>
<script setup lang="ts">
import { ref } from "vue";
import { RouterLink } from "vue-router";
import { Icon } from "@/components/Icon";
import { useScore3dEngine } from "./composables/useScore3dEngine";
import Score3dCanvas from "./components/Score3dCanvas.vue";
const osmdContainer = ref<HTMLElement>();
const {
  currentTime,
  duration,
  loaded,
  loading,
  error,
  onEngineReady,
  load,
  play,
  pause,
  stop,
  seek,
  recenter,
} = useScore3dEngine(osmdContainer);
function onFileChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) void load(file);
  input.value = "";
}
function onSeek(event: Event): void {
  seek(Number((event.target as HTMLInputElement).value));
}
function formatTime(seconds: number): string {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${String(m).padStart(2, "0")}:${rest.toFixed(1).padStart(4, "0")}`;
}
</script>
