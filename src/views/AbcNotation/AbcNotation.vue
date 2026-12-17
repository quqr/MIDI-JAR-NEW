<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { PianoKeyboard } from "@/components/PianoKeyboard";
import { useFilePicker } from "@/composables/useFilePicker";
import type { KeyboardSettings } from "@/types/settings";
import { Icon } from "@/components/Icon";
import { extractNotes, exportMidiBytes, toArrayBuffer } from "./abcjsAdapter";
import { countTunes, isLikelyTune, normalizeSource } from "./abcSource";
import { midiToNoteName } from "@/helpers/note";
import {
  MAX_ABC_LENGTH,
  ACCEPT_ABC,
  DEFAULT_ABC,
  RENDER_DEBOUNCE_MS,
} from "./constants";
import type { AbcParseResult } from "./types";
import { useAbcPlayer } from "./composables/useAbcPlayer";
import AbcEditor from "./components/AbcEditor.vue";
import AbcPreview from "./components/AbcPreview.vue";

const { t } = useI18n();
const { openFile, saveFile } = useFilePicker();
const player = useAbcPlayer();

const source = ref(DEFAULT_ABC);
const busy = ref(false);

// abcjs 体积大，不再随首屏加载：先渲染编辑器，挂载后再异步解析（防抖与预览一致）
const EMPTY_PARSE: AbcParseResult = {
  notes: [],
  bpm: 120,
  meterNum: 4,
  meterDen: 4,
  warnings: [],
};
const parsed = ref<AbcParseResult>({ ...EMPTY_PARSE });
const parsing = ref(true);
let parseTimer: ReturnType<typeof setTimeout> | null = null;
let parseToken = 0;

async function parseNow(): Promise<void> {
  const token = ++parseToken;
  const src = source.value;
  if (!src.trim()) {
    parsed.value = { ...EMPTY_PARSE };
    parsing.value = false;
    return;
  }
  parsing.value = true;
  const result = await extractNotes(src);
  if (token !== parseToken) return;
  parsed.value = result;
  parsing.value = false;
}

function scheduleParse(): void {
  if (parseTimer != null) clearTimeout(parseTimer);
  parseTimer = setTimeout(() => {
    parseTimer = null;
    void parseNow();
  }, RENDER_DEBOUNCE_MS);
}

onMounted(() => {
  void parseNow();
});
watch(source, scheduleParse);

const warnings = computed(() => parsed.value.warnings);
const tuneCount = computed(() => countTunes(source.value));
const hasNotes = computed(() => parsed.value.notes.length > 0);
const overLimit = computed(() => source.value.length > MAX_ABC_LENGTH);
const hasTuneHeader = computed(() => isLikelyTune(source.value));

function play(): void {
  if (!hasNotes.value) return;
  player.play(parsed.value.notes);
}

function stop(): void {
  player.stop();
}

/** 键盘显示范围跟随曲内容音域，并至少留够一个八度 */
const keyboardRange = computed(() => {
  const notes = parsed.value.notes;
  if (notes.length === 0) return { from: "C3", to: "B4" };
  const lo = Math.min(...notes.map((n) => n.midi));
  const hi = Math.max(...notes.map((n) => n.midi));
  const floorLo = Math.max(0, Math.min(lo, 60));
  const ceilHi = Math.min(127, Math.max(hi, 72));
  // 对齐到八度边界，键盘才不会半截截断
  const fromMidi = Math.floor(floorLo / 12) * 12;
  const toMidi = Math.min(127, Math.ceil((ceilHi + 1) / 12) * 12 - 1);
  return { from: midiName(fromMidi) ?? "C3", to: midiName(toMidi) ?? "B4" };
});

function midiName(midi: number): string | null {
  return midiToNoteName(midi);
}

const keyboardSettings = computed<KeyboardSettings>(() => ({
  skin: "coral",
  from: keyboardRange.value.from,
  to: keyboardRange.value.to,
  label: "note",
  keyName: "pitchClass",
  sizes: { radius: 2 },
  colors: { white: null, black: null, played: null },
}));

