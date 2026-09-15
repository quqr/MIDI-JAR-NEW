<template>
  <div ref="scrollerEl" class="h-full w-full overflow-auto bg-base-300">
    <canvas
      ref="canvasEl"
      class="block cursor-pointer select-none"
      @contextmenu.prevent
    ></canvas>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import {
  computeLayout,
  loadMusicFont,
  renderSheet,
} from "../render/sheetRenderer";
import type { BarRange, CellRange, HitRegion } from "../render/sheetRenderer";
import type { ChordSheetSong } from "../domain/types";

export interface CellRef {
  measureIndex: number;
  unitIndex: number;
}

/** 指针位置（视口坐标），供上下文菜单定位。 */
export interface ClickPos {
  x: number;
  y: number;
}

const props = defineProps<{
  song: ChordSheetSong;
  /** 编辑模式：光标/拖选/右键菜单；查看模式：小节选择。 */
  editMode?: boolean;
  cursor: CellRef | null;
  cellSelection?: CellRange | null;
  selectedBars?: BarRange | null;
}>();

const emit = defineEmits<{
  /** 编辑模式：点击/拖拽移动光标；extend=true 时扩展选区。 */
  cursor: [cell: CellRef, extend: boolean];
  /** 编辑模式：右键（或点击已有选区）弹出编辑菜单。 */
  contextMenu: [pos: ClickPos];
  /** 查看模式：小节选区完成。 */
  barsSelected: [range: BarRange | null];
  /** 查看模式：双击小节（预留：从小节起播）。 */
  barDoubleClick: [bar: number];
}>();

const scrollerEl = ref<HTMLDivElement | null>(null);
const canvasEl = ref<HTMLCanvasElement | null>(null);
let regions: HitRegion[] = [];
let bravura = false;
// 光标闪烁（对齐原项目 530ms）
let blinkTimer: ReturnType<typeof setInterval> | null = null;
let blinkVisible = true;
// 拖拽状态
let dragging = false;
let dragStartCell: CellRef | null = null;
let dragStartBar = 0;
let dragLastBar = 0;
let tapOnSelectionPending = false;
let tapPos: ClickPos = { x: 0, y: 0 };

function redraw(): void {
  const canvas = canvasEl.value;
  const scroller = scrollerEl.value;
  if (!canvas || !scroller) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  if (scroller.clientWidth === 0 || scroller.clientHeight === 0) return;
  const { width, height } = computeLayout(props.song);
  const scale = Math.min(
    scroller.clientWidth / width,
    scroller.clientHeight / height,
  );
  const dpr = window.devicePixelRatio || 1;
  const dispW = Math.round(width * scale);
  const dispH = Math.round(height * scale);
  const pixelW = Math.round(dispW * dpr);
  const pixelH = Math.round(dispH * dpr);
  if (canvas.width !== pixelW) canvas.width = pixelW;
  if (canvas.height !== pixelH) canvas.height = pixelH;
  canvas.style.width = `${dispW}px`;
  canvas.style.height = `${dispH}px`;
  canvas.style.marginLeft = `${Math.max(0, Math.floor((scroller.clientWidth - dispW) / 2))}px`;
  canvas.style.marginTop = `${Math.max(0, Math.floor((scroller.clientHeight - dispH) / 2))}px`;
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
  regions = renderSheet(ctx, props.song, {
    cursor: props.editMode && blinkVisible ? props.cursor : null,
    cellSelection: props.cellSelection,
    selectedBars: props.selectedBars,
    scale,
    bravura,
  });
}

function startBlink(): void {
  if (blinkTimer) return;
  blinkTimer = setInterval(() => {
    blinkVisible = !blinkVisible;
    redraw();
  }, 530);
}

function stopBlink(): void {
  if (blinkTimer) {
    clearInterval(blinkTimer);
    blinkTimer = null;
  }
  blinkVisible = true;
}

function hitAt(clientX: number, clientY: number): HitRegion | null {
  const canvas = canvasEl.value;
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  return (
    regions.find(
      (region) =>
        x >= region.x &&
        x < region.x + region.w &&
        y >= region.y &&
        y < region.y + region.h,
    ) ?? null
  );
}

function cellOf(hit: HitRegion): CellRef {
  return { measureIndex: hit.measureIndex, unitIndex: hit.unitIndex };
}

