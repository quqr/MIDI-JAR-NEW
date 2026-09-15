<template>
  <div class="flex h-full min-h-0 gap-0 bg-base-200 p-0">
    <!-- 左栏：资料库（可拖宽 200–500px；窄屏隐藏） -->
    <button
      v-if="!pinned"
      class="btn btn-ghost btn-square btn-sm m-2 self-start"
      :title="t('chordSheet.pin')"
      @click="pinned = true"
    >
      <Icon name="pin" :size="14" />
    </button>
    <template v-else>
      <aside
        class="hidden flex-col gap-1 bg-base-100 p-2 md:flex"
        :style="{ width: `${leftW}px`, minWidth: '200px', maxWidth: '500px' }"
      >
        <div class="flex items-center justify-between px-1">
          <span
            class="text-[13px] font-semibold uppercase tracking-wide opacity-60"
          >
            {{ t("chordSheet.library") }}
          </span>
          <button
            class="btn btn-ghost btn-square btn-xs"
            :title="t('chordSheet.unpin')"
            @click="pinned = false"
          >
            <Icon name="unpin" :size="12" />
          </button>
        </div>
        <div class="flex flex-col gap-0.5 text-sm">
          <div
            class="flex min-h-[32px] items-center gap-2 rounded bg-base-200 px-2 py-1"
          >
            <Icon name="music" :size="14" />
            <span>{{ t("chordSheet.songs") }}</span>
            <span class="ml-auto text-[11px] tabular-nums opacity-60">{{
              store.songs.length
            }}</span>
          </div>
          <div
            class="flex min-h-[32px] items-center gap-2 rounded px-2 py-1 opacity-50"
            aria-disabled="true"
          >
            <Icon name="clock" :size="14" />
            <span>{{ t("chordSheet.recentViews") }}</span>
            <span class="ml-auto text-[11px] tabular-nums">0</span>
          </div>
          <div
            class="flex min-h-[32px] items-center gap-2 rounded px-2 py-1 opacity-50"
            aria-disabled="true"
          >
            <Icon name="download" :size="14" />
            <span>{{ t("chordSheet.recentImports") }}</span>
            <span class="ml-auto text-[11px] tabular-nums">0</span>
          </div>
          <div
            class="flex min-h-[32px] items-center gap-2 rounded px-2 py-1 opacity-50"
            aria-disabled="true"
          >
            <Icon name="pencil" :size="14" />
            <span>{{ t("chordSheet.lastModified") }}</span>
            <span class="ml-auto text-[11px] tabular-nums">0</span>
          </div>
          <div
            class="flex min-h-[32px] items-center gap-2 rounded px-2 py-1 opacity-50"
            aria-disabled="true"
          >
            <Icon name="trash" :size="14" />
            <span>{{ t("chordSheet.trash") }}</span>
            <span class="ml-auto text-[11px] tabular-nums">0</span>
          </div>
        </div>
        <div class="mt-6 flex items-center justify-between px-1">
          <span
            class="text-[13px] font-semibold uppercase tracking-wide opacity-60"
          >
            {{ t("chordSheet.playlists") }}
          </span>
          <button
            class="btn btn-ghost btn-square btn-xs"
            :title="t('chordSheet.newPlaylist')"
            disabled
          >
            <Icon name="plus" :size="12" />
          </button>
        </div>
        <div
          class="flex min-h-[32px] items-center gap-2 rounded px-2 py-1 opacity-50"
          aria-disabled="true"
        >
          <Icon name="list" :size="14" />
          <span>{{ t("chordSheet.empty") }}</span>
        </div>
        <div class="mt-auto flex gap-1">
          <button
            class="btn btn-primary btn-sm flex-1"
            @click="store.newSong(t('chordSheet.untitled'))"
          >
            <Icon name="plus" :size="14" />
            {{ t("chordSheet.newSong") }}
          </button>
          <button class="btn btn-sm" @click="importOpen = true">
            <Icon name="download" :size="14" />
            {{ t("chordSheet.import") }}
          </button>
        </div>
      </aside>
      <!-- 拖宽手柄：命中区 5px -->
      <div
        class="hidden w-[5px] shrink-0 cursor-col-resize rounded bg-base-content/10 transition-colors hover:bg-primary/60 md:block"
        @pointerdown="startDrag('left', $event)"
      ></div>
    </template>

    <!-- 中栏：搜索 + 歌曲列表（可拖宽 200–600px；极窄屏隐藏） -->
    <section
      class="hidden flex-col gap-2 bg-base-100 p-2 sm:flex"
      :style="{ width: `${midW}px`, minWidth: '200px', maxWidth: '600px' }"
    >
      <input
        v-model="search"
        type="search"
        class="input input-sm h-8 w-full min-w-[120px] rounded"
        :placeholder="t('chordSheet.search')"
        :aria-label="t('chordSheet.search')"
      />
      <ul class="flex w-full flex-1 flex-col gap-0.5 overflow-y-auto">
        <li v-for="song in filteredSongs" :key="song.id">
          <div
            v-if="renamingId === song.id"
            class="flex items-center gap-1 px-1 py-1"
          >
            <input
              v-model="renameValue"
              class="input input-xs w-full"
              @keyup.enter="confirmRename"
            />
            <button class="btn btn-xs btn-primary" @click="confirmRename">
              <Icon name="check" :size="12" />
            </button>
          </div>
          <a
            v-else
            class="flex min-h-[56px] cursor-pointer items-center gap-2 rounded px-2 py-1.5"
            :class="
              song.id === store.currentSongId
                ? 'bg-base-200'
                : 'hover:bg-base-200/50'
            "
            :title="song.title"
            @click="store.selectSong(song.id)"
          >
            <span class="flex min-w-0 flex-1 flex-col gap-0.5">
              <span class="truncate text-[14px] font-semibold leading-tight">{{
                song.title
              }}</span>
              <span
                class="truncate text-[12px] leading-tight text-base-content/60"
                >{{ song.composer }}</span
              >
              <span
                class="truncate text-[12px] leading-tight text-base-content/60"
              >
                {{
                  [song.style, song.bpm, song.key].filter(Boolean).join(" · ")
                }}
              </span>
            </span>
            <span
              class="flex min-w-[30px] shrink-0 items-center justify-center rounded px-1 py-0.5 text-[11px] tabular-nums"
              :class="song.transpose ? 'bg-base-content/10' : ''"
              >{{ song.key }}</span
            >
            <span class="flex shrink-0" @click.stop>
              <button
                class="btn btn-ghost btn-xs btn-square"
                :title="t('chordSheet.rename')"
                @click="startRename(song)"
              >
                <Icon name="pencil" :size="12" />
              </button>
              <button
                class="btn btn-ghost btn-xs btn-square"
                :title="t('chordSheet.duplicate')"
                @click="store.duplicateSong(song.id)"
              >
                <Icon name="copy" :size="12" />
              </button>
              <button
                class="btn btn-ghost btn-xs btn-square text-error"
                :title="t('chordSheet.delete')"
                @click="store.deleteSong(song.id)"
              >
                <Icon name="trash" :size="12" />
              </button>
            </span>
          </a>
        </li>
      </ul>
      <span
        v-if="filteredSongs.length === 0"
        class="text-center text-xs opacity-50"
      >
        {{ t("chordSheet.noSongs") }}
      </span>
    </section>
    <div
      class="hidden w-[5px] shrink-0 cursor-col-resize rounded bg-base-content/10 transition-colors hover:bg-primary/60 sm:block"
      @pointerdown="startDrag('mid', $event)"
    ></div>

    <!-- 右主区：标题栏 + 谱面 -->
    <main
      v-if="store.currentSong"
      class="relative flex min-w-0 flex-1 flex-col gap-2 p-2"
    >
      <header class="flex items-center gap-3">
        <div class="min-w-0 flex-1">
          <h1 class="truncate text-lg font-bold leading-tight">
            {{ store.currentSong.title }}
          </h1>
          <p class="truncate text-xs opacity-60">
            {{ store.currentSong.composer }}
          </p>
        </div>
        <button
          v-if="viewMode === 'view'"
          class="btn btn-sm"
          @click="viewMode = 'edit'"
        >
          <Icon name="pencil" :size="14" />
          {{ t("chordSheet.edit") }}
        </button>
        <button
          v-else
          class="btn btn-primary btn-sm"
          @click="viewMode = 'view'"
        >
          <Icon name="check" :size="14" />
          {{ t("chordSheet.done") }}
        </button>
      </header>
      <SongPropertiesBar v-if="viewMode === 'edit'" :song="store.currentSong" />
      <div class="min-h-0 flex-1 p-3">
        <div
          class="mx-auto h-full max-w-[820px] overflow-hidden rounded-lg bg-base-100 shadow-md"
        >
          <SheetCanvas
            :song="store.currentSong"
            :edit-mode="viewMode === 'edit'"
            :cursor="store.selectedCell"
            :cell-selection="store.cellSelection"
            :selected-bars="store.selectedBarRange"
            @cursor="onCursor"
            @context-menu="onContextMenu"
            @bars-selected="store.selectedBarRange = $event"
          />
        </div>
      </div>
      <TextSyncPanel v-if="viewMode === 'edit'" :song="store.currentSong" />

      <!-- 右键编辑菜单（对齐原项目编辑上下文菜单） -->
      <ChordContextMenu
        v-if="menuOpen"
        :pos="menuPos"
        @close="menuOpen = false"
      />
    </main>
    <main v-else class="flex min-w-0 flex-1 items-center justify-center">
      <span class="opacity-50">{{ t("chordSheet.noSongs") }}</span>
    </main>

    <!-- 播放竖栏（原版混音器样式；窄屏隐藏） -->
    <div class="hidden lg:flex">
      <PlaybackSidebar :song="store.currentSong" />
    </div>

    <ImportPreviewModal :open="importOpen" @close="importOpen = false" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import Icon from "@/components/Icon/Icon.vue";
