<template>
  <details
    v-if="song"
    class="collapse collapse-arrow bg-base-200"
    @toggle="onToggle"
  >
    <summary class="collapse-title text-sm min-h-0 py-2">
      {{ t("chordSheet.textSync") }}
    </summary>
    <div class="collapse-content text-sm">
      <textarea
        v-model="text"
        class="textarea textarea-sm h-24 w-full font-mono"
        :aria-label="t('chordSheet.textSync')"
      ></textarea>
      <span v-if="error" class="text-error text-xs">{{ error }}</span>
      <div class="mt-1 flex flex-wrap items-center gap-1.5">
        <button class="btn btn-sm btn-primary" @click="apply">
          {{ t("chordSheet.apply") }}
        </button>
        <div class="join">
          <button
            v-for="mode in EXPORT_MODES"
            :key="mode"
            class="btn btn-sm join-item"
            :class="{ 'btn-primary': exportMode === mode }"
            @click="exportMode = mode"
          >
            {{ t(`chordSheet.${mode}`) }}
          </button>
        </div>
        <button class="btn btn-sm" @click="copyOut">
          <Icon name="copy" :size="14" />
          {{ copied ? t("chordSheet.copied") : t("chordSheet.copy") }}
        </button>
      </div>
    </div>
  </details>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import Icon from "@/components/Icon/Icon.vue";
import { decodeIrealb, encodeIrealb } from "../codec/irealb";
import { serializeProgression } from "../codec/progression";
import type { ChordSheetSong } from "../domain/types";
import { useChordSheetStore } from "../stores/chordSheet";

const { t } = useI18n();
const store = useChordSheetStore();

defineProps<{ song: ChordSheetSong }>();

const EXPORT_MODES = ["plain", "obfuscated", "url"] as const;
type ExportMode = (typeof EXPORT_MODES)[number];

const text = ref("");
const error = ref("");
const exportMode = ref<ExportMode>("url");
const copied = ref(false);

function fill(): void {
  const song = store.currentSong;
  if (song) text.value = encodeIrealb([song]);
}

function onToggle(event: Event): void {
  if ((event.target as HTMLDetailsElement).open) {
    error.value = "";
    fill();
  }
}

function apply(): void {
  error.value = "";
  try {
    const decoded = decodeIrealb(text.value);
    const song = store.currentSongId;
    if (song) {
      const source = decoded[0];
      store.updateSong(song, {
        title: source.title,
        composer: source.composer,
        key: source.key,
        transpose: source.transpose,
        style: source.style,
        bpm: source.bpm,
        repeats: source.repeats,
        progression: source.progression,
      });
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

function exportText(): string {
  const song = store.currentSong;
  if (!song) return "";
  if (exportMode.value === "plain")
    return serializeProgression(song.progression);
  return encodeIrealb([song], {
    obfuscated: exportMode.value === "obfuscated",
  });
}

async function copyOut(): Promise<void> {
  try {
    await navigator.clipboard.writeText(exportText());
    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, 1500);
  } catch (e) {
    error.value = String(e);
  }
}
</script>
