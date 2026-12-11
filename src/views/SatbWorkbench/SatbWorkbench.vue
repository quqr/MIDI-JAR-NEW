<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { createId, VOICE_ORDER, type VoiceId } from "@/domain/satb/model/ids";
import { formatPitchClass, spellMidi } from "@/domain/satb/model/pitch";
import { getVoiceTrack, type NoteEvent } from "@/domain/satb/model/session";
import { keyAtTick } from "@/domain/satb/model/time";
import i18n from "@/locales/i18n";
import satbZh from "@/locales/satb.zh.json";
import satbEn from "@/locales/satb.en.json";
import { useSatbSessionStore } from "@/stores/satbSession";
import { readRollPalette, type RollPalette } from "@/features/satb/roll/theme";
import RollCanvas from "@/features/satb/roll/RollCanvas.vue";

// 规则与面板文案只在工作台需要，随路由 chunk 合并进 i18n，避免拖进首屏。
i18n.global.mergeLocaleMessage("zh", { satb: satbZh });
i18n.global.mergeLocaleMessage("en", { satb: satbEn });

const { t } = useI18n();
const store = useSatbSessionStore();

const activeVoice = ref<VoiceId>("soprano");
const pixelsPerBeat = ref(90);
const selectedIds = ref<string[]>([]);
const palette = ref<RollPalette>(readRollPalette());
const themeVersion = ref(0);

const session = computed(() => store.session);
const activeTrackId = computed(() => activeVoice.value);

const keyLabel = computed(() => {
  const event = session.value.keyEvents[0];
  if (!event) return "—";
  const suffix = event.mode === "minor" ? "m" : "";
  return `${formatPitchClass(event.tonic)}${suffix}`;
});

const meterLabel = computed(() => {
  const meter = session.value.meterEvents[0];
  return meter ? `${meter.numerator}/${meter.denominator}` : "—";
});

const bpm = computed(() => session.value.tempoEvents[0]?.bpm ?? 72);
const errorText = computed(() =>
  store.lastError ? t(store.lastError.messageKey) : "",
);

const selectedCount = computed(() => selectedIds.value.length);

function dispatchNoteAdd(payload: {
  trackId: string;
  startTick: number;
  midi: number;
  durationTicks: number;
}) {
  const key = keyAtTick(session.value.keyEvents, payload.startTick);
  const note: NoteEvent = {
    id: createId("note"),
    startTick: payload.startTick,
    durationTicks: payload.durationTicks,
    pitch: spellMidi(payload.midi, key),
    velocity: 90,
    locked: false,
    spellingSource: "manual",
  };
  if (store.dispatch({ type: "note.add", trackId: payload.trackId, note }))
    selectedIds.value = [note.id];
}

function onMoveNotes(payload: {
  noteIds: string[];
  deltaTicks: number;
  deltaMidi: number;
}) {
  store.dispatch({
    type: "note.move",
    noteIds: payload.noteIds,
    deltaTicks: payload.deltaTicks,
    deltaMidi: payload.deltaMidi,
  });
}

function onDeleteNote(payload: { noteId: string }) {
  if (store.dispatch({ type: "note.delete", noteIds: [payload.noteId] }))
    selectedIds.value = selectedIds.value.filter((id) => id !== payload.noteId);
}

function undo() {
  store.undo();
  selectedIds.value = [];
}

function redo() {
  store.redo();
  selectedIds.value = [];
}

function zoom(direction: 1 | -1) {
  const next = pixelsPerBeat.value + direction * 20;
  pixelsPerBeat.value = Math.max(40, Math.min(240, next));
}

function setBpm(event: Event) {
  const value = Number((event.target as HTMLInputElement).value);
  store.dispatch({ type: "timeline.tempo", tick: 0, bpm: value });
}

function setMeter(event: Event) {
  const [numerator, denominator] = (event.target as HTMLSelectElement).value
    .split("/")
    .map(Number);
  store.dispatch({
    type: "timeline.meter",
    tick: 0,
    numerator,
    denominator: denominator as 2 | 4 | 8 | 16,
  });
}

function deleteSelection() {
  if (selectedIds.value.length === 0) return;
  if (store.dispatch({ type: "note.delete", noteIds: [...selectedIds.value] }))
    selectedIds.value = [];
}

function resetSession() {
  store.resetSession();
  selectedIds.value = [];
}

function voiceNoteCount(voice: VoiceId) {
  return getVoiceTrack(session.value, voice)?.notes.length ?? 0;
}