function inSelection(cell: CellRef): boolean {
  const sel = props.cellSelection;
  if (!sel) return false;
  const a = sel.start;
  const b = sel.end;
  const fromM = Math.min(a.measureIndex, b.measureIndex);
  const toM = Math.max(a.measureIndex, b.measureIndex);
  if (cell.measureIndex < fromM || cell.measureIndex > toM) return false;
  const uS = cell.measureIndex === a.measureIndex ? a.unitIndex : 0;
  const uE =
    cell.measureIndex === b.measureIndex
      ? b.unitIndex
      : Number.MAX_SAFE_INTEGER;
  const lo = Math.min(uS, uE);
  const hi = Math.max(uS, uE);
  return cell.unitIndex >= lo && cell.unitIndex <= hi;
}

function onPointerDown(event: PointerEvent): void {
  if (event.button === 2) return;
  const canvas = canvasEl.value;
  if (!canvas) return;
  canvas.setPointerCapture(event.pointerId);
  const hit = hitAt(event.clientX, event.clientY);

  if (props.editMode) {
    if (hit && props.cellSelection && inSelection(cellOf(hit))) {
      // 点击已有选区 → pointerup 时弹上下文菜单
      tapOnSelectionPending = true;
      tapPos = { x: event.clientX, y: event.clientY };
      return;
    }
    if (hit) {
      dragging = true;
      dragStartCell = cellOf(hit);
      emit("cursor", dragStartCell, event.shiftKey);
    }
    return;
  }

  // 查看模式：小节选择
  if (hit) {
    dragging = true;
    dragStartBar = hit.measureIndex;
    dragLastBar = hit.measureIndex;
    emit("barsSelected", { start: dragStartBar, end: dragLastBar });
  }
}

function onPointerMove(event: PointerEvent): void {
  if (!dragging) return;
  const hit = hitAt(event.clientX, event.clientY);
  if (!hit) return;
  if (props.editMode) {
    const cell = cellOf(hit);
    if (
      dragStartCell &&
      (cell.measureIndex !== dragStartCell.measureIndex ||
        cell.unitIndex !== dragStartCell.unitIndex)
    ) {
      emit("cursor", cell, true);
    }
  } else if (hit.measureIndex !== dragLastBar) {
    dragLastBar = hit.measureIndex;
    emit("barsSelected", {
      start: Math.min(dragStartBar, dragLastBar),
      end: Math.max(dragStartBar, dragLastBar),
    });
  }
}

function onPointerUp(event: PointerEvent): void {
  const canvas = canvasEl.value;
  if (canvas) canvas.releasePointerCapture(event.pointerId);
  if (tapOnSelectionPending) {
    tapOnSelectionPending = false;
    emit("contextMenu", tapPos);
  }
  dragging = false;
  dragStartCell = null;
}

function onDblClick(event: MouseEvent): void {
  if (props.editMode) return;
  const hit = hitAt(event.clientX, event.clientY);
  if (hit) emit("barDoubleClick", hit.measureIndex);
}

function onContextMenu(event: MouseEvent): void {
  if (!props.editMode) return;
  const hit = hitAt(event.clientX, event.clientY);
  // 右键点在选区外：先把光标移过去（对齐原项目），选区内则保持选区
  if (hit && !inSelection(cellOf(hit))) {
    emit("cursor", cellOf(hit), false);
  }
  emit("contextMenu", { x: event.clientX, y: event.clientY });
}

watch(
  [
    () => props.song,
    () => props.cursor,
    () => props.cellSelection,
    () => props.selectedBars,
    () => props.editMode,
  ],
  redraw,
  { deep: true },
);

watch(
  () => props.editMode,
  (edit) => {
    if (edit && props.cursor) startBlink();
    else stopBlink();
  },
);

watch(
  () => props.cursor,
  (cell) => {
    // 光标移动时重置为可见（对齐原项目）
    blinkVisible = true;
    if (props.editMode && cell) startBlink();
  },
);

let observer: ResizeObserver | null = null;
onMounted(() => {
  redraw();
  observer = new ResizeObserver(redraw);
  if (scrollerEl.value) observer.observe(scrollerEl.value);
  const canvas = canvasEl.value;
  if (canvas) {
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("dblclick", onDblClick);
    canvas.addEventListener("contextmenu", onContextMenu);
  }
  // Bravura 加载完成后重绘（失败回退 ♭/♯ 文本）
  void loadMusicFont().then((ok) => {
    bravura = ok;
    redraw();
  });
});
onBeforeUnmount(() => {
  observer?.disconnect();
  stopBlink();
  const canvas = canvasEl.value;
  if (canvas) {
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("dblclick", onDblClick);
    canvas.removeEventListener("contextmenu", onContextMenu);
  }
});

defineExpose({ redraw });
</script>