import type { MenubarItem } from "@/stores/menubar";
import { useMenubarStore } from "@/stores/menubar";
import type { ChordSheetSong } from "../domain/types";
import { encodeIrealb } from "../codec/irealb";
import { serializeProgression } from "../codec/progression";
import SheetCanvas from "../components/SheetCanvas.vue";
import type { CellRef, ClickPos } from "../components/SheetCanvas.vue";
import ChordContextMenu from "../components/ChordContextMenu.vue";
import SongPropertiesBar from "../components/SongPropertiesBar.vue";
import TextSyncPanel from "../components/TextSyncPanel.vue";
import PlaybackSidebar from "../components/PlaybackSidebar.vue";
import ImportPreviewModal from "../components/ImportPreviewModal.vue";
import { useChordSheetStore } from "../stores/chordSheet";

const { t } = useI18n();
const store = useChordSheetStore();
const menubar = useMenubarStore();

const pinned = ref(true);
const viewMode = ref<"view" | "edit">("view");
const importOpen = ref(false);

// ---- 编辑交互：光标 / 右键菜单 ----
const menuOpen = ref(false);
const menuPos = ref<ClickPos>({ x: 0, y: 0 });

function onCursor(cell: CellRef, extend: boolean): void {
  store.setCursor(cell, extend);
}

