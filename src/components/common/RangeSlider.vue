<template>
  <div
    class="range-slider range-primary"
    :class="[colorClass, { 'range-slider--ticks': showTicks }]"
  >
    <div class="flex min-w-0 items-center gap-2">
      <div
        ref="trackRef"
        class="relative min-w-0 grow"
        :style="trackStyle"
        @pointerdown="onTrackPointerDown"
      >
        
        <div v-if="showTicks" class="rs-dots" aria-hidden="true">
          <span
            v-for="i in tickCount"
            :key="i"
            class="rs-dot"
            :style="{ left: tickPos(i - 1) }"
          />
        </div>
        
        <div
          v-if="dual && !noFill"
          class="rs-segment"
          :class="{ 'bg-current': !fillColor }"
          :style="segmentStyle"
          aria-hidden="true"
        />
        <input
          ref="minInputRef"
          type="range"
          class="range rs-input"
          :class="[sizeClass, { 'rs-dual': dual }]"
          :min="min"
          :max="max"
          :step="step"
          :value="loValue"
          :disabled="disabled"
          :style="inputStyle(0)"
          :aria-label="dual ? (ariaLabelMin ?? ariaLabel) : ariaLabel"
          :aria-valuetext="loText"
          @pointerdown="topThumb = 0"
          @input="onInput(0, $event)"
        />
        
        <span
          v-if="showTooltip"
          class="rs-tooltip rounded bg-neutral px-2 py-0.5 text-xs text-neutral-content shadow"
          :style="edgePosStyle(loIndex, 16)"
          aria-hidden="true"
          >{{ loText }}</span
        >
        <input
          v-if="dual"
          ref="maxInputRef"
          type="range"
          class="range rs-input"
          :class="[sizeClass, 'rs-dual']"
          :min="min"
          :max="max"
          :step="step"
          :value="hiValue"
          :disabled="disabled"
          :style="inputStyle(1)"
          :aria-label="ariaLabelMax ?? ariaLabel"
          :aria-valuetext="hiText"
          @pointerdown="topThumb = 1"
          @input="onInput(1, $event)"
        />
        <span
          v-if="dual && showTooltip && loIndex !== hiIndex"
          class="rs-tooltip rounded bg-neutral px-2 py-0.5 text-xs text-neutral-content shadow"
          :style="edgePosStyle(hiIndex, 16)"
          aria-hidden="true"
          >{{ hiText }}</span
        >
        
        <div v-if="showTicks" class="rs-labels">
          <button
            v-for="i in visibleLabelIndices"
            :key="i"
            type="button"
            class="rs-label text-xs text-base-content/70 hover:text-base-content"
            :style="edgePosStyle(i)"
            :title="tickLabels?.[i]"
            :disabled="disabled"
            @click.stop="jumpToTick(i)"
          >
            {{ tickLabels?.[i] }}
          </button>
        </div>
      </div>
      <!-- 抽稀激活时，当前选中值以徽标常显（信息不丢失）。
           隐形占位文本撑起最宽可能文本的宽度，实际值绝对定位覆盖：
           宽度恒定，值变化不会挤压轨道导致滑条抖动 -->
      <span v-if="showBadge" class="relative shrink-0">
        <span
          class="badge badge-sm badge-ghost invisible justify-center whitespace-nowrap"
        >
          {{ widestBadgeText }}
        </span>
        <span
          class="badge badge-sm badge-ghost absolute inset-0 justify-center whitespace-nowrap"
        >
          {{ badgeText }}
        </span>
      </span>
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import {
  clampSnap,
  labelWidthEm,
  RANGE_THUMB_SIZE_MULT,
  trackPosCalc,
} from "./rangeSlider";
import type {
  RangeSliderColor,
  RangeSliderSize,
  RangeSliderValue,
} from "./rangeSlider";
interface Props {
  modelValue: RangeSliderValue;
  min: number;
  max: number;
  step?: number;
  dual?: boolean;
  tickLabels?: string[];
  hideLabels?: boolean;
  noFill?: boolean;
  color?: RangeSliderColor;
  fillColor?: string;
  size?: RangeSliderSize;
  disabled?: boolean;
  maxTickLabels?: number;
  ariaLabel?: string;
  ariaLabelMin?: string;
  ariaLabelMax?: string;
}
const props = withDefaults(defineProps<Props>(), {
  step: 1,
  dual: false,
  tickLabels: undefined,
  hideLabels: false,
  noFill: false,
  color: undefined,
  fillColor: undefined,
  size: "md",
  disabled: false,
  maxTickLabels: 8,
  ariaLabel: undefined,
  ariaLabelMin: undefined,
  ariaLabelMax: undefined,
});
const emit = defineEmits<{
  "update:modelValue": [value: RangeSliderValue];
}>();
const trackRef = ref<HTMLElement | null>(null);
const minInputRef = ref<HTMLInputElement | null>(null);
const maxInputRef = ref<HTMLInputElement | null>(null);
const topThumb = ref<0 | 1>(0);
const trackWidth = ref(0);
let resizeObserver: ResizeObserver | null = null;
function measureTrack() {
  trackWidth.value = trackRef.value?.clientWidth ?? 0;
}
onMounted(() => {
  measureTrack();
  window.addEventListener("resize", measureTrack);
  if (trackRef.value && typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(() => measureTrack());
    resizeObserver.observe(trackRef.value);
  }
});
onBeforeUnmount(() => {
  window.removeEventListener("resize", measureTrack);
  resizeObserver?.disconnect();
  resizeObserver = null;
});
const loValue = computed<number>(() => {
  if (props.dual) {
    return Array.isArray(props.modelValue) ? props.modelValue[0] : props.min;
  }
  return typeof props.modelValue === "number" ? props.modelValue : props.min;
});
const hiValue = computed<number>(() => {
  if (props.dual) {
    return Array.isArray(props.modelValue)
      ? props.modelValue[1]
      : loValue.value;
  }
  return loValue.value;
});
const tickCount = computed(() => {
  const safeStep = props.step > 0 ? props.step : 1;
  return Math.max(1, Math.round((props.max - props.min) / safeStep) + 1);
});
const hasLabels = computed(() => (props.tickLabels?.length ?? 0) > 0);
const showTicks = computed(() => hasLabels.value && !props.hideLabels);
function tickPos(i: number): string {
  const p = tickCount.value > 1 ? i / (tickCount.value - 1) : 0;
  return trackPosCalc(p, props.size);
}
function edgePosStyle(i: number, extraPx = 0): Record<string, string> {
  const width = trackWidth.value;
  const box = labelLayout.value?.[Math.round(i)];
  if (extraPx > 0 || !box) {
    if (!width) return { left: tickPos(i) };
    const p = tickCount.value > 1 ? i / (tickCount.value - 1) : 0;
    const ts = thumbSizePx();
    const x = ts / 2 + p * Math.max(width - ts, 0);
    const w = labelWidthEm(indexLabel(i)) * 12 + extraPx;
    const left = Math.min(Math.max(x - w / 2, 0), Math.max(width - w, 0));
    return { left: `${left}px`, transform: "none" };
  }
  return {
    left: `${box.left}px`,
    maxWidth: `${box.maxWidth}px`,
    transform: "none",
  };
}
const labelLayout = computed<Record<
  number,
  { left: number; maxWidth: number }
