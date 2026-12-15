<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { SATB_PPQ } from "@/domain/satb/model/constants";
import type { SatbSession } from "@/domain/satb/model/session";
import { buildMeasures } from "@/domain/satb/model/time";
import { computeNoteRects, isVoiceNoteLocked, type NoteLayout } from "./layout";
import {
  MAX_MIDI,
  MIN_MIDI,
  ROW_HEIGHT,
  HEADER_HEIGHT,
  PIANO_WIDTH,
  createViewportMetrics,
  initialScrollTopForMidi,
  tickToX,
  xToTick,
  yToMidi,
} from "./viewport";
import {
  noteHitRect,
  rectContains,
  rectsIntersect,
  selectionRect,
} from "./geometry";
import { readRollPalette, type RollPalette } from "./theme";
import { drawGrid } from "./draw/grid";
import { drawAxis } from "./draw/axis";
import { drawNotes } from "./draw/notes";
import {
  drawEditableRanges,
  drawPlayhead,
  drawSelectionBox,
} from "./draw/overlays";

const props = defineProps<{
  session: SatbSession;
  activeTrackId: string;
  pixelsPerBeat: number;
  selectedIds: string[];
  playheadTick: number;
  themeVersion?: number;
}>();

const emit = defineEmits<{
  "add-note": [
    payload: {
      trackId: string;
      startTick: number;
      midi: number;
      durationTicks: number;
    },
  ];
  "move-notes": [
    payload: { noteIds: string[]; deltaTicks: number; deltaMidi: number },
  ];
  "delete-note": [payload: { noteId: string }];
  "update:selectedIds": [ids: string[]];
}>();

const viewportRef = ref<HTMLDivElement | null>(null);
const scrollRef = ref<HTMLDivElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);
const overlayRef = ref<HTMLCanvasElement | null>(null);
const palette = ref<RollPalette>(readRollPalette());

/** 内容画布自己的滚动位移；固定层（标尺/键条）据此重绘。 */
const scroll = ref({ left: 0, top: 0 });
const viewSize = ref({ width: 0, height: 0 });

watch(
  () => props.themeVersion,
  () => {
    palette.value = readRollPalette();
    draw();
  },
);

const ppq = computed(() => SATB_PPQ);
const metrics = computed(() =>
  createViewportMetrics(
    props.session.lengthTicks,
    ppq.value,
    props.pixelsPerBeat,
  ),
);
const canvasHeight = computed(() => metrics.value.totalHeight);
const canvasWidth = computed(() => metrics.value.timelineWidth);

const gridTicks = computed(() => ppq.value / 4);
const layouts = ref<NoteLayout[]>([]);

const dragState = ref<{
  noteIds: string[];
  startX: number;
  startY: number;
  deltaTicks: number;
  deltaMidi: number;
  moved: boolean;
} | null>(null);
const boxStart = ref<{ x: number; y: number } | null>(null);
const boxCurrent = ref<{ x: number; y: number } | null>(null);

const lockedIds = computed(() => {
  const set = new Set<string>();
  for (const layout of layouts.value) {
    if (isVoiceNoteLocked(props.session, layout.track.id, layout.note))
      set.add(layout.note.id);
  }
  return set;
});