function onContextMenu(pos: ClickPos): void {
  if (!store.selectedCell) return;
  menuPos.value = pos;
  menuOpen.value = true;
}

// ---- 键盘：方向键移动光标，Esc 清选区（对齐原项目）----
function moveCursor(dm: number, du: number): void {
  const song = store.currentSong;
  const cell = store.selectedCell;
  if (!song || !cell) return;
  const mi = Math.min(
    song.progression.length - 1,
    Math.max(0, cell.measureIndex + dm),
  );
  const unitsLen = song.progression[mi]?.units.length ?? 0;
  const maxU = unitsLen; // units.length = 小节末空位，允许
  store.setCursor(
    {
      measureIndex: mi,
      unitIndex: Math.min(maxU, Math.max(0, cell.unitIndex + du)),
    },
    false,
  );
}

function onKeydown(e: KeyboardEvent): void {
  if (viewMode.value !== "edit" || menuOpen.value) return;
  const target = e.target as HTMLElement;
  if (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.isContentEditable
  )
    return;
  switch (e.key) {
    case "ArrowLeft":
      e.preventDefault();
      moveCursor(0, -1);
      break;
    case "ArrowRight":
      e.preventDefault();
      moveCursor(0, 1);
      break;
    case "ArrowUp":
      e.preventDefault();
      moveCursor(-4, 0);
      break;
    case "ArrowDown":
      e.preventDefault();
      moveCursor(4, 0);
      break;
    case "Escape":
      store.cellSelection = null;
      break;
  }
}

// 退出编辑模式时清理选区与菜单
watch(viewMode, (mode) => {
  if (mode === "view") {
    menuOpen.value = false;
    store.cellSelection = null;
  }
});

