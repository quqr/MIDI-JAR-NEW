<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { AccentLevel, MetronomeVisualState } from "../types";
const props = defineProps<{
  getState: () => MetronomeVisualState | null;
  numerator: number;
  denominator: 2 | 4 | 8 | 16;
  slotsPerBeat: number;
  accents: AccentLevel[];
  running: boolean;
  countInText: string;
}>();
const SIZE = 320;
const CENTER = SIZE / 2;
const RADIUS = 140;
const STROKE = 14;
const GAP_DEG = 4;
const PULSE_SEC = 0.22;
const OUTER_RADIUS = RADIUS + 10;
const OUTER_CIRCUMFERENCE = 2 * Math.PI * OUTER_RADIUS;
let rafId: number | null = null;
const progress = ref(0); // 0..1 当前拍内进度
const currentBeat = ref(-1);
const barProgress = ref(0); // 0..1 当前小节进度
const silent = ref(false);
const pulse = ref(1);
let lastFrameAt = 0;
let prefersReducedMotion = false;
function polar(deg: number, radius: number): { x: number; y: number } {
  const rad = ((deg - 90) * Math.PI) / 180;
  return {
    x: CENTER + radius * Math.cos(rad),
    y: CENTER + radius * Math.sin(rad),
  };
}
function sectorPath(index: number, radius: number, width: number): string {
  const start = (360 / props.numerator) * index + GAP_DEG / 2;
  const end = (360 / props.numerator) * (index + 1) - GAP_DEG / 2;
  const outerStart = polar(start, radius);
  const outerEnd = polar(end, radius);
  const innerEnd = polar(end, radius - width);
  const innerStart = polar(start, radius - width);
  const largeArc = end - start > 180 ? 1 : 0;
  return [
    `M ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
    `A ${radius} ${radius} 0 ${largeArc} 1 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
    `L ${innerEnd.x.toFixed(2)} ${innerEnd.y.toFixed(2)}`,
    `A ${radius - width} ${radius - width} 0 ${largeArc} 0 ${innerStart.x.toFixed(2)} ${innerStart.y.toFixed(2)}`,
    "Z",
  ].join(" ");
}
const segments = computed(() =>
  Array.from({ length: Math.max(1, props.numerator) }, (_, i) => ({
    index: i,
    path: sectorPath(i, RADIUS, STROKE),
    progressPath: sectorPath(i, RADIUS, STROKE * 0.5),
    accent: props.accents[i] ?? "medium",
  })),
);
const segmentAngle = computed(() => 360 / Math.max(1, props.numerator));
function sampleState(): void {
  const state = props.running ? props.getState() : null;
  if (!state) {
    currentBeat.value = -1;
    progress.value = 0;
    barProgress.value = 0;
    silent.value = false;
    pulse.value = 1;
    return;
  }
  currentBeat.value = state.beatIndex;
  progress.value = Math.min(1, Math.max(0, state.beatProgress));
  barProgress.value = Math.min(1, Math.max(0, state.barProgress));
  silent.value = state.silent;
  if (prefersReducedMotion) {
    pulse.value = 1;
  } else {
    const elapsed = state.now - state.slotStart;
    pulse.value = 1 + 0.45 * Math.max(0, 1 - elapsed / PULSE_SEC);
  }
}
function loop(timestamp: number): void {
  const dt = lastFrameAt ? timestamp - lastFrameAt : 0;
  lastFrameAt = timestamp;
  // 帧间隔异常（标签页切回）时抑制脉冲，避免视觉跳变
  if (dt > 250) pulse.value = 1;
  sampleState();
  rafId = requestAnimationFrame(loop);
}
function startLoop(): void {
  if (rafId !== null) return;
  lastFrameAt = 0;
  rafId = requestAnimationFrame(loop);
}
function stopLoop(): void {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  sampleState();
}
onMounted(() => {
  prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  sampleState();
  if (props.running) startLoop();
});
watch(
  () => props.running,
  (running) => {
    if (running) startLoop();
    else stopLoop();
  },
);
onBeforeUnmount(() => {
  stopLoop();
});
</script>
<template>
  <div ref="wrapperRef" class="relative w-full flex justify-center">
    <div
      class="relative aspect-square w-60 sm:w-72 lg:w-80 max-w-full"
      role="img"
      :aria-label="$t('metronome.visual.ariaLabel')"
    >
      <svg viewBox="0 0 320 320" class="absolute inset-0 h-full w-full">
        <g
          :style="{
            transform: `scale(${currentBeat >= 0 && running ? pulse : 1})`,
            transformOrigin: '160px 160px',
            opacity: running ? 1 : 0.6,
          }"
        >
          <circle
            :cx="CENTER"
            :cy="CENTER"
            :r="RADIUS - STROKE / 2"
            fill="none"
            class="stroke-base-content/10"
            :stroke-width="STROKE"
          />
          <g v-for="seg in segments" :key="seg.index">
            <path
              :d="seg.path"
              :class="
                seg.accent === 'strong' || seg.accent === 'medium'
                  ? 'fill-primary'
                  : 'fill-base-content'
              "
              :style="{
                opacity:
                  seg.accent === 'silent'
                    ? 0
                    : currentBeat === seg.index && running
                      ? seg.accent === 'strong'
                        ? 0.95
                        : 0.7
                      : seg.accent === 'strong'
                        ? 0.3
                        : seg.accent === 'medium'
                          ? 0.25
                          : 0.15,
                transformOrigin: '160px 160px',
              }"
            />
            <circle
              v-if="seg.accent === 'silent'"
              :cx="
                polar((seg.index + 0.5) * segmentAngle, RADIUS - STROKE / 2).x
              "
              :cy="
                polar((seg.index + 0.5) * segmentAngle, RADIUS - STROKE / 2).y
              "
              r="4"
              fill="none"
              class="stroke-base-content/40"
              stroke-width="2"
            />
            <!-- 当前拍内进度弧 -->
            <path
              v-if="currentBeat === seg.index && running && progress > 0.01"
              :d="seg.progressPath"
              class="fill-primary"
              :style="{ opacity: 0.35 * progress }"
            />
          </g>
        </g>
        <!-- 小节进度：外圈细环 -->
        <circle
          :cx="CENTER"
          :cy="CENTER"
          :r="OUTER_RADIUS"
          fill="none"
          class="stroke-base-content/10"
          stroke-width="2"
        />
        <circle
          v-if="running && barProgress > 0.005"
          :cx="CENTER"
          :cy="CENTER"
          :r="OUTER_RADIUS"
          fill="none"
          class="stroke-primary/60"
          stroke-width="2"
          stroke-linecap="round"
          :stroke-dasharray="OUTER_CIRCUMFERENCE"
          :stroke-dashoffset="OUTER_CIRCUMFERENCE * (1 - barProgress)"
          :transform="`rotate(-90 ${CENTER} ${CENTER})`"
        />
      </svg>
      <!-- 中央插槽：BPM 大数字 + 播放按钮 -->
      <div
        class="absolute inset-0 flex flex-col items-center justify-center"
        :class="{ 'opacity-60': silent }"
      >
        <slot></slot>
      </div>
    </div>
    <Transition
      enter-active-class="transition duration-200"
      enter-from-class="opacity-0 translate-y-1"
      leave-active-class="transition duration-150"
      leave-to-class="opacity-0"
    >
      <span
        v-if="countInText"
        class="absolute top-2 badge badge-warning badge-sm font-medium tabular-nums"
      >
        {{ countInText }}
      </span>
    </Transition>
  </div>
</template>
