<template>
  <div
    v-if="enabled"
    class="pointer-events-none fixed left-2 top-12 z-[999] rounded-md border border-base-content/10 bg-base-200/80 px-2 py-0.5 font-mono text-xs tabular-nums text-base-content/80 backdrop-blur"
    role="status"
    aria-label="FPS"
  >
    {{ fps }} FPS
  </div>
</template>
<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from "vue";
import { useSettingsStore } from "@/stores/settings";
const settingsStore = useSettingsStore();
const enabled = computed(() => settingsStore.settings.general.showFps === true);
const fps = ref(0);
let rafId = 0;
let frames = 0;
let windowStart = 0;
function tick(now: number): void {
  frames++;
  if (windowStart === 0) {
    windowStart = now;
  } else if (now - windowStart >= 500) {
    fps.value = Math.round((frames * 1000) / (now - windowStart));
    frames = 0;
    windowStart = now;
  }
  rafId = requestAnimationFrame(tick);
}
function start(): void {
  stop();
  frames = 0;
  windowStart = 0;
  rafId = requestAnimationFrame(tick);
}
function stop(): void {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}
watch(
  enabled,
  (on) => {
    if (on) start();
    else stop();
  },
  { immediate: true },
);
onUnmounted(stop);
</script>