// ---- 面板拖宽（命中区 5px，范围照抄源应用：左栏 200–500、中栏 200–600） ----
const COLS_KEY = "midi-jar-chordsheet-cols";
const leftW = ref(250);
const midW = ref(300);

function loadCols(): void {
  try {
    const raw = localStorage.getItem(COLS_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as { left?: number; mid?: number };
      if (saved.left) leftW.value = Math.min(500, Math.max(200, saved.left));
      if (saved.mid) midW.value = Math.min(600, Math.max(200, saved.mid));
    }
  } catch {
    /* 忽略损坏数据 */
  }
}

let dragSide: "left" | "mid" | null = null;
let dragStartX = 0;
let dragStartW = 0;

function startDrag(side: "left" | "mid", event: PointerEvent): void {
  dragSide = side;
  dragStartX = event.clientX;
  dragStartW = side === "left" ? leftW.value : midW.value;
  (event.target as HTMLElement).setPointerCapture(event.pointerId);
}

function onDragMove(event: PointerEvent): void {
  if (!dragSide) return;
  const next = dragStartW + (event.clientX - dragStartX);
  if (dragSide === "left") {
    leftW.value = Math.min(500, Math.max(200, next));
  } else {
    midW.value = Math.min(600, Math.max(200, next));
  }
}

function endDrag(): void {
  if (!dragSide) return;
  dragSide = null;
  try {
    localStorage.setItem(
      COLS_KEY,
      JSON.stringify({ left: leftW.value, mid: midW.value }),
    );
  } catch {
    /* 忽略 */
  }
}

const search = ref("");
const filteredSongs = computed<ChordSheetSong[]>(() => {
  const query = search.value.trim().toLowerCase();
  if (!query) return store.songs;
  return store.songs.filter(
    (song) =>
      song.title.toLowerCase().includes(query) ||
      song.composer.toLowerCase().includes(query),
  );
});

const renamingId = ref<string | null>(null);
const renameValue = ref("");

function startRename(song: ChordSheetSong): void {
  renamingId.value = song.id;
  renameValue.value = song.title;
}

function confirmRename(): void {
  if (renamingId.value && renameValue.value.trim()) {
    store.renameSong(renamingId.value, renameValue.value.trim());
  }
  renamingId.value = null;
}

// ---- 页内菜单 ----
function divider(): MenubarItem {
  return { label: "", action: () => {}, divider: true };
}

function exportCurrent(mode: "plain" | "obfuscated" | "url"): void {
  const song = store.currentSong;
  if (!song) return;
  const text =
    mode === "plain"
      ? serializeProgression(song.progression)
      : encodeIrealb([song], { obfuscated: mode === "obfuscated" });
  void navigator.clipboard.writeText(text);
}

function pageMenuItems(): MenubarItem[] {
  const editing = viewMode.value === "edit";
  return [
    {
      label: t("chordSheet.import"),
      icon: "download",
      action: () => {
        importOpen.value = true;
      },
    },
    divider(),
    {
      label: t("chordSheet.exportPlain"),
      icon: "copy",
      action: () => exportCurrent("plain"),
    },
    {
      label: t("chordSheet.exportObfuscated"),
      icon: "copy",
      action: () => exportCurrent("obfuscated"),
    },
    {
      label: t("chordSheet.exportUrl"),
      icon: "copy",
      action: () => exportCurrent("url"),
    },
    divider(),
    {
      label: editing ? t("chordSheet.done") : t("chordSheet.edit"),
      icon: editing ? "check" : "pencil",
      checked: editing,
      action: () => {
        viewMode.value = editing ? "view" : "edit";
      },
    },
  ];
}

function refreshPageMenu(): void {
  menubar.setPageMenu(t("nav.chordSheet"), pageMenuItems());
}

onMounted(() => {
  refreshPageMenu();
  loadCols();
  document.addEventListener("pointermove", onDragMove);
  document.addEventListener("pointerup", endDrag);
  document.addEventListener("keydown", onKeydown);
});
watch([viewMode, () => store.currentSongId], refreshPageMenu);
onUnmounted(() => {
  menubar.clearPageMenu();
  document.removeEventListener("pointermove", onDragMove);
  document.removeEventListener("pointerup", endDrag);
  document.removeEventListener("keydown", onKeydown);
});
</script>
