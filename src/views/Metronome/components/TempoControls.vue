<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { animate } from "animejs";
import { Icon } from "@/components/Icon";
import RangeSlider from "@/components/common/RangeSlider.vue";
import type { RangeSliderValue } from "@/components/common/rangeSlider";
import { useTapTempo } from "../composables/useTapTempo";
import BeatVisualizer from "./BeatVisualizer.vue";
import {
  BPM_MAX,
  BPM_MIN,
  type AccentLevel,
  type MetronomeVisualState,
} from "../types";
const props = defineProps<{
  bpm: number;
  isPlaying: boolean;
  starting: boolean;
  getState: () => MetronomeVisualState | null;
  numerator: number;
  denominator: 2 | 4 | 8 | 16;
  slotsPerBeat: number;
  accents: AccentLevel[];
  countInText: string;
}>();
const emit = defineEmits<{
  "update:bpm": [value: number];
  toggle: [];
}>();
const { t } = useI18n();
const { beginHold, endHold, pulseActive, tappedBpm } = useTapTempo((bpm) =>
  emit("update:bpm", bpm),
);
const readoutRef = ref<HTMLElement>();
let readoutAnim: { revert: () => void } | null = null;
watch(
  () => props.bpm,
  async () => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    await nextTick();
    const el = readoutRef.value;
    if (!el) return;
    readoutAnim?.revert();
    readoutAnim = animate(el, {
      scale: [1, 1.06, 1],
      duration: 260,
      ease: "outQuad",
    });
  },
);
const editing = ref(false);
const draft = ref("");
const inputRef = ref<HTMLInputElement>();
async function beginEdit(): Promise<void> {
  draft.value = String(props.bpm);
  editing.value = true;
  await nextTick();
  inputRef.value?.focus();
  inputRef.value?.select();
}
function commitEdit(): void {
  if (!editing.value) return;
  const parsed = Number.parseInt(draft.value, 10);
  if (Number.isFinite(parsed)) {
    emit("update:bpm", Math.min(BPM_MAX, Math.max(BPM_MIN, parsed)));
  }
  editing.value = false;
}
function cancelEdit(): void {
  editing.value = false;
}
const tapHint = computed(() =>
  pulseActive.value
    ? t("metronome.tempo.tapPulse")
    : tappedBpm.value === null
      ? t("metronome.tempo.tapHint")
      : t("metronome.tempo.tapped", { bpm: tappedBpm.value }),
);
function onSlide(value: RangeSliderValue): void {
  emit("update:bpm", Number(Array.isArray(value) ? value[0] : value));
}
function step(delta: number): void {
  emit("update:bpm", Math.min(BPM_MAX, Math.max(BPM_MIN, props.bpm + delta)));
}
</script>
<template>
  <div class="flex flex-col items-center gap-4">
    <BeatVisualizer
      :get-state="getState"
      :numerator="numerator"
      :denominator="denominator"
      :slots-per-beat="slotsPerBeat"
      :accents="accents"
      :running="isPlaying"
      :count-in-text="countInText"
    >
      <button
        type="button"
        class="btn btn-lg btn-circle btn-primary shadow-lg transition-transform hover:scale-105 active:scale-95 mb-2"
        :class="{ 'btn-outline': isPlaying }"
        :disabled="starting"
        :aria-label="isPlaying ? $t('metronome.stop') : $t('metronome.start')"
        @click="emit('toggle')"
      >
        <Icon
          :name="isPlaying ? 'stop' : 'play'"
          :size="26"
          :class="{ 'ml-0.5': !isPlaying }"
        />
      </button>
      <button
        v-if="!editing"
        type="button"
        class="group flex flex-col items-center rounded-lg px-2 transition hover:bg-base-content/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        :aria-label="$t('metronome.tempo.bpmAria')"
        @click="beginEdit"
      >
        <span
          ref="readoutRef"
          class="inline-block text-6xl sm:text-7xl font-bold tabular-nums leading-none tracking-tight"
        >
          {{ bpm }}
        </span>
        <span
          class="mt-1 text-[10px] font-medium uppercase tracking-widest text-base-content/40 transition group-hover:text-base-content/60"
        >
          BPM
        </span>
      </button>
      <input
        v-else
        ref="inputRef"
        v-model="draft"
        type="text"
        inputmode="numeric"
        class="input input-bordered w-28 h-auto py-1 text-5xl font-bold tabular-nums"
        :aria-label="$t('metronome.tempo.bpmAria')"
        @blur="commitEdit"
        @keydown.enter.prevent="commitEdit"
        @keydown.esc.prevent="cancelEdit"
      />
    </BeatVisualizer>

    <div class="w-full max-w-md flex flex-col gap-2">
      <RangeSlider
        :model-value="bpm"
        :min="BPM_MIN"
        :max="BPM_MAX"
        :step="1"
        :aria-label="$t('metronome.tempo.bpmAria')"
        @update:model-value="onSlide"
      />
      <div class="flex items-center justify-center gap-2">
        <button
          type="button"
          class="btn btn-sm btn-circle btn-ghost min-h-11 h-11 w-11"
          :aria-label="$t('metronome.tempo.decrease')"
          @click="step(-1)"
        >
          <Icon name="minus" :size="16" />
        </button>
        <button
          type="button"
          class="btn btn-sm gap-1.5 select-none min-h-11"
          :class="pulseActive ? 'btn-primary' : 'btn-outline'"
          :aria-label="$t('metronome.tempo.tap')"
          @pointerdown.prevent="beginHold"
          @pointerup="endHold"
          @pointerleave="endHold"
          @pointercancel="endHold"
        >
          <Icon name="clock" :size="14" />
          {{ $t("metronome.tempo.tap") }}
        </button>
        <button
          type="button"
          class="btn btn-sm btn-circle btn-ghost min-h-11 h-11 w-11"
          :aria-label="$t('metronome.tempo.increase')"
          @click="step(1)"
        >
          <Icon name="plus" :size="16" />
        </button>
      </div>
      <span class="h-4 text-center text-[11px] text-base-content/40">
        {{ tapHint }}
      </span>
    </div>
  </div>
</template>
