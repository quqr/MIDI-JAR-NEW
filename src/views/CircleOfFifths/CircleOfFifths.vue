<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { animate, stagger } from "animejs";
import { Icon } from "@/components/Icon";
import { useSettingsStore } from "@/stores";
import {
  buildCircleData,
  keyDisplayName,
  RELATION_ORDER,
  type AccidentalPreference,
  type RelationKind,
} from "./circleOfFifths";
import CircleWheel from "./components/CircleWheel.vue";
import KeyDetailPanel from "./components/KeyDetailPanel.vue";
import ProgressionTransposer from "./components/ProgressionTransposer.vue";
import { motionEnabled } from "./components/anim";
import { useCircleAudio } from "./useCircleAudio";
import { useCircleSelection } from "./composables/useCircleSelection";
const { t } = useI18n();
const settingsStore = useSettingsStore();
const circle = buildCircleData();
const accidentals = computed<AccidentalPreference>(
  () => settingsStore.settings.notation.accidentals,
);
const audio = useCircleAudio();
const {
  currentKey,
  selected,
  selectedTonic,
  relations,
  selectPosition,
  useAsCurrent,
  playingKey,
  sourceTonic,
  sourceMode,
  pinSource,
  clearSource,
} = useCircleSelection(circle, audio);
function playScale(tonic: string, mode: "major" | "minor"): void {
  audio.playScale(tonic, mode);
}
function playChord(symbol: string): void {
  audio.playChord(symbol);
}
const RELATION_DOT: Record<RelationKind, string> = {
  dominant: "bg-success",
  subdominant: "bg-info",
  relative: "bg-accent",
  parallel: "bg-warning",
};
const legendItems = computed(() =>
  RELATION_ORDER.map((kind) => ({
    kind,
    label: t(`circleOfFifths.relations.${kind}`),
    dot: RELATION_DOT[kind],
  })),
);
const headerRef = ref<HTMLElement>();
const wheelRef = ref<HTMLElement>();
const sideRef = ref<HTMLElement>();
let introAnimation: { revert: () => void } | null = null;
onMounted(() => {
  if (!motionEnabled()) return;
  const sections = [headerRef.value, wheelRef.value, sideRef.value].filter(
    (el): el is HTMLElement => !!el,
  );
  introAnimation = animate(sections, {
    opacity: [0, 1],
    translateY: [-16, 0],
    duration: 480,
    delay: stagger(90),
    ease: "outExpo",
  });
});
onUnmounted(() => {
  introAnimation?.revert();
  audio.stop();
});
</script>
<template>
  <div class="h-full overflow-y-auto">
    <div
      class="w-full max-w-7xl mx-auto px-4 py-5 sm:px-6 flex flex-col gap-4 sm:gap-5"
    >
      <header ref="headerRef" class="flex flex-wrap items-center gap-3">
        <div
          class="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0"
        >
          <Icon name="circle-of-fifths" :size="22" />
        </div>
        <div class="min-w-0">
          <h1 class="text-lg font-bold leading-tight">
            {{ t("nav.circleOfFifths") }}
          </h1>
          <p class="text-xs text-base-content/50 mt-0.5">
            {{ t("circleOfFifths.subtitle") }}
          </p>
        </div>

        <div class="ml-auto flex items-center gap-2">
          <span class="text-xs text-base-content/50 hidden sm:inline">
            {{ t("circleOfFifths.currentKey") }}
          </span>
          <span class="badge badge-sm badge-secondary">
            {{ keyDisplayName(settingsStore.settings.notation.key, "major") }}
          </span>
        </div>
      </header>
      <div
        class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-4 sm:gap-5 items-start"
      >
        <div ref="wheelRef" class="flex flex-col gap-4 min-w-0">
          <div
            class="bg-base-200/40 rounded-2xl border border-base-content/5 p-3 sm:p-5"
          >
            <CircleWheel
              :circle="circle"
              :selected="selected"
              :current-key="currentKey"
              :relations="relations"
              :playing-key="playingKey"
              :picking-target="sourceTonic !== null"
              @select="selectPosition($event.position, $event.mode)"
            />
          </div>
          <div class="card bg-base-100 border border-base-300">
            <div class="card-body p-3 gap-2">
              <h3
                class="text-xs font-semibold uppercase tracking-wide text-base-content/50"
              >
                {{ t("circleOfFifths.legend.title") }}
              </h3>
              <ul class="flex flex-wrap gap-x-4 gap-y-1.5">
                <li
                  v-for="item in legendItems"
                  :key="item.kind"
                  class="flex items-center gap-1.5 text-xs text-base-content/70"
                >
                  <span
                    class="w-2 h-2 rounded-full shrink-0"
                    :class="item.dot"
                  />
                  {{ item.label }}
                </li>
                <li
                  class="flex items-center gap-1.5 text-xs text-base-content/70"
                >
                  <span class="w-2 h-2 rounded-full shrink-0 bg-primary" />
                  {{ t("circleOfFifths.legend.selected") }}
                </li>
                <li
                  class="flex items-center gap-1.5 text-xs text-base-content/70"
                >
                  <span class="w-2 h-2 rounded-full shrink-0 bg-secondary" />
                  {{ t("circleOfFifths.legend.currentBadge") }}
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div
          ref="sideRef"
          class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-4 lg:max-h-[calc(100vh-9rem)] lg:overflow-y-auto lg:pr-1"
        >
          <KeyDetailPanel
            :circle="circle"
            :selected="selected"
            :relations="relations"
            :current-position="currentKey.position"
            :accidentals="accidentals"
            :playing-key="audio.playing.value"
            :scale-note-index="audio.scaleNoteIndex.value"
            :needs-instrument="audio.needsInstrument.value"
            @play-scale="playScale"
            @play-chord="playChord"
            @stop="audio.stop"
            @use-as-current="useAsCurrent"
            @select-position="selectPosition"
          />
          <ProgressionTransposer
            :source-tonic="sourceTonic"
            :source-mode="sourceMode"
            :target-tonic="selectedTonic"
            :target-mode="selected.mode"
            :accidentals="accidentals"
            @pin-source="pinSource"
            @clear-source="clearSource"
          />
        </div>
      </div>
    </div>
  </div>
</template>
