<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { animate, createTimeline, stagger } from "animejs";
import { Icon } from "@/components/Icon";
import { usePitchDetector } from "./composables/usePitchDetector";
import { centsOff, midiToNoteName } from "./utils/pitchMath";
import { A4_DEFAULT } from "./types";
import PitchIndicator from "./components/PitchIndicator.vue";
import PitchInfoPanel from "./components/PitchInfoPanel.vue";
import ReferenceToneControls from "./components/ReferenceToneControls.vue";
import InputStatus from "./components/InputStatus.vue";
import AudioMeter from "./components/AudioMeter.vue";
const a4Frequency = ref<number>(A4_DEFAULT);
const detector = usePitchDetector();
const isListening = computed(() => detector.status.value === "listening");
const display = computed(() => {
  const r = detector.reading.value;
  if (!r) return null;
  return {
    name: midiToNoteName(r.midi),
    freq: r.freq,
    cents: centsOff(r.freq, r.midi, a4Frequency.value),
  };
});
async function startDetection(): Promise<void> {
  await detector.start(() => a4Frequency.value);
}
function stopDetection(): void {
  detector.stop();
}
function toggleDetection(): void {
  if (isListening.value) stopDetection();
  else void startDetection();
}
const headerRef = ref<HTMLElement>();
const indicatorRef = ref<HTMLElement>();
const meterRef = ref<HTMLElement>();
const panelRef = ref<HTMLElement>();
const controlsRef = ref<HTMLElement>();
let introAnims: { revert: () => void }[] = [];
onMounted(() => {
  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  const sections = [
    headerRef.value,
    indicatorRef.value,
    meterRef.value,
    panelRef.value,
    controlsRef.value,
  ].filter((el): el is HTMLElement => !!el);
  if (prefersReducedMotion) {
    introAnims = sections.map((el) =>
      animate(el, { opacity: [0, 1], duration: 200 }),
    );
    return;
  }
  const tl = createTimeline({ defaults: { duration: 500, ease: "outExpo" } });
  tl.add(sections, {
    opacity: [0, 1],
    translateY: [-24, 0],
    delay: stagger(80),
  });
  introAnims = [tl];
});
onUnmounted(() => {
  for (const anim of introAnims) anim.revert();
  introAnims = [];
});
</script>
<template>
  <div class="h-full overflow-y-auto">
    <div
      class="w-full max-w-6xl mx-auto px-4 py-5 sm:px-6 flex flex-col gap-4 sm:gap-5"
    >
      
      <header ref="headerRef" class="flex flex-wrap items-center gap-3">
        <div
          class="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0"
        >
          <Icon name="tuner" :size="20" />
        </div>
        <div class="min-w-0">
          <h1 class="text-lg font-bold leading-tight">
            {{ $t("nav.tuner") }}
          </h1>
          <p class="text-xs text-base-content/50 mt-0.5">
            {{ $t("tuner.subtitle") }}
          </p>
        </div>
        <div class="ml-auto flex items-center gap-3">
          <InputStatus
            :status="detector.status.value"
            :error-key="detector.errorKey.value"
            @retry="startDetection"
          />
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :class="{ 'btn-outline': isListening }"
            :disabled="detector.status.value === 'starting'"
            @click="toggleDetection"
          >
            <Icon :name="isListening ? 'stop' : 'play'" :size="14" />
            {{ isListening ? $t("tuner.stop") : $t("tuner.start") }}
          </button>
        </div>
      </header>
      
      <div class="grid gap-4 lg:grid-cols-5">
        <section
          ref="indicatorRef"
          class="bg-base-200/40 rounded-2xl border border-base-content/5 p-4 sm:p-5 lg:col-span-3 flex flex-col justify-center"
        >
          <PitchIndicator
            :cents="display?.cents ?? null"
            :active="isListening"
          />
        </section>
        <section
          ref="meterRef"
          class="bg-base-200/40 rounded-2xl border border-base-content/5 p-4 sm:p-5 lg:col-span-2"
        >
          <AudioMeter
            :analyser="detector.analyserNode.value"
            :active="isListening"
          />
        </section>
      </div>
      
      <section ref="panelRef">
        <PitchInfoPanel
          :note-name="display?.name ?? null"
          :freq="display?.freq ?? null"
          :cents="display?.cents ?? null"
          :active="isListening"
        />
      </section>
      
      <section
        ref="controlsRef"
        class="bg-base-200/40 rounded-2xl border border-base-content/5 p-4 sm:p-5 flex flex-col gap-3"
      >
        <ReferenceToneControls
          :a4-frequency="a4Frequency"
          @update:a4-frequency="a4Frequency = $event"
        />
        <p class="text-xs text-base-content/50">
          {{ $t("tuner.hint") }}
        </p>
      </section>
    </div>
  </div>
</template>
