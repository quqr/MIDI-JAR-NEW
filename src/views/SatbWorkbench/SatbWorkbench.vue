<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { createId, VOICE_ORDER, type VoiceId } from "@/domain/satb/model/ids";
import { formatPitchClass, spellMidi } from "@/domain/satb/model/pitch";
import { getVoiceTrack, type NoteEvent } from "@/domain/satb/model/session";
import { keyAtTick } from "@/domain/satb/model/time";
import i18n from "@/locales/i18n";
import satbZh from "@/locales/satb.zh.json";
import satbEn from "@/locales/satb.en.json";
import { importSatbV3 } from "@/domain/satb/import/satbV3";
import { runHarmonyRules } from "@/domain/satb/harmony/runtime/run";
import { CATALOG_SIZE } from "@/domain/satb/harmony/catalog";
import { useSatbSessionStore } from "@/stores/satbSession";
import { useSatbRuleProfileStore } from "@/stores/satbRuleProfile";
import {
  buildSnapshot,
  parseSnapshot,
  serializeSnapshot,
} from "@/features/satb/session/snapshot";
import { midiToSession, sessionToMidi } from "@/features/satb/session/midi";
import DiagnosticsPanel from "@/features/satb/panels/DiagnosticsPanel.vue";
import ImportNotice from "@/features/satb/panels/ImportNotice.vue";
import RuleSettingsPanel from "@/features/satb/panels/RuleSettingsPanel.vue";
import { readRollPalette, type RollPalette } from "@/features/satb/roll/theme";
import RollCanvas from "@/features/satb/roll/RollCanvas.vue";

// 规则与面板文案只在工作台需要，随路由 chunk 合并进 i18n，避免拖进首屏。
i18n.global.mergeLocaleMessage("zh", { satb: satbZh });
i18n.global.mergeLocaleMessage("en", { satb: satbEn });

const { t } = useI18n();
const store = useSatbSessionStore();
const profileStore = useSatbRuleProfileStore();

const activeVoice = ref<VoiceId>("soprano");
const pixelsPerBeat = ref(90);
const selectedIds = ref<string[]>([]);
const palette = ref<RollPalette>(readRollPalette());
const themeVersion = ref(0);
const panelTab = ref<"diagnostics" | "rules">("diagnostics");
const notice = ref("");
/** 最近一次导入被丢弃的字段/音符；数量在提示条上，明细可展开。 */
const importWarnings = ref<{ code: string; path: string }[]>([]);
const revision = ref(0);

watch(
  () => store.session,
  () => {
    revision.value += 1;
  },
  { flush: "sync" },
);

const runResult = computed(() =>
  runHarmonyRules({
    session: store.session,
    profile: profileStore.profile,
    revision: revision.value,
  }),
);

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

function download(
  name: string,
  payload: string | Uint8Array,
  type = "application/json",
) {
  const blob = new Blob([payload as BlobPart], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

function exportSnapshot() {
  const snapshot = buildSnapshot(store.session, profileStore.profile);
  download("satb-snapshot.json", serializeSnapshot(snapshot));
  importWarnings.value = [];
  notice.value = t("satb.toolbar.exportSnapshot");
}

function exportMidi() {
  download("satb.mid", sessionToMidi(store.session), "audio/midi");
  importWarnings.value = [];
  notice.value = t("satb.toolbar.exportMidi");
}

async function onMidiFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const { session, warnings } = midiToSession(await file.arrayBuffer(), {
      title: file.name.replace(/\.midi?$/i, ""),
    });
    store.replaceSession(session);
    selectedIds.value = [];
    importWarnings.value = warnings.map((warning) => ({
      code: warning.code,
      path: warning.track,
    }));
    notice.value =
      warnings.length > 0
        ? t("satb.import.midiWarnings", { count: warnings.length })
        : "";
  } catch {
    notice.value = t("satb.import.error.midi");
  }
}

async function onSnapshotFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  const result = parseSnapshot(await file.text());
  if (!result.ok) {
    notice.value = t(`satb.snapshot.error.${result.error.reason}`);
    return;
  }
  store.replaceSession(result.snapshot.session);
  profileStore.replaceProfile(result.snapshot.ruleProfile);
  selectedIds.value = [];
  notice.value = "";
}

async function onSatbFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    notice.value = t("satb.snapshot.error.json");
    return;
  }
  const result = importSatbV3(parsed);
  if (!result.ok) {
    notice.value = t(`satb.import.error.${result.error.code}`);
    return;
  }
  store.replaceSession(result.session);
  selectedIds.value = [];
  importWarnings.value = result.warnings.map((warning) => ({
    code: warning.code,
    path: warning.path,
  }));
  notice.value =
    result.warnings.length > 0
      ? t("satb.import.warnings", { count: result.warnings.length })
      : "";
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
      <label class="btn btn-xs">
        {{ t("satb.toolbar.import") }}
        <input
          type="file"
          accept="application/json,.satb"
          class="hidden"
          @change="onSatbFile"
        />
      </label>
      <label class="btn btn-xs">
        {{ t("satb.toolbar.importMidi") }}
        <input
          type="file"
          accept=".mid,.midi,audio/midi"
          class="hidden"
          @change="onMidiFile"
        />
      </label>
      <button class="btn btn-xs" @click="exportMidi">
        {{ t("satb.toolbar.exportMidi") }}
      </button>
      <button class="btn btn-xs" @click="exportSnapshot">
        {{ t("satb.toolbar.exportSnapshot") }}
      </button>
      <label class="btn btn-xs">
        {{ t("satb.toolbar.importSnapshot") }}
        <input
          type="file"
          accept="application/json"
          class="hidden"
          @change="onSnapshotFile"
        />
      </label>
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

    <ImportNotice
      :notice="notice"
      :warnings="importWarnings"
      @dismiss="
        notice = '';
        importWarnings = [];
      "
    />

    <div class="flex min-h-0 flex-1 flex-col lg:flex-row">
      <div class="min-h-0 min-w-0 flex-1">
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
      <aside
        class="flex min-h-0 shrink-0 flex-col border-t border-base-300 p-2 text-xs max-lg:max-h-[42%] lg:w-80 lg:border-l lg:border-t-0"
      >
        <div class="tabs tabs-boxed mb-2">
          <button
            class="tab tab-xs"
            :class="panelTab === 'diagnostics' ? 'tab-active' : ''"
            @click="panelTab = 'diagnostics'"
          >
            {{ t("satb.panel.diagnostics") }}
          </button>
          <button
            class="tab tab-xs"
            :class="panelTab === 'rules' ? 'tab-active' : ''"
            @click="panelTab = 'rules'"
          >
            {{ t("satb.profile.title") }}
          </button>
        </div>
        <DiagnosticsPanel
          v-if="panelTab === 'diagnostics'"
          :result="runResult"
          :catalog-size="CATALOG_SIZE"
          class="min-h-0 flex-1"
        />
        <RuleSettingsPanel v-else class="min-h-0 flex-1" />
      </aside>
    </div>
  </div>
</template>

<style scoped>
.satb-workbench {
  --satb-piano-width: 58px;
}
</style>
