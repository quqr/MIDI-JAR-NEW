<template>
  <dialog v-if="open" class="modal modal-open" aria-modal="true">
    <div
      class="modal-box flex h-[760px] max-h-[760px] w-[520px] max-w-[520px] flex-col"
    >
      <h3 class="text-lg font-bold">{{ t("chordSheet.importPreview") }}</h3>
      <textarea
        v-model="text"
        class="textarea textarea-sm mt-3 h-24 w-full shrink-0 font-mono"
        :placeholder="t('chordSheet.importPlaceholder')"
        :aria-label="t('chordSheet.importPreview')"
      ></textarea>
      <p v-if="preview?.error" class="mt-2 shrink-0 text-sm text-error">
        {{ t("chordSheet.importFailed") }}: {{ preview.error }}
      </p>
      <div
        v-else-if="preview"
        class="mt-2 flex min-h-0 flex-1 items-stretch gap-1"
      >
        <button
          class="btn btn-circle btn-sm shrink-0 self-center"
          @click="prevSong"
        >
          <Icon name="angle-left" :size="14" />
        </button>
        <div
          ref="wrapEl"
          class="min-w-0 flex-1 overflow-y-auto rounded-box bg-base-100 ring-1 ring-base-content/10"
        >
          <canvas ref="canvasEl" class="mx-auto block"></canvas>
        </div>
        <button
          class="btn btn-circle btn-sm shrink-0 self-center"
          @click="nextSong"
        >
          <Icon name="angle-right" :size="14" />
        </button>
      </div>
      <div class="mt-2 flex shrink-0 items-center justify-between gap-2">
        <span class="text-sm tabular-nums opacity-60">
          {{ songCount > 0 ? `${currentIndex + 1} / ${songCount}` : "" }}
        </span>
        <div class="flex gap-2">
          <button
            class="btn btn-primary btn-sm"
            :disabled="songCount === 0"
            @click="importCurrent"
          >
            {{ t("chordSheet.importSong") }}
          </button>
          <button
            class="btn btn-sm"
            :disabled="songCount <= 1"
            @click="importAll"
          >
            {{ t("chordSheet.importPlaylist") }}
          </button>
        </div>
      </div>
    </div>
    <div class="modal-backdrop bg-black/60" @click="emit('close')"></div>
  </dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import Icon from "@/components/Icon/Icon.vue";
import { decodeIrealb } from "../codec/irealb";
import type { ChordSheetSong } from "../domain/types";
import {
  computeLayout,
  loadMusicFont,
  renderSheet,
} from "../render/sheetRenderer";
import { useChordSheetStore } from "../stores/chordSheet";

const { t } = useI18n();
const store = useChordSheetStore();

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();

const text = ref("");
const currentIndex = ref(0);
const canvasEl = ref<HTMLCanvasElement | null>(null);
const wrapEl = ref<HTMLDivElement | null>(null);
let bravura = false;

watch(
  () => props.open,
  (open) => {
    if (open) text.value = "";
  },
);

const preview = computed<{ songs: ChordSheetSong[]; error: string } | null>(
  () => {
    const value = text.value.trim();
    if (!value) return null;
    try {
      return { songs: decodeIrealb(value), error: "" };
    } catch (e) {
      return { songs: [], error: e instanceof Error ? e.message : String(e) };
    }
  },
);

const songCount = computed(() =>
  preview.value && preview.value.error === "" ? preview.value.songs.length : 0,
);

// 每次粘贴重新解析 → 回到第 1 首
watch(preview, () => {
  currentIndex.value = 0;
});

function prevSong(): void {
  if (songCount.value > 0)
    currentIndex.value =
      (currentIndex.value - 1 + songCount.value) % songCount.value;
}

function nextSong(): void {
  if (songCount.value > 0)
    currentIndex.value = (currentIndex.value + 1) % songCount.value;
}

// 谱面预览：按 480 逻辑宽渲染，静态等比缩放（无交互缩放）
function redraw(): void {
  const canvas = canvasEl.value;
  const song = preview.value?.songs[currentIndex.value];
  if (!canvas || !song) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = computeLayout(song);
  const wrapW = wrapEl.value?.clientWidth ?? 0;
  const dispW = wrapW > 0 ? Math.min(width, wrapW) : width;
  const scale = dispW / width;
  const dispH = Math.round(height * scale);
  const dpr = window.devicePixelRatio || 1;
  const pixelW = Math.round(dispW * dpr);
  const pixelH = Math.round(dispH * dpr);
  if (canvas.width !== pixelW) canvas.width = pixelW;
  if (canvas.height !== pixelH) canvas.height = pixelH;
  canvas.style.width = `${dispW}px`;
  canvas.style.height = `${dispH}px`;
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
  renderSheet(ctx, song, { bravura });
}

watch([currentIndex, preview], () => void nextTick(redraw));

onMounted(() => {
  void loadMusicFont().then((ok) => {
    bravura = ok;
    redraw();
  });
});

function importCurrent(): void {
  const song = preview.value?.songs[currentIndex.value];
  if (!song) return;
  store.importSongs([song]);
  emit("close");
}

function importAll(): void {
  if (
    !preview.value ||
    preview.value.error !== "" ||
    preview.value.songs.length <= 1
  )
    return;
  store.importSongs(preview.value.songs);
  emit("close");
}
</script>
