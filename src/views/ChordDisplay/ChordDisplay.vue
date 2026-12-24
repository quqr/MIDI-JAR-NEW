<template>
  <div
    id="chordDisplay"
    class="relative h-full w-full grid grid-rows-[2fr_1fr]"
  >
    <div
      class="bg-base-100 grid grid-cols-1 lg:grid-cols-2"
      :class="displayNotation ? '' : 'lg:grid-cols-1'"
    >
      <div
        v-if="displayNotation"
        class="flex flex-col items-center justify-center"
      >
        <Notation
          id="notation"
          class="items-center justify-center"
          :midiNotes="midiNotes"
          :keySignature="keySignature"
          :staffClef="staffClef"
          :staffTranspose="staffTranspose"
          :display="notationDisplay"
          :layout="notationLayout"
          :style="notationStyle"
        />
      </div>

      <div class="flex flex-col">
        <div
          v-if="displayChord"
          id="chord"
          class="flex flex-col flex-1 items-center justify-center text-center"
        >
          <div
            :key="chords[0]?.name ?? ''"
            class="flex flex-col items-center justify-center"
          >
            <ChordNameLink
              :chord="chords[0]"
              class="items-center justify-center"
              :notation="chordNotation"
              :highlightAlterations="highlightAlterations"
              size="6xl"
            />
          </div>
        </div>

        <div
          v-if="primaryChord"
          class="flex flex-wrap items-center justify-center gap-2 pb-2"
          role="group"
          :aria-label="t('chordDisplay.chordActions')"
        >
          <RouterLink
            :to="chordDetailPath"
            class="btn btn-sm btn-outline gap-1"
            data-testid="chord-view-detail"
          >
            <Icon name="dictionary" :size="14" aria-hidden="true" />
            {{ t("chordDisplay.viewDetail") }}
          </RouterLink>
          <RouterLink
            v-if="practiceSupported"
            :to="practiceLink"
            class="btn btn-sm btn-primary gap-1"
            data-testid="chord-practice"
          >
            <Icon name="play" :size="14" aria-hidden="true" />
            {{ t("chordDisplay.practiceChord") }}
          </RouterLink>
          <button
            v-else
            type="button"
            class="btn btn-sm btn-primary gap-1"
            disabled
            :title="t('chordDisplay.practiceUnsupported')"
            data-testid="chord-practice"
          >
            <Icon name="play" :size="14" aria-hidden="true" />
            {{ t("chordDisplay.practiceChord") }}
          </button>
        </div>

        <div
          v-if="displayName"
          id="name"
          class="flex-shrink-0 w-full flex items-center justify-center text-center text-base font-semibold"
        >
          {{ translatedChordName }}
        </div>

        <div
          v-if="displayIntervals"
          id="intervals"
          class="flex-shrink-0 w-full px-3 sm:px-4 md:px-6 pb-3 sm:pb-4 md:pb-6 pt-2"
        >
          <ChordIntervals
            :intervals="chords[0]?.intervals ?? []"
            :pitchClasses="pitchClasses"
            :tonic="chords[0]?.tonic"
          />
        </div>
      </div>

      <div
        class="absolute top-2 right-2 sm:top-3 sm:right-3 md:top-4 md:right-4 z-sticky flex flex-col gap-2 items-end"
      >
        <div
          v-if="displayAltChords && chords.length > 1"
          class="bg-base-100/80 backdrop-blur-xl rounded-btn p-2 sm:p-3"
          role="complementary"
          :aria-label="t('chordDisplay.altChords')"
        >
          <p class="mb-2 text-xs font-medium text-base-content/70">
            {{ t("chordDisplay.altChords") }}
          </p>
          <div
            class="flex flex-wrap gap-1.5 justify-end max-w-[180px] sm:max-w-[200px]"
          >
            <template v-for="(chord, index) in chords" :key="index">
              <button
                v-if="index > 0"
                type="button"
                class="btn btn-ghost btn-sm rounded-full"
              >
                <ChordNameLink
                  :chord="chord"
                  class="items-center justify-center"
                  :notation="chordNotation"
                  :highlightAlterations="highlightAlterations"
                />
              </button>
            </template>
          </div>
        </div>

        <div
          class="bg-base-100/80 backdrop-blur-xl rounded-btn px-3 py-2 flex items-center gap-2"
          role="group"
          :aria-label="t('chordDisplay.sound')"
        >
          <svg
            class="w-4 h-4 text-base-content"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <path
              v-if="soundEnabled"
              d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"
            />
          </svg>
          <span class="text-xs text-base-content font-medium">{{
            t("chordDisplay.sound")
          }}</span>
          <input
            type="checkbox"
            class="toggle toggle-sm"
            :checked="soundEnabled"
            @change="toggleSoundEnabled"
            :aria-label="
              soundEnabled
                ? t('chordDisplay.soundOn')
                : t('chordDisplay.soundOff')
            "
          />
        </div>
        <SettingsButton
          :aria-label="t('chordDisplay.openSettings')"
          @click="settingsOpen = true"
        />
      </div>
    </div>

    <div v-if="displayKeyboard" class="bg-base-100 w-full h-full">
      <PianoKeyboard
        id="keyboard"
        class="w-full h-full"
        :sustained="sustainedMidiNotes"
        :played="combinedPlayedMidi"
        :midi="midiNotes"
        :chord="chords[0] ?? undefined"
        :keyboard="keyboard"
        :clickable="true"
        :sustain-mode="false"
        @note-click="onNoteClick"
      />
    </div>
    <SettingsDrawer v-model="settingsOpen" :title="t('chordDisplay.settings')">
      <ChordDisplayModuleSettings :module-id="moduleId" />
    </SettingsDrawer>
  </div>
