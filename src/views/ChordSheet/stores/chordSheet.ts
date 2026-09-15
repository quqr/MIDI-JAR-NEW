/**
 * ChordSheet 曲库状态与持久化。
 *
 * 持久化双端：localStorage（key `midi-jar-chordsheets`）+ Tauri
 * AppData/chord-sheets/chord-sheets.json（原子写：先写 .tmp 再 rename）。
 * 启动时读两边，取 savedAt 较新者。
 */
import { defineStore } from "pinia";
import { computed, ref, watch } from "vue";
import {
  BaseDirectory,
  mkdir,
  readTextFile,
  rename,
  writeTextFile,
} from "@tauri-apps/plugin-fs";
import { isTauri } from "@/utils/tauri";
import { createLogger } from "@/utils/logger";
import { loadFromStorage, saveToStorage } from "@/helpers";
import { decodeIrealb } from "../codec/irealb";
import type {
  ChordSheetSong,
  ChordUnit,
  Measure,
  MeasureMark,
  TimeSignature,
} from "../domain/types";

const logger = createLogger("chordSheetStore");
const LS_KEY = "midi-jar-chordsheets";
const DIR = "chord-sheets";
const FILE = `${DIR}/chord-sheets.json`;
const TMP = `${DIR}/chord-sheets.json.tmp`;
const DISK_DEBOUNCE_MS = 500;

interface PersistPayload {
  savedAt: number;
  songs: ChordSheetSong[];
}

