<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { animate, createTimeline, stagger } from "animejs";
import { Icon } from "@/components/Icon";
import { usePitchDetector } from "./composables/usePitchDetector";
import { useTunerStore } from "./stores/Tuner";
import { centsOff, isInTune, midiToNoteName } from "./utils/pitchMath";
import PitchIndicator from "./components/PitchIndicator.vue";
import ReferenceToneControls from "./components/ReferenceToneControls.vue";
import InputStatus from "./components/InputStatus.vue";
import AudioMeter from "./components/AudioMeter.vue";
const store = useTunerStore();
const detector = usePitchDetector();
const isListening = computed(() => detector.status.value === "listening");
const display = computed(() => {
  const r = detector.reading.value;
  if (!r) return null;
  return {
    name: midiToNoteName(r.midi),
    freq: r.freq,
    cents: centsOff(r.freq, r.midi, store.a4Frequency),
  };
});
const centsText = computed(() => {
  const cents = display.value?.cents;
  if (cents === null || cents === undefined) return "—";
  const rounded = Math.round(cents);
  return rounded > 0 ? `+${rounded} ¢` : `${rounded} ¢`;
});
const centsClass = computed(() => {
  const cents = display.value?.cents;
  if (!isListening.value || cents === null || cents === undefined)
    return "text-base-content/40";
  const quality = isInTune(cents);
  if (quality.exact) return "text-success";
  if (quality.near) return "text-warning";
  return "text-base-content";
});
async function startDetection(): Promise<void> {
  await detector.start(() => store.a4Frequency);
}
function stopDetection(): void {
  detector.stop();
}
function toggleDetection(): void {
  if (isListening.value) stopDetection();
  else void startDetection();
}
const heroRef = ref<HTMLElement>();
const controlsRef = ref<HTMLElement>();
const footerRef = ref<HTMLElement>();
let introAnims: { revert: () => void }[] = [];
onMounted(() => {
  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  const sections = [heroRef.value, controlsRef.value, footerRef.value].filter(
    (el): el is HTMLElement => !!el,
  );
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
      <section
        ref="heroRef"
        class="bg-base-200/40 rounded-2xl border border-base-content/5 p-4 sm:p-6 flex flex-col gap-4"
      >
        <div class="flex flex-wrap items-center gap-3">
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
          <div class="ml-auto flex flex-wrap items-center gap-3">
            <InputStatus
              :status="detector.status.value"
              :error-key="detector.errorKey.value"
              @retry="startDetection"
            />
            <button
              type="button"
              class="btn btn-primary btn-sm min-h-11"
              :class="{ 'btn-outline': isListening }"
              :disabled="detector.status.value === 'starting'"
              @click="toggleDetection"
            >
              <Icon :name="isListening ? 'stop' : 'play'" :size="14" />
              {{ isListening ? $t("tuner.stop") : $t("tuner.start") }}
            </button>
          </div>
        </div>

        <!-- 大舞台：音名 + 频率 + 音分 -->
        <div class="flex flex-col items-center gap-1 py-2">
          <span
            class="text-6xl sm:text-7xl lg:text-8xl font-bold tabular-nums leading-none tracking-tight"
            :class="isListening ? 'text-base-content' : 'text-base-content/40'"
          >
            {{ isListening && display ? display.name : "—" }}
          </span>
          <span
            class="font-mono text-sm sm:text-base tabular-nums text-base-content/60"
          >
            {{
              isListening && display
                ? `${display.freq.toFixed(1)} Hz`
                : "— Hz"
            }}
          </span>
          <span
            class="font-mono text-2xl sm:text-3xl font-bold tabular-nums mt-1"
            :class="centsClass"
          >
            {{ centsText }}
          </span>
        </div>

        <PitchIndicator
          :cents="display?.cents ?? null"
          :active="isListening"
        />

        <AudioMeter
          :analyser="detector.analyserNode.value"
          :active="isListening"
        />
      </section>

      <section
        ref="controlsRef"
        class="bg-base-200/40 rounded-2xl border border-base-content/5 p-4 sm:p-5 flex flex-col gap-3"
      >
        <ReferenceToneControls
          :a4-frequency="store.a4Frequency"
          @update:a4-frequency="store.a4Frequency = $event"
        />
      </section>

      <footer ref="footerRef" class="text-xs text-base-content/50 text-center">
        {{ $t("tuner.hint") }}
      </footer>
    </div>
  </div>
</template>