</template>
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { RouterLink } from "vue-router";
import Icon from "@/components/Icon/Icon.vue";
import { PianoKeyboard } from "@/components/PianoKeyboard";
import { Notation } from "@/components/Notation/";
import { ChordNameLink } from "@/components/ChordNameLink/";
import { ChordIntervals } from "@/components/ChordIntervals/";
import { SettingsButton } from "@/components/SettingsButton/";
import { SettingsDrawer } from "@/components/SettingsDrawer/";
import { useNotes } from "@/composables/";
import { useSettingsStore } from "@/stores";
import { useVstStore } from "@/stores/vst";
import { useVstAudio } from "@/composables/useVstAudio";
import {
  mergeDisplayConfig,
  mergeLayoutConfig,
  mergeStyleConfig,
} from "@/components/Notation/utils";
import { defaultChordDisplaySettings } from "@/types";
import ChordDisplayModuleSettings from "@/views/Settings/ChordDisplaySettings/ChordDisplayModuleSettings.vue";
import { createKeyboardSettingsFromPiano } from "@/utils/pianoUtils";
import type { StaffClef } from "@/components/Notation/types";
import { isSingleChordPracticeSupported } from "@/utils/chordQuiz/singleChord";
const { t } = useI18n();
const settingsOpen = ref(false);
const vstStore = useVstStore();
const vstAudio = useVstAudio();
const props = defineProps<{
  moduleId: string;
}>();
const settingsStore = useSettingsStore();
const moduleSettings = computed(() => {
  return (
    settingsStore.settings.chordDisplay.find(
      (m) => m.id === props.moduleId,
    ) ?? { ...defaultChordDisplaySettings, id: props.moduleId }
  );
});
const staffClef = computed<StaffClef>(
  () => settingsStore.settings.notation.staffClef,
);
const staffTranspose = computed(
  () => settingsStore.settings.notation.staffTranspose,
);
const notationDisplay = computed(() =>
  mergeDisplayConfig(settingsStore.settings.notation.display),
);
const notationLayout = computed(() =>
  mergeLayoutConfig(settingsStore.settings.notation.layout),
);
const notationStyle = computed(() =>
  mergeStyleConfig(settingsStore.settings.notation.style),
);
const {
  midiNotes,
  pitchClasses,
  sustainedMidiNotes,
  playedMidiNotes,
  clickedMidiNotes,
  chords,
  keySignature,
  toggleNote,
  clearClickedNotes,
} = useNotes({
  accidentals: () => settingsStore.settings.notation.accidentals,
  key: () => settingsStore.settings.notation.key,
  midiChannel: 0,
  useSustain: moduleSettings.value?.useSustain ?? true,
  detectOnRelease: moduleSettings.value?.detectOnRelease ?? true,
  disabledChords: settingsStore.settings.chordDictionary.disabled,
  namespace: `chord-display/${props.moduleId}`,
});
const primaryChord = computed(() => chords.value[0] ?? null);
const chordDetailPath = computed(() => {
  const chord = primaryChord.value;
  if (!chord) return "/chord-dictionary";
  return `/chord-dictionary/${encodeURIComponent(chord.tonic + chord.aliases[0])}`;
});
const practiceSupported = computed(
  () =>
    !!primaryChord.value &&
    isSingleChordPracticeSupported(primaryChord.value.symbol),
);
const practiceLink = computed(() => ({
  path: "/chord-quiz",
  query: { chord: primaryChord.value?.symbol ?? "" },
}));
function onNoteClick(midi: number) {
  const wasOn = clickedMidiNotes.value.includes(midi);
  toggleNote(midi);
  if (vstStore.soundEnabled && vstStore.canSound) {
    if (!wasOn) {
      vstAudio.noteOn(midi, 100);
    } else {
      vstAudio.noteOff(midi);
    }
  }
}
const combinedPlayedMidi = computed(() => [
  ...playedMidiNotes.value,
  ...clickedMidiNotes.value,
]);
watch(
  () => props.moduleId,
  () => clearClickedNotes(),
);
const chordNotation = computed(
  () => moduleSettings.value?.chordNotation ?? "preferred",
);
const highlightAlterations = computed(
  () => moduleSettings.value?.highlightAlterations ?? false,
);
const displayKeyboard = computed(
  () => moduleSettings.value?.displayKeyboard ?? true,
);
const displayChord = computed(() => moduleSettings.value?.displayChord ?? true);
const displayName = computed(() => moduleSettings.value?.displayName ?? false);
const displayNotation = computed(
  () => moduleSettings.value?.displayNotation ?? false,
);
const displayAltChords = computed(
  () => moduleSettings.value?.displayAltChords ?? true,
);
const displayIntervals = computed(
  () => moduleSettings.value?.displayIntervals ?? true,
);
const keyboard = computed(
  () =>
    moduleSettings.value?.keyboard ??
    createKeyboardSettingsFromPiano(settingsStore.settings.piano),
);
const soundEnabled = computed(() => vstStore.soundEnabled);
function toggleSoundEnabled() {
  vstStore.soundEnabled = !vstStore.soundEnabled;
}
const translatedChordName = computed(() => {
  const name = chords.value[0]?.name;
  if (!name) return "";
  const spaceIdx = name.indexOf(" ");
  if (spaceIdx === -1) return name;
  const tonic = name.slice(0, spaceIdx);
  const quality = name.slice(spaceIdx + 1);
  const qualityKey = quality.replace(/[\s-]/g, "_");
  const translated = t(`chordDisplay.chordQualities.${qualityKey}`);
  if (
    translated === qualityKey ||
    translated.startsWith("chordDisplay.chordQualities.")
  ) {
    return name;
  }
  return `${tonic} ${translated}`;
});
</script>