> | null>(() => {
  const width = trackWidth.value;
  if (!width || !props.tickLabels) return null;
  const ts = thumbSizePx();
  const idxs = visibleLabelIndices.value;
  const xs = idxs.map((i) => {
    const p = tickCount.value > 1 ? i / (tickCount.value - 1) : 0;
    return ts / 2 + p * Math.max(width - ts, 0);
  });
  const boxes: Record<number, { left: number; maxWidth: number }> = {};
  idxs.forEach((i, k) => {
    const sliceL = k === 0 ? 0 : (xs[k - 1] + xs[k]) / 2;
    const sliceR = k === idxs.length - 1 ? width : (xs[k] + xs[k + 1]) / 2;
    const maxWidth = Math.max(sliceR - sliceL - 4, 16);
    const w = Math.min(
      labelWidthEm(props.tickLabels?.[i] ?? "") * 12,
      maxWidth,
    );
    const left = Math.min(Math.max(xs[k] - w / 2, sliceL), sliceR - w);
    boxes[i] = { left, maxWidth };
  });
  return boxes;
});
const everyN = computed(() => {
  const labels = props.tickLabels;
  if (!labels || labels.length <= 1) return 1;
  const width = trackWidth.value || 320;
  const labelPx = 12; // text-xs
  const total = labels.reduce(
    (sum, label) => sum + labelWidthEm(label) * labelPx + 14,
    0,
  );
  const byWidth = Math.ceil(total / Math.max(width, 1));
  const byCount = Math.ceil(labels.length / Math.max(props.maxTickLabels, 1));
  return Math.max(1, byWidth, byCount);
});
const visibleLabelIndices = computed(() => {
  const result: number[] = [];
  for (let i = 0; i < tickCount.value; i++) {
    if (i % everyN.value === 0 || i === tickCount.value - 1) result.push(i);
  }
  return result;
});
const isThinning = computed(() => everyN.value > 1);
const showTooltip = computed(
  () => hasLabels.value && (props.hideLabels || isThinning.value),
);
function indexLabel(i: number): string {
  return props.tickLabels?.[Math.round(i)] ?? String(i);
}
const loIndex = computed(() =>
  Math.round((loValue.value - props.min) / (props.step || 1)),
);
const hiIndex = computed(() =>
  Math.round((hiValue.value - props.min) / (props.step || 1)),
);
const loText = computed(() =>
  hasLabels.value ? indexLabel(loIndex.value) : undefined,
);
const hiText = computed(() =>
  hasLabels.value ? indexLabel(hiIndex.value) : undefined,
);
const showBadge = computed(
  () => hasLabels.value && (props.hideLabels || isThinning.value),
);
const badgeText = computed(() =>
  props.dual
    ? `${indexLabel(loIndex.value)} – ${indexLabel(hiIndex.value)}`
    : indexLabel(loIndex.value),
);
const widestBadgeText = computed(() => {
  const labels = props.tickLabels ?? [];
  let widest = "";
  for (const l of labels) {
    if (labelWidthEm(l) > labelWidthEm(widest)) widest = l;
  }
  return props.dual ? `${widest} – ${widest}` : widest;
});
const sizeClass = computed(() =>
  props.size === "md" ? "" : `range-${props.size}`,
);
const colorClass = computed(() => (props.color ? `range-${props.color}` : ""));
const fillVars = computed<Record<string, string>>(() => {
  const style: Record<string, string> = {};
  if (props.dual) {
    style["--range-fill"] = "0";
    style["--range-bg"] = "transparent";
  } else if (props.noFill) {
    style["--range-fill"] = "0";
  }
  if (props.fillColor) style["--range-progress"] = props.fillColor;
  return style;
});
const trackStyle = computed(() => fillVars.value);
function inputStyle(idx: 0 | 1): Record<string, string | number> {
  const style: Record<string, string | number> = {
    ...fillVars.value,
    width: "100%",
  };
  if (props.dual) {
    style.zIndex = topThumb.value === idx ? 30 : idx === 0 ? 10 : 20;
  }
  return style;
}
const segmentStyle = computed(() => {
  const span = props.max - props.min || 1;
  const pLo = (loValue.value - props.min) / span;
  const pHi = (hiValue.value - props.min) / span;
  const mult = RANGE_THUMB_SIZE_MULT[props.size];
  const sel = "var(--size-selector, .25rem)";
  return {
    left: trackPosCalc(pLo, props.size),
    width: `calc(${Math.max(0, pHi - pLo)} * (100% - ${sel} * ${mult}))`,
    height: `calc(${sel} * ${mult} * 0.5)`,
    backgroundColor: props.fillColor,
  };
});
function currentPair(): [number, number] {
  return Array.isArray(props.modelValue)
    ? props.modelValue
    : [loValue.value, hiValue.value];
}
function onInput(idx: 0 | 1, event: Event) {
  const raw = Number((event.target as HTMLInputElement).value);
  const v = clampSnap(raw, props.min, props.max, props.step);
  if (!props.dual) {
    emit("update:modelValue", v);
    return;
  }
  const [, hi] = currentPair();
  const [lo] = currentPair();
  if (idx === 0) {
    if (v > hi) topThumb.value = 1; // 推挤发生：被推的 thumb 置顶
    emit("update:modelValue", [v, Math.max(v, hi)]);
  } else {
    if (v < lo) topThumb.value = 0;
    emit("update:modelValue", [Math.min(v, lo), v]);
  }
}
function thumbSizePx(): number {
  return minInputRef.value?.offsetHeight || 24;
}
function valueFromPointer(clientX: number): number {
  const rect = trackRef.value?.getBoundingClientRect();
  if (!rect || rect.width <= 0) return props.min;
  const ts = thumbSizePx();
  const p = (clientX - rect.left - ts / 2) / Math.max(rect.width - ts, 1);
  const clamped = Math.min(1, Math.max(0, p));
  return clampSnap(
    props.min + clamped * (props.max - props.min),
    props.min,
    props.max,
    props.step,
  );
}
function jumpWith(idx: 0 | 1, v: number) {
  topThumb.value = idx;
  const el = idx === 0 ? minInputRef.value : maxInputRef.value;
  if (el) {
    el.value = String(v);
    el.focus();
  }
  const [lo, hi] = currentPair();
  if (idx === 0) emit("update:modelValue", [v, Math.max(v, hi)]);
  else emit("update:modelValue", [Math.min(v, lo), v]);
}
function onTrackPointerDown(event: PointerEvent) {
  if (!props.dual || props.disabled) return;
  if (event.target instanceof HTMLInputElement) return;
  const v = valueFromPointer(event.clientX);
  const idx: 0 | 1 =
    Math.abs(loValue.value - v) <= Math.abs(hiValue.value - v) ? 0 : 1;
  jumpWith(idx, v);
}
function jumpToTick(i: number) {
  if (props.disabled) return;
  const v = clampSnap(
    props.min + i * props.step,
    props.min,
    props.max,
    props.step,
  );
  if (!props.dual) {
    emit("update:modelValue", v);
    return;
  }
  const idx: 0 | 1 =
    Math.abs(loValue.value - v) <= Math.abs(hiValue.value - v) ? 0 : 1;
  jumpWith(idx, v);
}
</script>
<style scoped>
.range-slider--ticks {
  padding-bottom: 1.75rem;
}
.rs-input {
  vertical-align: middle;
}
.rs-dual {
  pointer-events: none;
}
.rs-dual::-webkit-slider-thumb {
  pointer-events: auto;
}
.rs-dual::-moz-range-thumb {
  pointer-events: auto;
}
.rs-dual + .rs-dual {
  position: absolute;
  inset: 0;
}
.rs-dots {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.rs-dot {
  position: absolute;
  top: 50%;
  width: 4px;
  height: 4px;
  border-radius: 9999px;
  background-color: currentColor;
  opacity: 0.55;
  transform: translate(-50%, -50%);
}
.rs-segment {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  border-radius: var(--radius-selector, 0.5rem);
  pointer-events: none;
}
.rs-labels {
  position: absolute;
  left: 0;
  right: 0;
  top: 100%;
  height: 1.25rem;
  margin-top: 2px;
  pointer-events: none;
}
.rs-label {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  max-width: 6rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  line-height: 1.25rem;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
}
.rs-label:disabled {
  pointer-events: none;
  opacity: 0.4;
}
.rs-tooltip {
  position: absolute;
  top: calc(100% + 2px);
  z-index: 40;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.15s ease;
}
.range-slider:hover .rs-tooltip,
.range-slider:focus-within .rs-tooltip {
  opacity: 1;
}
</style>
