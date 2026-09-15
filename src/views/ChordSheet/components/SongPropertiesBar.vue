<template>
  <div v-if="song" class="card bg-base-200 p-2">
    <div class="flex flex-wrap items-center gap-2 text-sm">
      <input
        class="input input-sm w-40"
        :placeholder="t('chordSheet.title')"
        :aria-label="t('chordSheet.title')"
        :value="song.title"
        @change="patch({ title: ($event.target as HTMLInputElement).value })"
      />
      <input
        class="input input-sm w-32"
        :placeholder="t('chordSheet.composer')"
        :aria-label="t('chordSheet.composer')"
        :value="song.composer"
        @change="patch({ composer: ($event.target as HTMLInputElement).value })"
      />
      <select
        class="select select-sm w-20"
        :aria-label="t('chordSheet.key')"
        :value="song.key"
        @change="patch({ key: ($event.target as HTMLSelectElement).value })"
      >
        <option v-for="k in KEYS" :key="k" :value="k">{{ k }}</option>
      </select>
      <select
        class="select select-sm w-20"
        :aria-label="t('chordSheet.timeSignature')"
        :value="currentTimeSignature"
        @change="
          store.setDefaultTimeSignature(
            ($event.target as HTMLSelectElement).value as TimeSignature,
          )
        "
      >
        <option v-for="ts in TIME_SIGNATURES" :key="ts" :value="ts">
          {{ ts }}
        </option>
      </select>
      <input
        class="input input-sm w-20"
        type="number"
        min="1"
        :placeholder="t('chordSheet.bpm')"
        :aria-label="t('chordSheet.bpm')"
        :value="song.bpm"
        @change="patchNumber('bpm', $event)"
      />
      <input
        class="input input-sm w-24"
        :placeholder="t('chordSheet.style')"
        :aria-label="t('chordSheet.style')"
        :value="song.style"
        @change="patch({ style: ($event.target as HTMLInputElement).value })"
      />
      <input
        class="input input-sm w-16"
        type="number"
        min="1"
        :placeholder="t('chordSheet.repeats')"
        :aria-label="t('chordSheet.repeats')"
        :value="song.repeats"
        @change="patchNumber('repeats', $event)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { TIME_SIGNATURES } from "../domain/types";
import type { ChordSheetSong, TimeSignature } from "../domain/types";
import { useChordSheetStore } from "../stores/chordSheet";

const { t } = useI18n();
const store = useChordSheetStore();

const props = defineProps<{ song: ChordSheetSong }>();

/** 12 大调 + 12 小调（irealb 记法：小调加 "-"）。 */
const KEYS = [
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "Gb",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
  "A-",
  "Bb-",
  "B-",
  "C-",
  "C#-",
  "D-",
  "Eb-",
  "E-",
  "F-",
  "F#-",
  "G-",
  "G#-",
] as const;

const currentTimeSignature = computed(
  () => props.song.progression[0]?.timeSignature ?? "T44",
);

function patch(p: Partial<ChordSheetSong>): void {
  store.updateSong(props.song.id, p);
}

function patchNumber(field: "bpm" | "repeats", event: Event): void {
  const value = Number.parseInt((event.target as HTMLInputElement).value, 10);
  if (Number.isFinite(value) && value >= 1) {
    patch({ [field]: value });
  }
}
</script>
