<template>
  <div
    class="relative h-full overflow-hidden"
    :class="backgroundClass"
    :style="backgroundStyle"
  >
    <!--
      谱面视口容器（Canvas 图元缓存版，见 ADR 0010）：
      - 谱面绘制在单一 canvas 上：每帧只重绘可见窗口内的图元，
        DOM 归零（SVG 解析后即从 OSMD 容器摘除），任意缩放矢量无损
      - 平移/缩放是渲染参数（ctx.setTransform），无 DOM transform 层
      - 扫描线与渐显画进 canvas（导出画面自带播放指示）
      - 拖拽：内容跟随光标 + 惯性滑行（自然衰减，无边界停止）
      - 重绘按需驱动：播放每帧、静止时仅交互/设置变化触发，无空转循环
    -->
    <div
      ref="scrollEl"
      class="absolute inset-0 overflow-hidden select-none"
      :class="dragCursorClass"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
      @contextmenu="onContextMenu"
      @wheel="onWheel"
    >
      <canvas ref="canvasEl" class="absolute left-0 top-0"></canvas>
      <!--
        OSMD 渲染容器（图元解析数据源）：
        渲染产出的 SVG 节点被解析为图元后立即从 DOM 摘除，此容器常态为空。
        固定定位移出屏幕且保持非 display:none——OSMD/VexFlow 的
        getBBox/measureText 需要元素参与布局才能度量。
      -->
      <div ref="osmdEl" class="score-osmd-source" aria-hidden="true"></div>
    </div>

    <div
      class="absolute right-3 bottom-3 z-10 flex items-center gap-1 rounded-xl border border-base-content/10 bg-base-100/90 px-1 py-1"
    >
      <button
        class="btn btn-xs btn-circle btn-ghost"
        :title="t('scoreScroll.appearance.title')"
        :aria-label="'zoom-out'"
        @click="emit('update:zoom', zoomBy(zoom, 1 / ZOOM_STEP_FACTOR))"
      >
        <Icon name="minus" :size="14" aria-hidden="true" />
      </button>
      <span
        class="min-w-14 text-center text-xs tabular-nums text-base-content/70"
      >
        {{ zoomLabel }}
      </span>
      <button
        class="btn btn-xs btn-circle btn-ghost"
        :aria-label="'zoom-in'"
        @click="emit('update:zoom', zoomBy(zoom, ZOOM_STEP_FACTOR))"
      >
        <Icon name="plus" :size="14" aria-hidden="true" />
      </button>
      <button
        class="btn btn-xs btn-circle btn-ghost"
        :title="t('scoreScroll.appearance.resetView')"
        :aria-label="'reset-view'"
        @click="resetView"
      >
        <Icon name="reset" :size="14" aria-hidden="true" />
      </button>
    </div>

    <div
      v-if="loading"
      class="absolute inset-0 z-20 flex items-center justify-center bg-base-100"
    >
      <LoadingSpinner :label="t('scoreScroll.source.parsing')" />
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import LoadingSpinner from "@/components/common/LoadingSpinner.vue";
import Icon from "@/components/Icon/Icon.vue";
import type { PrimitiveIndex } from "../utils/primitives";
import {
  backingStoreSize,
  drawScoreFrame,
  type ScoreContext2D,
} from "../utils/scoreCanvasRenderer";
import {
  buildFrameOptions,
  CAMERA_RECT_MAX_WIDTH_PX,
  CAMERA_RECT_MIN_HEIGHT_PX,
  type CameraFrameRect,
  type ScoreFrameInputs,
} from "../utils/scoreFrameBuilder";
import type { ScoreBackgroundStyle, ScorePlaybackState } from "../types";
const props = defineProps<{
  zoom: number;
  scanlinePosition: number;
  showScanline: boolean;
  showFlyIn: boolean;
  flyInDistance: number;
  flyInScatter: number;
  flyInDelay: number;
  flyInDuration: number;
  showFlyOut: boolean;
  flyOutDistance: number;
  flyOutScatter: number;
  flyOutDelay: number;
  flyOutDuration: number;
  showGlow: boolean;
  glowFullBand: boolean;
  playheadX: number;
  playheadY: number;
  glowRange: number;
  glowIntensity: number;
  tintColor: string;
  background: ScoreBackgroundStyle;
  customColor: string;
  cameraRect?: CameraFrameRect | null;
  showCameraOverlay?: boolean;
  dark: boolean;
  primitives: PrimitiveIndex;
  primitivesVersion: number;
  loading: boolean;
  playbackState: ScorePlaybackState;
  suspended?: boolean;
}>();
const emit = defineEmits<{
  "update:zoom": [value: number];
  "camera-update": [value: { width: number; height: number; top: number }];
}>();
const { t } = useI18n();
const scrollEl = ref<HTMLElement>();
const canvasEl = ref<HTMLCanvasElement>();
const osmdEl = ref<HTMLElement>();
const ZOOM_MIN = 0.01;
const ZOOM_MAX = 50;
const ZOOM_STEP_FACTOR = 1;
function clampZoom(v: number): number {
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, v));
}
function zoomBy(current: number, factor: number): number {
  return clampZoom(current * factor);
}
let pendingReset = false;
function resetView(): void {
  cancelAnimationFrame(momentumRaf);
  cancelAnimationFrame(moveRaf);
  moveRaf = 0;
  velocityX = 0;
  velocityY = 0;
  if (props.zoom === 1) {
    scrollToStart();
    return;
  }
  pendingReset = true;
  emit("update:zoom", 1);
}
function onKeyDown(e: KeyboardEvent): void {
  if (e.key !== "0" || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = e.target as HTMLElement | null;
  if (
    el &&
    (el.tagName === "INPUT" ||
      el.tagName === "TEXTAREA" ||
      el.tagName === "SELECT" ||
      el.isContentEditable)
  ) {
    return;
  }
  resetView();
}
const zoomLabel = computed(() => {
  const pct = props.zoom * 100;
  if (pct >= 10) return `${Math.round(pct)}%`;
  return `${pct.toFixed(pct >= 1 ? 1 : 2)}%`;
});
function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
let contentOffsetX = 0;
let contentOffsetY = 0;
let viewportW = 0;
let viewportH = 0;
let explicitContentHeight = 0;
let backingW = 0;
let backingH = 0;
const backgroundClass = computed(
  (): string =>
    ({
      theme: "bg-base-300",
      paper: "bg-[#f5f1e8]",
      custom: "",
    })[props.background] ?? "bg-base-300",
);
const backgroundStyle = computed(() =>
  props.background === "custom"
    ? { backgroundColor: props.customColor || "#000000" }
    : undefined,
);
function syncContentSize(
  _explicitWidth?: number,
  explicitHeight?: number,
): void {
  const scroller = scrollEl.value;
  const canvas = canvasEl.value;
  if (!scroller || !canvas) return;
  if (explicitHeight !== undefined && explicitHeight > 0) {
    explicitContentHeight = explicitHeight;
  }
  viewportW = scroller.clientWidth;
  viewportH = scroller.clientHeight;
  const visibleUnscaledW = viewportW / props.zoom;
  const visibleUnscaledH = viewportH / props.zoom;
  const scanPct = clamp(props.scanlinePosition, 0, 100);
  contentOffsetX = (visibleUnscaledW * scanPct) / 100;
  // 垂直方向默认将谱面整体居中（播放时的逐行跟随由 scrollToContentY 驱动）
  contentOffsetY = clamp(
    (visibleUnscaledH - explicitContentHeight) / 2,
    0,
    Math.max(0, visibleUnscaledH - explicitContentHeight),
  );
  const size = backingStoreSize(
    viewportW,
    viewportH,
    window.devicePixelRatio || 1,
    backingW,
    backingH,
  );
  if (size) {
    backingW = size.width;
    backingH = size.height;
    canvas.width = size.width;
    canvas.height = size.height;
    canvas.style.width = `${viewportW}px`;
    canvas.style.height = `${viewportH}px`;
  }
}
let renderRaf = 0;
let dirty = false;
function requestRender(): void {
  if (props.suspended) return;
  dirty = true;
  if (!renderRaf) {
    renderRaf = requestAnimationFrame(renderFrame);
  }
}
function renderFrame(): void {
  renderRaf = 0;
  if (!dirty) return;
  dirty = false;
  drawNow();
}
function drawNow(): void {
  const canvas = canvasEl.value;
  const ctx = canvas?.getContext("2d") as ScoreContext2D | null;
  if (!canvas || !ctx) return;
  const inputs: ScoreFrameInputs = {
    scanlinePosition: props.scanlinePosition,
    showScanline: props.showScanline,
    showFlyIn: props.showFlyIn,
    flyInDistance: props.flyInDistance,
    flyInScatter: props.flyInScatter,
    flyInDelay: props.flyInDelay,
    flyInDuration: props.flyInDuration,
    showFlyOut: props.showFlyOut,
    flyOutDistance: props.flyOutDistance,
    flyOutScatter: props.flyOutScatter,
    flyOutDelay: props.flyOutDelay,
    flyOutDuration: props.flyOutDuration,
    showGlow: props.showGlow,
    glowRange: props.glowRange,
    glowIntensity: props.glowIntensity,
    glowFullBand: props.glowFullBand,
    tintColor: props.tintColor,
    background: props.background,
    customColor: props.customColor,
    scanlineColor: colorPrimary,
    baseColor: base300Color,
    dotColor: baseContentColor,
    activated: props.primitives.items.length > 0,
  };
  drawScoreFrame(
    ctx,
    props.primitives,
    buildFrameOptions(
      inputs,
      {
        panX: panX.value,
        panY: panY.value,
        zoom: props.zoom,
        contentOffsetX,
        contentOffsetY,
      },
      viewportW,
      viewportH,
      window.devicePixelRatio || 1,
      props.playheadX,
    ),
  );
  const cam = props.showCameraOverlay ? props.cameraRect : null;
  if (cam) {
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const x0 = panX.value + (contentOffsetX + cam.left) * props.zoom;
    const x1 = panX.value + (contentOffsetX + cam.right) * props.zoom;
    const y0 = panY.value + (contentOffsetY + cam.top) * props.zoom;
    const y1 = panY.value + (contentOffsetY + cam.bottom) * props.zoom;
    const lx = Math.max(0, x0);
    const rx = Math.min(viewportW, x1);
    const ty = Math.max(0, y0);
    const by = Math.min(viewportH, y1);
    ctx.fillStyle = "rgba(127, 127, 135, 0.45)";
    if (x0 > 0) ctx.fillRect(0, 0, Math.min(x0, viewportW), viewportH);
    if (x1 < viewportW) ctx.fillRect(rx, 0, viewportW - rx, viewportH);
    if (rx > lx) {
      if (y0 > 0) ctx.fillRect(lx, 0, rx - lx, Math.min(y0, viewportH));
      if (y1 < viewportH) ctx.fillRect(lx, by, rx - lx, viewportH - by);
      if (by > ty && rx > lx) {
        ctx.strokeStyle = colorPrimary;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(lx + 0.75, ty + 0.75, rx - lx - 1.5, by - ty - 1.5);
        ctx.setLineDash([]);
      }
    }
  }
}
const panX = ref(0);
const panY = ref(0);
function scrollToContentX(x: number, anchorOffsetPx: number): void {
  followTargetX = x;
  followAnchorX = anchorOffsetPx;
  ensureFollowLoop();
}
// —— 播放跟随：水平锚定扫描线、垂直居中当前播放位置，缓动逼近目标 ——
// 用户拖拽/缩放后接管 2s，期间跟随暂停，之后随播放自动恢复
const FOLLOW_RESUME_MS = 2000;
const FOLLOW_EASE = 0.18;
const FOLLOW_EPS_PX = 0.5;
let followTargetX: number | null = null;
let followAnchorX = 0;
let followTargetY: number | null = null;
let followSuspendedUntil = 0;
let followRaf = 0;
function suspendFollow(): void {
  followSuspendedUntil = performance.now() + FOLLOW_RESUME_MS;
}
function easeFollowStep(): void {
  followRaf = 0;
  if (
    (followTargetX === null && followTargetY === null) ||
    performance.now() < followSuspendedUntil ||
    props.suspended
  ) {
    return; // 被接管/挂起：停止缓动，等待下一次 scrollToContentX/Y 重启
  }
  let settled = true;
  if (followTargetX !== null) {
    const target =
      followAnchorX - (contentOffsetX + followTargetX) * props.zoom;
    const delta = target - panX.value;
    if (Math.abs(delta) < FOLLOW_EPS_PX) {
      panX.value = target;
    } else {
      panX.value += delta * FOLLOW_EASE;
      settled = false;
    }
  }
  if (followTargetY !== null) {
    const target = viewportH / 2 - (contentOffsetY + followTargetY) * props.zoom;
    const delta = target - panY.value;
    if (Math.abs(delta) < FOLLOW_EPS_PX) {
      panY.value = target;
    } else {
      panY.value += delta * FOLLOW_EASE;
      settled = false;
    }
  }
  requestRender();
  if (!settled) {
    followRaf = requestAnimationFrame(easeFollowStep);
  }
}
function ensureFollowLoop(): void {
  if (!followRaf) {
    followRaf = requestAnimationFrame(easeFollowStep);
  }
}
function scrollToContentY(y: number): void {
  followTargetY = y;
  ensureFollowLoop();
}
function getViewportWidth(): number {
  return viewportW;
}
function scrollToStart(): void {
  followTargetX = null;
  followTargetY = null;
  const anchor = (viewportW * props.scanlinePosition) / 100;
  panX.value = anchor - contentOffsetX * props.zoom;
  panY.value = 0;
  requestRender();
}
function onWheel(e: WheelEvent): void {
  e.preventDefault();
  cancelAnimationFrame(momentumRaf);
  cancelAnimationFrame(moveRaf);
  moveRaf = 0;
  suspendFollow();
  const scroller = scrollEl.value;
  if (!scroller) return;
  const oldZoom = props.zoom;
  // 乘性缩放（d3-zoom 模式）：exp(-ΔY·k)，deltaMode 归一化后限幅，任意倍率下手感一致
  const next = clampZoom(oldZoom * Math.exp(-normalizeWheelDelta(e) * 0.0022));
  if (next === oldZoom) return;
  const rect = scroller.getBoundingClientRect();
  const anchorPx = e.clientX - rect.left;
  const anchorPy = e.clientY - rect.top;
  const contentX = (anchorPx - panX.value) / oldZoom - contentOffsetX;
  const contentY = (anchorPy - panY.value) / oldZoom - contentOffsetY;
  emit("update:zoom", next);
  panX.value = anchorPx - (contentOffsetX + contentX) * next;
  panY.value = anchorPy - (contentOffsetY + contentY) * next;
  requestRender();
}
const WHEEL_DELTA_CLAMP = 240;
function normalizeWheelDelta(e: WheelEvent): number {
  let d = e.deltaY;
  if (e.deltaMode === 1) d *= 16; // 行模式（Firefox 滚轮）
  else if (e.deltaMode === 2) d *= scrollEl.value?.clientHeight || 800; // 页模式
  return clamp(d, -WHEEL_DELTA_CLAMP, WHEEL_DELTA_CLAMP); // 抑制触控板惯性飞跳
}
let colorPrimary = "#3b82f6";
let baseContentColor = "#52525b";
let base300Color = "#d4d4d8";
function resolveCssColor(varName: string): string {
  const scroller = scrollEl.value;
  if (!scroller) return "";
  const raw = getComputedStyle(scroller).getPropertyValue(varName).trim();
  return raw || "";
}
function refreshOverlayColors(): void {
  colorPrimary = resolveCssColor("--color-primary") || colorPrimary;
  baseContentColor =
    resolveCssColor("--color-base-content") || baseContentColor;
  base300Color = resolveCssColor("--color-base-300") || base300Color;
}
const isDragging = ref(false);
const CAMERA_CURSOR: Record<string, string> = {
  move: "cursor-move",
  left: "cursor-ew-resize",
  right: "cursor-ew-resize",
  top: "cursor-ns-resize",
  bottom: "cursor-ns-resize",
};
const dragCursorClass = computed(() => {
  if (isDragging.value) return "cursor-grabbing";
  if (cameraZone.value) return CAMERA_CURSOR[cameraZone.value];
  if (cameraHoverZone.value) return CAMERA_CURSOR[cameraHoverZone.value];
  return "cursor-grab";
});
type CameraZone = "move" | "left" | "right" | "top" | "bottom";
const CAMERA_HIT_PX = 8;
const cameraZone = ref<CameraZone | null>(null);
const cameraHoverZone = ref<CameraZone | null>(null);
let cameraDragRect: CameraFrameRect | null = null;
let cameraGrabTopOffset = 0;
let cameraDragPointerId: number | null = null;
function cameraScreenRect(): {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
} | null {
  const cam = props.showCameraOverlay ? props.cameraRect : null;
  if (!cam) return null;
  return {
    x0: panX.value + (contentOffsetX + cam.left) * props.zoom,
    x1: panX.value + (contentOffsetX + cam.right) * props.zoom,
    y0: panY.value + (contentOffsetY + cam.top) * props.zoom,
    y1: panY.value + (contentOffsetY + cam.bottom) * props.zoom,
  };
}
function screenToContentPoint(
  mx: number,
  my: number,
): {
  x: number;
  y: number;
} {
  return {
    x: (mx - panX.value) / props.zoom - contentOffsetX,
    y: (my - panY.value) / props.zoom - contentOffsetY,
  };
}
function hitTestCamera(mx: number, my: number): CameraZone | null {
  const r = cameraScreenRect();
  if (!r) return null;
  // 取景矩形已覆盖整个视口时不再命中（否则满屏矩形会吞掉谱面拖拽）
  if (r.x0 <= 0 && r.y0 <= 0 && r.x1 >= viewportW && r.y1 >= viewportH) {
    return null;
  }
  const { x0, x1, y0, y1 } = r;
  const nearL = Math.abs(mx - x0) <= CAMERA_HIT_PX;
  const nearR = Math.abs(mx - x1) <= CAMERA_HIT_PX;
  const nearT = Math.abs(my - y0) <= CAMERA_HIT_PX;
  const nearB = Math.abs(my - y1) <= CAMERA_HIT_PX;
  const withinX = mx >= x0 - CAMERA_HIT_PX && mx <= x1 + CAMERA_HIT_PX;
  const withinY = my >= y0 - CAMERA_HIT_PX && my <= y1 + CAMERA_HIT_PX;
  if (nearT && withinX) return "top";
  if (nearB && withinX) return "bottom";
  if (nearL && withinY) return "left";
  if (nearR && withinY) return "right";
  if (mx > x0 && mx < x1 && my > y0 && my < y1) return "move";
  return null;
}
function onCameraDragStart(e: PointerEvent): void {
  const scroller = scrollEl.value;
  const cam = props.cameraRect;
  if (!scroller || !cam) return;
  const rect = scroller.getBoundingClientRect();
  const p = screenToContentPoint(e.clientX - rect.left, e.clientY - rect.top);
  cameraZone.value = hitTestCamera(e.clientX - rect.left, e.clientY - rect.top);
  if (!cameraZone.value) return;
  cameraDragPointerId = e.pointerId;
  cameraDragRect = { ...cam };
  cameraGrabTopOffset = p.y - cam.top;
  cancelAnimationFrame(momentumRaf);
  cancelAnimationFrame(moveRaf);
  moveRaf = 0;
  scroller.setPointerCapture(e.pointerId);
}
function onCameraDragMove(e: PointerEvent): void {
  const scroller = scrollEl.value;
  const start = cameraDragRect;
  if (
    !scroller ||
    !start ||
    !cameraZone.value ||
    e.pointerId !== cameraDragPointerId
  )
    return;
  const rect = scroller.getBoundingClientRect();
  const p = screenToContentPoint(e.clientX - rect.left, e.clientY - rect.top);
  let width = start.right - start.left;
  let height = start.bottom - start.top;
  let top = start.top;
  const s = clamp(props.scanlinePosition, 1, 99) / 100;
  switch (cameraZone.value) {
    case "move":
      top = p.y - cameraGrabTopOffset;
      break;
    case "top": {
      top = p.y;
      height = start.bottom - top;
      if (height < CAMERA_RECT_MIN_HEIGHT_PX) {
        height = CAMERA_RECT_MIN_HEIGHT_PX;
        top = start.bottom - height;
      }
      break;
    }
    case "bottom":
      height = Math.max(CAMERA_RECT_MIN_HEIGHT_PX, p.y - start.top);
      break;
    case "left":
      width = Math.max(CAMERA_RECT_MIN_HEIGHT_PX, (props.playheadX - p.x) / s);
      break;
    case "right":
      width = Math.max(
        CAMERA_RECT_MIN_HEIGHT_PX,
        (p.x - props.playheadX) / (1 - s),
      );
      break;
  }
  width = Math.min(width, CAMERA_RECT_MAX_WIDTH_PX);
  cameraDragRect = {
    left: start.left,
    right: start.left + width,
    top,
    bottom: top + height,
  };
  emit("camera-update", { width, height, top });
}
let dragPointerId: number | null = null;
let dragButton = 0;
let dragStartX = 0;
let dragStartY = 0;
let dragStartPanX = 0;
let dragStartPanY = 0;
let dragMoved = false;
let pendingDx = 0;
let pendingDy = 0;
let moveRaf = 0;
let lastSampleTime = 0;
let lastAppliedDx = 0;
let lastAppliedDy = 0;
let velocityX = 0;
let velocityY = 0;
let momentumRaf = 0;
function applyPendingMove(): void {
  moveRaf = 0;
  if (!isDragging.value) return;
  panX.value = dragStartPanX + pendingDx;
  panY.value = dragStartPanY + pendingDy;
  requestRender();
  const now = performance.now();
  const dt = Math.max(1, now - lastSampleTime);
  velocityX = velocityX * 0.7 + ((pendingDx - lastAppliedDx) / dt) * 0.3;
  velocityY = velocityY * 0.7 + ((pendingDy - lastAppliedDy) / dt) * 0.3;
  lastAppliedDx = pendingDx;
  lastAppliedDy = pendingDy;
  lastSampleTime = now;
}
function applyMomentum(): void {
  if (Math.abs(velocityX) < 0.05 && Math.abs(velocityY) < 0.05) return;
  const decay = 0.95;
  const step = (): void => {
    velocityX *= decay;
    velocityY *= decay;
    panX.value += velocityX * 16;
    panY.value += velocityY * 16;
    requestRender();
    if (Math.abs(velocityX) > 0.02 || Math.abs(velocityY) > 0.02) {
      momentumRaf = requestAnimationFrame(step);
    }
  };
  momentumRaf = requestAnimationFrame(step);
}
function suppressClick(e: MouseEvent): void {
  e.preventDefault();
  e.stopPropagation();
  window.removeEventListener("click", suppressClick, true);
}
function onPointerDown(e: PointerEvent): void {
  if (e.pointerType !== "mouse") return;
  if (e.button !== 0 && e.button !== 2) return;
  if (props.playbackState === "playing") {
    suspendFollow(); // 手动接管：暂停垂直跟随
  } else {
    followTargetY = null;
  }
  const scroller = scrollEl.value;
  if (!scroller) return;
  if (e.button === 0 && props.showCameraOverlay && props.cameraRect) {
    onCameraDragStart(e);
    if (cameraZone.value) return;
  }
  cancelAnimationFrame(momentumRaf);
  cancelAnimationFrame(moveRaf);
  moveRaf = 0;
  dragPointerId = e.pointerId;
  dragButton = e.button;
  dragStartX = e.clientX;
  dragStartY = e.clientY;
  dragStartPanX = panX.value;
  dragStartPanY = panY.value;
  dragMoved = false;
  pendingDx = 0;
  pendingDy = 0;
  lastAppliedDx = 0;
  lastAppliedDy = 0;
  lastSampleTime = performance.now();
  velocityX = 0;
  velocityY = 0;
  isDragging.value = true;
  scroller.setPointerCapture(e.pointerId);
}
function onPointerMove(e: PointerEvent): void {
  if (cameraZone.value) {
    onCameraDragMove(e);
    return;
  }
  if (
    props.showCameraOverlay &&
    props.cameraRect &&
    e.pointerType === "mouse" &&
    dragPointerId === null
  ) {
    const scroller = scrollEl.value;
    if (scroller) {
      const rect = scroller.getBoundingClientRect();
      cameraHoverZone.value = hitTestCamera(
        e.clientX - rect.left,
        e.clientY - rect.top,
      );
    }
  }
  if (dragPointerId !== e.pointerId || !isDragging.value) return;
  pendingDx = e.clientX - dragStartX;
  pendingDy = e.clientY - dragStartY;
  if (!dragMoved && (Math.abs(pendingDx) > 3 || Math.abs(pendingDy) > 3)) {
    dragMoved = true;
  }
  if (!dragMoved) return;
  if (!moveRaf) {
    moveRaf = requestAnimationFrame(applyPendingMove);
  }
}
function onPointerUp(e: PointerEvent): void {
  if (cameraZone.value && e.pointerId === cameraDragPointerId) {
    scrollEl.value?.releasePointerCapture(e.pointerId);
    cameraZone.value = null;
    cameraDragPointerId = null;
    cameraDragRect = null;
    return;
  }
  if (dragPointerId !== e.pointerId) return;
  const scroller = scrollEl.value;
  dragPointerId = null;
  scroller?.releasePointerCapture(e.pointerId);
  if (moveRaf) {
    cancelAnimationFrame(moveRaf);
    moveRaf = 0;
    applyPendingMove();
  }
  isDragging.value = false;
  if (dragMoved && e.button === 0) {
    window.addEventListener("click", suppressClick, {
      capture: true,
      once: true,
    });
  }
  applyMomentum();
}
function onPointerCancel(e: PointerEvent): void {
  if (cameraZone.value && e.pointerId === cameraDragPointerId) {
    scrollEl.value?.releasePointerCapture(e.pointerId);
    cameraZone.value = null;
    cameraDragPointerId = null;
    cameraDragRect = null;
    return;
  }
  if (dragPointerId !== e.pointerId) return;
  const scroller = scrollEl.value;
  dragPointerId = null;
  isDragging.value = false;
  if (moveRaf) {
    cancelAnimationFrame(moveRaf);
    moveRaf = 0;
  }
  scroller?.releasePointerCapture(e.pointerId);
  velocityX = 0;
  velocityY = 0;
}
function onContextMenu(e: MouseEvent): void {
  if (isDragging.value && dragButton === 2) {
    e.preventDefault();
    return;
  }
  if (dragMoved) {
    e.preventDefault();
    dragMoved = false;
  }
}
let resizeObserver: ResizeObserver | undefined;
function attachObserver(): void {
  const scroller = scrollEl.value;
  if (!scroller || resizeObserver) return;
  resizeObserver = new ResizeObserver(() => {
    syncContentSize();
    refreshOverlayColors();
    requestRender();
  });
  resizeObserver.observe(scroller);
}
watch(
  [scrollEl, () => props.scanlinePosition],
  () => {
    syncContentSize();
    refreshOverlayColors();
    attachObserver();
    requestRender();
  },
  { flush: "post" },
);
watch(
  () => props.zoom,
  () => {
    syncContentSize();
    if (pendingReset) {
      pendingReset = false;
      scrollToStart();
    }
    requestRender();
  },
);
watch(
  [
    () => props.background,
    () => props.customColor,
    () => props.dark,
    () => props.showScanline,
    () => props.playbackState,
    () => props.showFlyIn,
    () => props.flyInDistance,
    () => props.flyInScatter,
    () => props.flyInDelay,
    () => props.flyInDuration,
    () => props.showFlyOut,
    () => props.flyOutDistance,
    () => props.flyOutScatter,
    () => props.flyOutDelay,
    () => props.flyOutDuration,
    () => props.showGlow,
    () => props.playheadX,
    () => props.playheadY,
    () => props.glowRange,
    () => props.glowIntensity,
    () => props.glowFullBand,
    () => props.tintColor,
    () => props.cameraRect,
  ],
  () => {
    refreshOverlayColors();
    requestRender();
  },
);
watch(
  () => props.primitivesVersion,
  () => requestRender(),
);
watch(
  () => props.suspended,
  (suspended) => {
    if (!suspended) requestRender();
  },
);
onMounted(() => {
  window.addEventListener("keydown", onKeyDown);
});
onUnmounted(() => {
  window.removeEventListener("keydown", onKeyDown);
  resizeObserver?.disconnect();
  resizeObserver = undefined;
  cancelAnimationFrame(momentumRaf);
  cancelAnimationFrame(moveRaf);
  cancelAnimationFrame(renderRaf);
  cancelAnimationFrame(followRaf);
  window.removeEventListener("click", suppressClick, true);
});
defineExpose({
  scrollEl,
  osmdEl,
  scrollToContentX,
  scrollToContentY,
  getViewportWidth,
  scrollToStart,
  syncContentSize,
});
</script>
<style scoped>
.score-osmd-source {
  position: fixed;
  left: -100000px;
  top: 0;
  width: 0;
  height: 0;
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
}
.score-osmd-source :deep(svg) {
  position: absolute;
  left: -100000px;
  top: 0;
}
</style>