async function onOpen(): Promise<void> {
  const picked = await openFile(ACCEPT_ABC);
  if (!picked) return;
  source.value = normalizeSource(new TextDecoder().decode(picked.data));
}

async function onSave(): Promise<void> {
  await saveFile(
    "score.abc",
    new Blob([source.value], { type: "text/plain" }),
    "text/plain",
  );
}

function onReset(): void {
  source.value = DEFAULT_ABC;
}

async function onExportMidi(): Promise<void> {
  if (!hasNotes.value || busy.value) return;
  busy.value = true;
  try {
    const bytes = await exportMidiBytes(parsed.value, "score");
    if (!bytes) return;
    await saveFile("score.mid", toArrayBuffer(bytes), "audio/midi");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <!-- 固定高度壳（AppLayout 固定高），两栏：左编辑 + 右预览/键盘 -->
  <div class="h-full flex flex-col min-h-0">
    <header
      class="shrink-0 flex items-center gap-3 px-4 py-3 border-b border-base-300"
    >
      <div
        class="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0"
      >
        <Icon name="file-music" :size="18" />
      </div>
      <div class="min-w-0 flex-1">
        <h1 class="text-base font-bold leading-tight truncate">
          {{ t("abcNotation.title") }}
        </h1>
        <p class="text-xs text-base-content/50 truncate">
          {{ t("abcNotation.subtitle") }}
        </p>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <span class="badge badge-soft badge-sm tabular-nums">
          {{ parsed.meterNum }}/{{ parsed.meterDen }}
        </span>
        <span class="badge badge-soft badge-sm tabular-nums">
          {{ parsed.bpm }} BPM
        </span>
        <span class="badge badge-soft badge-sm tabular-nums">
          {{
            t("abcNotation.preview.noteCount", { count: parsed.notes.length })
          }}
        </span>
      </div>
    </header>

    <div
      class="flex-1 min-h-0 flex flex-col md:flex-row gap-3 p-3 sm:p-4 overflow-y-auto md:overflow-hidden"
    >
      <AbcEditor
        class="md:w-1/2"
        :model-value="source"
        :warnings="warnings"
        :tune-count="tuneCount"
        @update:model-value="source = $event"
        @open="onOpen"
        @save="onSave"
        @reset="onReset"
      />

      <div class="flex-1 min-h-0 flex flex-col gap-3">
        <!-- 传输条：播放 / 停止 / 导出 MIDI -->
        <div class="flex flex-wrap items-center gap-2">
          <button
            class="btn btn-sm btn-primary"
            :disabled="!hasNotes || player.isPlaying.value || overLimit"
            @click="play"
          >
            {{ t("abcNotation.transport.play") }}
          </button>
          <button
            v-if="player.isPlaying.value"
            class="btn btn-sm btn-error"
            @click="stop"
          >
            {{ t("abcNotation.transport.stop") }}
          </button>
          <button
            class="btn btn-sm btn-outline"
            :disabled="!hasNotes || busy || overLimit"
            @click="onExportMidi"
          >
            {{
              busy
                ? t("abcNotation.transport.exporting")
                : t("abcNotation.transport.exportMidi")
            }}
          </button>
          <span
            v-if="!parsing && !hasNotes && source.trim()"
            class="text-xs text-warning"
          >
            {{ t("abcNotation.errors.noNotes") }}
          </span>
          <span
            v-else-if="!parsing && !hasTuneHeader"
            class="text-xs text-warning"
          >
            {{ t("abcNotation.errors.notATune") }}
          </span>
        </div>

        <AbcPreview class="min-h-0 flex-1" :source="source" />

        <!-- 键盘：根元素内联 height:100%，外层必须显式定高 -->
        <div class="card card-border bg-base-100 shrink-0">
          <div class="card-body p-3">
            <div class="h-32 sm:h-40">
              <PianoKeyboard
                :keyboard="keyboardSettings"
                :played="
                  player.currentMidi.value === null
                    ? []
                    : [player.currentMidi.value]
                "
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