function sizeCanvas(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
): CanvasRenderingContext2D | null {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (
    canvas.width !== Math.round(width * dpr) ||
    canvas.height !== Math.round(height * dpr)
  ) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const ctx = canvas.getContext("2d");
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

function measureViewport() {
  const viewport = viewportRef.value;
  if (!viewport) return { width: 0, height: 0 };
  const width = viewport.clientWidth;
  const height = viewport.clientHeight;
  if (width !== viewSize.value.width || height !== viewSize.value.height)
    viewSize.value = { width, height };
  return { width, height };
}

function draw() {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const width = canvasWidth.value;
  const height = canvasHeight.value;
  const ctx = sizeCanvas(canvas, width, height);
  if (!ctx) return;

  const measures = buildMeasures(props.session, ppq.value);
  drawGrid({
    ctx,
    width,
    height,
    measures,
    palette: palette.value,
    ppq: ppq.value,
    pixelsPerBeat: props.pixelsPerBeat,
  });
  drawEditableRanges(
    ctx,
    props.session,
    palette.value,
    ppq.value,
    props.pixelsPerBeat,
    height,
  );

  layoutNotes();
  const drag = dragState.value;
  const previewLayouts = layouts.value.map((layout) => {
    if (!drag || !drag.noteIds.includes(layout.note.id)) return layout;
    return {
      ...layout,
      rect: {
        ...layout.rect,
        x: layout.rect.x + (drag.deltaTicks / ppq.value) * props.pixelsPerBeat,
        y: layout.rect.y - drag.deltaMidi * ROW_HEIGHT,
      },
    };
  });

  drawNotes({
    ctx,
    layouts: previewLayouts,
    palette: palette.value,
    selectedIds: new Set(props.selectedIds),
    activeTrackId: props.activeTrackId,
    lockedIds: lockedIds.value,
  });

  if (props.playheadTick >= 0) {
    drawPlayhead(
      ctx,
      props.playheadTick,
      palette.value,
      ppq.value,
      props.pixelsPerBeat,
      height,
    );
  }

  if (boxStart.value && boxCurrent.value) {
    drawSelectionBox(
      ctx,
      selectionRect({
        startX: boxStart.value.x,
        startY: boxStart.value.y,
        endX: boxCurrent.value.x,
        endY: boxCurrent.value.y,
      }),
      palette.value,
    );
  }

  drawOverlay();
}

/** 标尺与键条画在视口尺寸的覆盖层上，滚动时保持固定。 */
function drawOverlay() {
  const canvas = overlayRef.value;
  if (!canvas) return;
  const { width, height } = measureViewport();
  if (width === 0 || height === 0) return;
  const ctx = sizeCanvas(canvas, width, height);
  if (!ctx) return;
  drawAxis({
    ctx,
    width,
    height,
    measures: buildMeasures(props.session, ppq.value),
    palette: palette.value,
    ppq: ppq.value,
    pixelsPerBeat: props.pixelsPerBeat,
    scrollLeft: scroll.value.left,
    scrollTop: scroll.value.top,
  });
}

function onScroll() {
  const node = scrollRef.value;
  if (!node) return;
  scroll.value = { left: node.scrollLeft, top: node.scrollTop };
  drawOverlay();
}

function layoutNotes() {
  layouts.value = computeNoteRects(
    props.session,
    props.pixelsPerBeat,
    ppq.value,
  );
}

/**
 * 把鼠标事件换算成内容坐标。落在标尺或键条上时默认忽略，
 * `clamp` 用于拖拽：越界后贴边继续移动，避免拖到边界就断。
 */
function contentPoint(
  event: PointerEvent | MouseEvent,
  clamp = false,
): { x: number; y: number } | null {
  const viewport = viewportRef.value;
  if (!viewport) return null;
  const rect = viewport.getBoundingClientRect();
  let vx = event.clientX - rect.left;
  let vy = event.clientY - rect.top;
  if (!clamp && (vy < HEADER_HEIGHT || vx < PIANO_WIDTH)) return null;
  vx = Math.max(PIANO_WIDTH + 1, vx);
  vy = Math.max(HEADER_HEIGHT + 1, vy);
  return { x: vx + scroll.value.left, y: vy + scroll.value.top };
}

function hitNote(x: number, y: number) {
  for (let index = layouts.value.length - 1; index >= 0; index -= 1) {
    const layout = layouts.value[index];
    if (rectContains(noteHitRect(layout.rect), x, y)) return layout;
  }
  return undefined;
}

function snappedTick(x: number) {
  const raw = xToTick(
    x,
    ppq.value,
    props.pixelsPerBeat,
    props.session.lengthTicks,
  );
  return Math.max(0, Math.round(raw / gridTicks.value) * gridTicks.value);
}

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0) return;
  const point = contentPoint(event);
  if (!point) return;
  const { x, y } = point;
  const hit = hitNote(x, y);
  if (hit) {
    const ids = event.shiftKey
      ? [...new Set([...props.selectedIds, hit.note.id])]
      : [hit.note.id];
    emit("update:selectedIds", ids);
    dragState.value = {
      noteIds: ids,
      startX: x,
      startY: y,
      deltaTicks: 0,
      deltaMidi: 0,
      moved: false,
    };
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    return;
  }
  if (!event.shiftKey) emit("update:selectedIds", []);
  boxStart.value = { x, y };
  boxCurrent.value = { x, y };
  draw();
}