let observer: MutationObserver | null = null;
onMounted(() => {
  observer = new MutationObserver(() => {
    palette.value = readRollPalette();
    themeVersion.value += 1;
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "class"],
  });
  window.addEventListener("keydown", onKeydown);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  window.removeEventListener("keydown", onKeydown);
});

function onKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null;
  if (target && ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName))
    return;
  const modifier = event.ctrlKey || event.metaKey;
  if (modifier && event.key.toLowerCase() === "z") {
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
    return;
  }
  if (event.key === "Delete" || event.key === "Backspace") {
    event.preventDefault();
    deleteSelection();
  }
}
</script>

<template>
  <div class="satb-workbench flex h-full flex-col overflow-hidden">
    <header
      class="flex flex-wrap items-center gap-2 border-b border-base-300 bg-base-200/60 px-3 py-2"
    >
      <div class="mr-2 flex flex-col">
        <h1 class="text-sm font-medium">{{ t("satb.title") }}</h1>
        <p class="text-xs opacity-60">{{ t("satb.subtitle") }}</p>
      </div>

      <div class="join">
        <button
          v-for="voice in VOICE_ORDER"
          :key="voice"
          class="btn btn-xs join-item"
          :class="activeVoice === voice ? 'btn-primary' : 'btn-ghost'"
          :title="t(`satb.voice.${voice}`)"
          @click="activeVoice = voice"
        >
          {{ voice.charAt(0).toUpperCase() }}
          <span class="ml-1 opacity-60">{{ voiceNoteCount(voice) }}</span>
        </button>
      </div>

      <div class="join ml-2">
        <button
          class="btn btn-xs join-item"
          :disabled="!store.canUndo"
          @click="undo"
        >
          {{ t("satb.toolbar.undo") }}
        </button>
        <button
          class="btn btn-xs join-item"
          :disabled="!store.canRedo"
          @click="redo"
        >
          {{ t("satb.toolbar.redo") }}
        </button>
        <button
          class="btn btn-xs join-item"
          :disabled="selectedCount === 0"
          @click="deleteSelection"
        >
          Del
        </button>
      </div>

      <div class="join ml-auto">
        <button class="btn btn-xs join-item" @click="zoom(-1)">−</button>
        <button class="btn btn-xs join-item" @click="zoom(1)">＋</button>
      </div>

      <label class="flex items-center gap-1 text-xs">
        BPM
        <input
          class="input input-xs w-16"
          type="number"
          min="20"
          max="400"
          :value="bpm"
          @change="setBpm"
        />
      </label>

      <label class="flex items-center gap-1 text-xs">
        {{ meterLabel }}
        <select class="select select-xs" :value="meterLabel" @change="setMeter">
          <option
            v-for="value in ['4/4', '3/4', '2/4', '6/8', '3/8']"
            :key="value"
            :value="value"
          >
            {{ value }}
          </option>
        </select>
      </label>

      <span class="badge badge-ghost badge-sm">{{ keyLabel }}</span>
      <button class="btn btn-xs" @click="resetSession">
        {{ t("satb.toolbar.reset") }}
      </button>
    </header>

    <div
      v-if="errorText"
      class="flex items-center gap-2 bg-error/15 px-3 py-1 text-xs"
    >
      <span class="text-error">{{ errorText }}</span>
      <button class="btn btn-ghost btn-xs" @click="store.clearError()">
        ×
      </button>
    </div>

    <div class="flex min-h-0 flex-1">
      <div class="min-w-0 flex-1 overflow-auto">
        <RollCanvas
          :session="session"
          :active-track-id="activeTrackId"
          :pixels-per-beat="pixelsPerBeat"
          :selected-ids="selectedIds"
          :playhead-tick="-1"
          :theme-version="themeVersion"
          @add-note="dispatchNoteAdd"
          @move-notes="onMoveNotes"
          @delete-note="onDeleteNote"
          @update:selected-ids="selectedIds = $event"
        />
      </div>
      <aside class="w-64 shrink-0 border-l border-base-300 p-2 text-xs">
        <h2 class="mb-1 font-medium">{{ t("satb.panel.diagnostics") }}</h2>
        <p class="opacity-60">{{ t("satb.panel.noDiagnostics") }}</p>
        <p class="mt-2 opacity-40">{{ t("satb.roll.emptyHint") }}</p>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.satb-workbench {
  --satb-piano-width: 58px;
}
</style>
