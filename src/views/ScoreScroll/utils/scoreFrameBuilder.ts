import {
  secondsToBeat,
  xAtBeat,
  type BeatXPoint,
  type TempoSegment,
} from "./beatMap";
import type {
  BackgroundDraw,
  FlyInEffect,
  FlyOutEffect,
  GlowEffect,
  ScanlineDraw,
  ScoreFrameOptions,
  ScoreViewState,
} from "./scoreCanvasRenderer";
import type { ScoreBackgroundStyle } from "../types";
export interface ResolvedColors {
  scanlineColor: string;
  baseColor: string;
  dotColor: string;
}
export interface ScoreFrameInputs extends ResolvedColors {
  scanlinePosition: number;
  snapPosition: number;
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
  glowRange: number;
  glowIntensity: number;
  tintColor: string;
  background: ScoreBackgroundStyle;
  customColor: string;
  activated: boolean;
}
function mapScanline(inputs: ScoreFrameInputs): ScanlineDraw | null {
  return inputs.activated && inputs.showScanline
    ? { positionPct: inputs.scanlinePosition, color: inputs.scanlineColor }
    : null;
}
function mapFlyIn(
  inputs: ScoreFrameInputs,
  view: ScoreViewState,
  cssWidth: number,
): FlyInEffect | null {
  if (!(inputs.activated && inputs.showFlyIn)) return null;
  return {
    bandEdgeX:
      ((cssWidth * inputs.scanlinePosition) / 100 - view.panX) / view.zoom -
      view.contentOffsetX,
    bandWidth: inputs.flyInDuration * 3,
    distance: inputs.flyInDistance * 8,
    scatter: inputs.flyInScatter * 4,
    delay: inputs.flyInDelay * 6,
  };
}
function mapFlyOut(
  inputs: ScoreFrameInputs,
  bandEdgeX: number,
): FlyOutEffect | null {
  if (!(inputs.activated && inputs.showFlyOut)) return null;
  return {
    bandEdgeX,
    bandWidth: inputs.flyOutDuration * 3,
    distance: inputs.flyOutDistance * 8,
    scatter: inputs.flyOutScatter * 4,
    delay: inputs.flyOutDelay * 6,
  };
}
function mapBackground(inputs: ScoreFrameInputs): BackgroundDraw | null {
  if (inputs.background === "theme") {
    return { kind: "dots", base: inputs.baseColor, dot: inputs.dotColor };
  }
  if (inputs.background === "paper") {
    return { kind: "solid", base: "#f5f1e8" };
  }
  return { kind: "solid", base: inputs.customColor || "#000000" };
}
function mapGlow(
  inputs: ScoreFrameInputs,
  playheadX: number,
): GlowEffect | null {
  if (!(inputs.activated && inputs.showGlow)) return null;
  return {
    playheadX,
    range: inputs.glowRange,
    intensity: inputs.glowIntensity,
    tint: inputs.tintColor,
  };
}
export function buildFrameOptions(
  inputs: ScoreFrameInputs,
  view: ScoreViewState,
  cssWidth: number,
  cssHeight: number,
  dpr: number,
  playheadX: number,
): ScoreFrameOptions {
  const scanlineEdgeX =
    ((cssWidth * inputs.scanlinePosition) / 100 - view.panX) / view.zoom -
    view.contentOffsetX;
  return {
    view,
    cssWidth,
    cssHeight,
    dpr,
    background: mapBackground(inputs),
    scanline: mapScanline(inputs),
    flyIn: mapFlyIn(inputs, view, cssWidth),
    flyOut: mapFlyOut(inputs, scanlineEdgeX),
    glow: mapGlow(inputs, playheadX),
  };
}
export interface ExportTimelineInputs {
  timeSec: number;
  beatXMap: readonly BeatXPoint[];
  tempoMap: readonly TempoSegment[];
  zoom: number;
  cssWidth: number;
  cssHeight: number;
  scanlinePosition: number;
  snapPosition: number;
  contentHeightPx: number;
  offsetYOverride?: number;
}
function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
export function deriveViewAtTime(t: ExportTimelineInputs): {
  view: ScoreViewState;
  playheadX: number;
} {
  const beat = secondsToBeat(t.tempoMap as TempoSegment[], t.timeSec);
  const playheadX = xAtBeat(t.beatXMap as BeatXPoint[], beat);
  const visibleUnscaledW = t.cssWidth / t.zoom;
  const visibleUnscaledH = t.cssHeight / t.zoom;
  const contentOffsetX = (visibleUnscaledW * t.scanlinePosition) / 100;
  const contentOffsetY =
    t.offsetYOverride !== undefined
      ? Math.max(0, t.offsetYOverride)
      : clamp(
          (visibleUnscaledH * t.snapPosition) / 100 - t.contentHeightPx / 2,
          0,
          Math.max(0, visibleUnscaledH - t.contentHeightPx),
        );
  const anchor = (t.cssWidth * t.scanlinePosition) / 100;
  const panX = anchor - (contentOffsetX + playheadX) * t.zoom;
  const panY = 0;
  return {
    view: { panX, panY, zoom: t.zoom, contentOffsetX, contentOffsetY },
    playheadX,
  };
}
export const CAMERA_FIT_PADDING_PX = 32;
export const CAMERA_RECT_MIN_HEIGHT_PX = 64;
export function cameraDefaultRect(contentHeightPx: number): {
  width: number;
  height: number;
} {
  const height = contentHeightPx + CAMERA_FIT_PADDING_PX * 2;
  return { width: Math.round(height * (16 / 9)), height };
}
export interface CameraRect {
  width: number;
  height: number;
  top: number;
}
export const CAMERA_RECT_MAX_WIDTH_PX = 40000;
export function clampCameraRect(
  width: number,
  height: number,
  centerYPct: number,
  contentHeightPx: number,
): CameraRect {
  const w = clamp(width, CAMERA_RECT_MIN_HEIGHT_PX, CAMERA_RECT_MAX_WIDTH_PX);
  const h = clamp(
    height,
    CAMERA_RECT_MIN_HEIGHT_PX,
    Math.max(
      CAMERA_RECT_MIN_HEIGHT_PX,
      contentHeightPx + CAMERA_FIT_PADDING_PX * 2,
    ),
  );
  const rawTop = (centerYPct / 100) * contentHeightPx - h / 2;
  const top = clamp(rawTop, 0, Math.max(0, contentHeightPx - h));
  return { width: w, height: h, top };
}
export interface CameraFrameRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
export function cameraContentRect(
  playheadX: number,
  frameWidth: number,
  anchorPct: number,
  zoom: number,
  top: number,
  height: number,
): CameraFrameRect {
  const anchor = (frameWidth * anchorPct) / 100;
  const left = playheadX - anchor / zoom;
  return {
    left,
    right: left + frameWidth / zoom,
    top,
    bottom: top + height,
  };
}