function onPointerMove(event: PointerEvent) {
  const point = contentPoint(event, true);
  if (!point) return;
  const { x, y } = point;
  if (dragState.value) {
    const drag = dragState.value;
    const dx = x - drag.startX;
    const dy = y - drag.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true;
    drag.deltaTicks =
      Math.round(((dx / props.pixelsPerBeat) * ppq.value) / gridTicks.value) *
      gridTicks.value;
    drag.deltaMidi = -Math.round(dy / ROW_HEIGHT);
    draw();
    return;
  }
  if (boxStart.value) {
    boxCurrent.value = { x, y };
    const rect = selectionRect({
      startX: boxStart.value.x,
      startY: boxStart.value.y,
      endX: x,
      endY: y,
    });
    const ids = layouts.value
      .filter((layout) => rectsIntersect(rect, layout.rect))
      .map((layout) => layout.note.id);
    emit("update:selectedIds", ids);
    draw();
  }
}

function onPointerUp() {
  const drag = dragState.value;
  if (drag) {
    if (drag.moved && (drag.deltaTicks !== 0 || drag.deltaMidi !== 0)) {
      const bounded = boundedDelta(drag);
      if (bounded.deltaTicks !== 0 || bounded.deltaMidi !== 0) {
        emit("move-notes", { noteIds: drag.noteIds, ...bounded });
      }
    }
    dragState.value = null;
  }
  boxStart.value = null;
  boxCurrent.value = null;
  draw();
}

function boundedDelta(drag: NonNullable<typeof dragState.value>) {
  let deltaMidi = drag.deltaMidi;
  for (const layout of layouts.value) {
    if (!drag.noteIds.includes(layout.note.id)) continue;
    const target = layout.midi + deltaMidi;
    if (target > MAX_MIDI) deltaMidi -= target - MAX_MIDI;
    if (target < MIN_MIDI) deltaMidi += MIN_MIDI - target;
  }
  let deltaTicks = drag.deltaTicks;
  for (const layout of layouts.value) {
    if (!drag.noteIds.includes(layout.note.id)) continue;
    const end = layout.note.startTick + layout.note.durationTicks + deltaTicks;
    if (end > props.session.lengthTicks)
      deltaTicks -= end - props.session.lengthTicks;
    if (layout.note.startTick + deltaTicks < 0)
      deltaTicks = -layout.note.startTick;
  }
  return { deltaTicks, deltaMidi };
}

function onDoubleClick(event: MouseEvent) {
  const point = contentPoint(event);
  if (!point) return;
  const { x, y } = point;
  if (hitNote(x, y)) return;
  if (x < tickToX(0, ppq.value, props.pixelsPerBeat)) return;
  emit("add-note", {
    trackId: props.activeTrackId,
    startTick: snappedTick(x),
    midi: yToMidi(y),
    durationTicks: ppq.value,
  });
}

function onContextMenu(event: MouseEvent) {
  const point = contentPoint(event);
  if (!point) return;
  const hit = hitNote(point.x, point.y);
  if (!hit) return;
  event.preventDefault();
  emit("delete-note", { noteId: hit.note.id });
}

let resizeObserver: ResizeObserver | null = null;
onMounted(() => {
  draw();
  const node = scrollRef.value;
  if (node) {
    // 四部写作常用音域在 C3–A5，初始把 C5 附近放到视野上方。
    node.scrollTop = initialScrollTopForMidi(84);
    onScroll();
  }
  if (typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(() => draw());
    if (viewportRef.value) resizeObserver.observe(viewportRef.value);
  }
});
onBeforeUnmount(() => resizeObserver?.disconnect());

watch(
  () => [
    props.session,
    props.pixelsPerBeat,
    props.selectedIds,
    props.playheadTick,
    props.activeTrackId,
  ],
  () => draw(),
  { deep: false },
);

defineExpose({ redraw: draw });
</script>

<template>
  <div ref="viewportRef" class="relative h-full w-full overflow-hidden">
    <div
      ref="scrollRef"
      data-roll-scroll
      class="absolute inset-0 overflow-auto"
      @scroll.passive="onScroll"
    >
      <canvas
        ref="canvasRef"
        class="block cursor-crosshair select-none"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
        @dblclick="onDoubleClick"
        @contextmenu="onContextMenu"
      />
    </div>
    <canvas
      ref="overlayRef"
      class="pointer-events-none absolute left-0 top-0"
    />
  </div>
</template>