function newSongId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `chord-sheet-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function blankMeasure(): Measure {
  return { units: [], marks: [] };
}

function readLocal(): PersistPayload | null {
  return loadFromStorage<PersistPayload | null>({
    key: LS_KEY,
    defaultValue: null,
  });
}

async function readDisk(): Promise<PersistPayload | null> {
  try {
    const text = await readTextFile(FILE, { baseDir: BaseDirectory.AppData });
    return JSON.parse(text) as PersistPayload;
  } catch {
    return null;
  }
}

async function writeDisk(payload: PersistPayload): Promise<void> {
  try {
    await mkdir(DIR, { baseDir: BaseDirectory.AppData, recursive: true });
    await writeTextFile(TMP, JSON.stringify(payload), {
      baseDir: BaseDirectory.AppData,
    });
    await rename(TMP, FILE, {
      oldPathBaseDir: BaseDirectory.AppData,
      newPathBaseDir: BaseDirectory.AppData,
    });
  } catch (e) {
    logger.warn(`Failed to write chord sheets to disk: ${e}`);
  }
}

export const useChordSheetStore = defineStore("chordSheet", () => {
  const songs = ref<ChordSheetSong[]>([]);
  const currentSongId = ref<string | null>(null);
  /** 光标单元格（兼作"当前单元格"）。 */
  const selectedCell = ref<{ measureIndex: number; unitIndex: number } | null>(
    null,
  );
  /** 编辑模式单元格范围选区。 */
  const cellSelection = ref<{
    start: { measureIndex: number; unitIndex: number };
    end: { measureIndex: number; unitIndex: number };
  } | null>(null);
  /** 查看模式小节选区（含端点）。 */
  const selectedBarRange = ref<{ start: number; end: number } | null>(null);

  const currentSong = computed(
    () => songs.value.find((song) => song.id === currentSongId.value) ?? null,
  );

  /** 光标操作：extend=true 扩展/建立范围选区，否则移动光标并清空选区。 */
  function setCursor(
    cell: { measureIndex: number; unitIndex: number } | null,
    extend = false,
  ): void {
    selectedBarRange.value = null;
    if (!cell) {
      selectedCell.value = null;
      cellSelection.value = null;
      return;
    }
    if (extend) {
      const anchor = cellSelection.value?.start ?? selectedCell.value;
      if (anchor) {
        cellSelection.value = { start: { ...anchor }, end: { ...cell } };
        selectedCell.value = { ...cell };
        return;
      }
    }
    selectedCell.value = { ...cell };
    cellSelection.value = null;
  }

  // ---- 持久化：localStorage 即时写，Tauri 磁盘去抖写 ----
  let diskTimer: ReturnType<typeof setTimeout> | undefined;
  watch(
    songs,
    (value) => {
      const payload: PersistPayload = { savedAt: Date.now(), songs: value };
      saveToStorage(LS_KEY, payload);
      if (isTauri()) {
        clearTimeout(diskTimer);
        diskTimer = setTimeout(() => void writeDisk(payload), DISK_DEBOUNCE_MS);
      }
    },
    { deep: true },
  );

  (async () => {
    const local = readLocal();
    const disk = isTauri() ? await readDisk() : null;
    const best =
      disk && (disk.savedAt ?? 0) > (local?.savedAt ?? 0) ? disk : local;
    if (best?.songs?.length) {
      songs.value = best.songs;
      currentSongId.value = best.songs[0].id;
    }
  })();

  // ---- 曲库操作 ----
  function newSong(title: string): void {
    const song: ChordSheetSong = {
      id: newSongId(),
      title,
      composer: "",
      key: "C",
      style: "",
      bpm: 120,
      repeats: 1,
      progression: Array.from({ length: 4 }, blankMeasure),
    };
    songs.value.push(song);
    currentSongId.value = song.id;
    selectedCell.value = null;
  }

  /** 加入已解码乐曲，返回导入数量；当前无选中时选中第一首。 */
  function importSongs(decoded: ChordSheetSong[]): number {
    songs.value.push(...decoded);
    if (!currentSongId.value && decoded.length > 0)
      currentSongId.value = decoded[0].id;
    return decoded.length;
  }

  /** 导入 irealb:// / irealbook:// 文本，返回导入数量；解析失败抛错（含 index）。 */
  function importIrealb(text: string): number {
    return importSongs(decodeIrealb(text));
  }

  function selectSong(id: string): void {
    currentSongId.value = id;
    selectedCell.value = null;
  }

  function deleteSong(id: string): void {
    const index = songs.value.findIndex((song) => song.id === id);
    if (index === -1) return;
    songs.value.splice(index, 1);
    if (currentSongId.value === id) {
      currentSongId.value = songs.value[0]?.id ?? null;
      selectedCell.value = null;
    }
  }

  function renameSong(id: string, title: string): void {
    const song = songs.value.find((item) => item.id === id);
    if (song) song.title = title;
  }

  function duplicateSong(id: string): void {
    const song = songs.value.find((item) => item.id === id);
    if (!song) return;
    songs.value.push({
      ...structuredClone(song),
      id: newSongId(),
      title: `${song.title} (copy)`,
    });
  }

  function updateSong(id: string, patch: Partial<ChordSheetSong>): void {
    const song = songs.value.find((item) => item.id === id);
    if (song) Object.assign(song, patch);
  }

  // ---- 谱面编辑（Measure 级直接修改，不经 grid 逆变换）----
  /** 修改选中单元格的和弦；空缺字段用 undefined 覆盖以清除可选标记。 */
  function updateSelectedUnit(patch: Partial<ChordUnit>): void {
    const cell = selectedCell.value;
    const song = currentSong.value;
    if (!cell || !song) return;
    const unit = song.progression[cell.measureIndex]?.units[cell.unitIndex];
    if (unit) Object.assign(unit, patch);
  }

  /** 在选中单元格位置（小节末空位）追加和弦，并选中它。 */
  function addUnitAtSelected(unit: ChordUnit): void {
    const cell = selectedCell.value;
    const song = currentSong.value;
    if (!cell || !song) return;
    const measure = song.progression[cell.measureIndex];
    if (!measure) return;
    measure.units.push(unit);
    selectedCell.value = {
      measureIndex: cell.measureIndex,
      unitIndex: measure.units.length - 1,
    };
  }

  function deleteSelectedUnit(): void {
    const cell = selectedCell.value;
    const song = currentSong.value;
    if (!cell || !song) return;
    song.progression[cell.measureIndex]?.units.splice(cell.unitIndex, 1);
    selectedCell.value = null;
  }

  /** 对选中小节做任意修改（小节线/记号等）。 */
  function editSelectedMeasure(fn: (measure: Measure) => void): void {
    const cell = selectedCell.value;
    const song = currentSong.value;
    if (!cell || !song) return;
    const measure = song.progression[cell.measureIndex];
    if (measure) fn(measure);
  }

  /** 插入小节记号到选中小节。 */
  function addMarkToSelected(mark: MeasureMark): void {
    editSelectedMeasure((measure) => measure.marks.push(mark));
  }

  /** 默认拍号：写入第一小节的显式拍号。 */
  function setDefaultTimeSignature(value: TimeSignature): void {
    const song = currentSong.value;
    if (!song) return;
    if (song.progression.length === 0) song.progression.push(blankMeasure());
    song.progression[0].timeSignature = value;
  }

  // ---- 小节操作（对齐原项目编辑菜单）----
  /** 在 index 处插入空小节（原 index 小节后移）。 */
  function insertMeasureAt(index: number): void {
    const song = currentSong.value;
    if (!song) return;
    song.progression.splice(index, 0, blankMeasure());
  }

  function deleteMeasureAt(index: number): void {
    const song = currentSong.value;
    if (!song || song.progression.length <= 1) return;
    song.progression.splice(index, 1);
    selectedCell.value = null;
    cellSelection.value = null;
  }

  function duplicateMeasureAt(index: number): void {
    const song = currentSong.value;
    if (!song) return;
    const measure = song.progression[index];
    if (measure)
      song.progression.splice(index + 1, 0, structuredClone(measure));
  }

  /** 设置指定小节拍号（undefined 清除，回落前文拍号）。 */
  function setMeasureTimeSignature(
    index: number,
    value: TimeSignature | undefined,
  ): void {
    const song = currentSong.value;
    if (!song) return;
    const measure = song.progression[index];
    if (!measure) return;
    if (value === undefined) delete measure.timeSignature;
    else measure.timeSignature = value;
  }

  /** 复制单元格选区内容到起点（简化：第一个单元格符号覆盖到选区内所有格）。 */
  function fillSelectionWithFirst(): void {
    const sel = cellSelection.value;
    const song = currentSong.value;
    if (!sel || !song) return;
    const a = sel.start;
    const b = sel.end;
    const fromM = Math.min(a.measureIndex, b.measureIndex);
    const toM = Math.max(a.measureIndex, b.measureIndex);
    const first = song.progression[a.measureIndex]?.units[a.unitIndex];
    if (!first) return;
    for (let mi = fromM; mi <= toM; mi++) {
      const measure = song.progression[mi];
      if (!measure) continue;
      const uS = mi === a.measureIndex ? a.unitIndex : 0;
      const uE = mi === b.measureIndex ? b.unitIndex : measure.units.length - 1;
      const lo = Math.min(uS, uE);
      const hi = Math.max(uS, uE);
      for (let ui = lo; ui <= hi; ui++) {
        const target = measure.units[ui];
        if (target && !(mi === a.measureIndex && ui === a.unitIndex)) {
          Object.assign(target, structuredClone(first));
        }
      }
    }
  }

  return {
    songs,
    currentSongId,
    selectedCell,
    cellSelection,
    selectedBarRange,
    setCursor,
    currentSong,
    newSong,
    importIrealb,
    importSongs,
    selectSong,
    deleteSong,
    renameSong,
    duplicateSong,
    updateSong,
    updateSelectedUnit,
    addUnitAtSelected,
    deleteSelectedUnit,
    editSelectedMeasure,
    addMarkToSelected,
    setDefaultTimeSignature,
    insertMeasureAt,
    deleteMeasureAt,
    duplicateMeasureAt,
    setMeasureTimeSignature,
    fillSelectionWithFirst,
  };
});
