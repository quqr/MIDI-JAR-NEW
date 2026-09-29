import type { PrimitiveIndex, ScorePrimitive } from "./primitives";
export type ScoreContext2D = Pick<
  CanvasRenderingContext2D,
  | "setTransform"
  | "clearRect"
  | "fill"
  | "stroke"
  | "fillText"
  | "fillRect"
  | "beginPath"
  | "moveTo"
  | "lineTo"
  | "fillStyle"
  | "strokeStyle"
  | "lineWidth"
  | "globalAlpha"
  | "font"
  | "textAlign"
  | "textBaseline"
  | "shadowBlur"
  | "shadowColor"
  | "save"
  | "restore"
  | "translate"
  | "strokeRect"
  | "setLineDash"
>;
export interface ScoreViewState {
  panX: number;
  panY: number;
  zoom: number;
  contentOffsetX: number;
  contentOffsetY: number;
}
export interface ScanlineDraw {
  positionPct: number;
  color: string;
}
export interface BackgroundDraw {
  kind: "dots" | "solid";
  base: string;
  dot?: string;
}
export interface FlyInEffect {
  bandEdgeX: number;
  bandWidth: number;
  distance: number;
  scatter: number;
  delay: number;
}
export interface FlyOutEffect {
  bandEdgeX: number;
  bandWidth: number;
  distance: number;
  scatter: number;
  delay: number;
}
export interface GlowEffect {
  playheadX: number;
  range: number;
  intensity: number;
  fullBand: boolean;
  tint: string;
}
export interface ScoreFrameOptions {
  view: ScoreViewState;
  cssWidth: number;
  cssHeight: number;
  dpr: number;
  background: BackgroundDraw | null;
  scanline: ScanlineDraw | null;
  flyIn: FlyInEffect | null;
  flyOut: FlyOutEffect | null;
  glow: GlowEffect | null;
}
const CULL_MARGIN_PX = 160;
const FLY_IN_MIN_OFFSET_PX = 50;
const MAX_FLY_IN_PRIMITIVES = 2500;
const STAFF_LINE_MAX_H = 4;
const STAFF_LINE_MIN_W = 60;
function isStaffLinePrimitive(p: ScorePrimitive): boolean {
  return p.w >= STAFF_LINE_MIN_W && p.h <= STAFF_LINE_MAX_H;
}
function isGlowEligible(p: ScorePrimitive): boolean {
  return p.kind === "path" && p.notehead === true;
}
function isGlowTinted(
  p: ScorePrimitive,
  fullBand: boolean,
): boolean {
  // fullBand：整带染色（谱线除外）；默认仅符头
  return fullBand ? !isStaffLinePrimitive(p) : isGlowEligible(p);
}
const DOT_GRID_SPACING_PX = 20;
const DOT_MIN_SCREEN_SPACING_PX = 16;
const DOT_SIZE_PX = 1.2;
const DOT_ALPHA = 0.16;
function drawDotGrid(
  ctx: ScoreContext2D,
  view: ScoreViewState,
  cssWidth: number,
  cssHeight: number,
  dotColor: string,
): void {
  const spacing = DOT_GRID_SPACING_PX * view.zoom;
  const k = Math.max(1, Math.ceil(DOT_MIN_SCREEN_SPACING_PX / spacing));
  const step = DOT_GRID_SPACING_PX * k; // 世界 px 步长（k 的整数倍）
  const wx0 = (0 - view.panX) / view.zoom - view.contentOffsetX;
  const wx1 = (cssWidth - view.panX) / view.zoom - view.contentOffsetX;
  const wy0 = (0 - view.panY) / view.zoom - view.contentOffsetY;
  const wy1 = (cssHeight - view.panY) / view.zoom - view.contentOffsetY;
  const i0 = Math.ceil(wx0 / step);
  const i1 = Math.floor(wx1 / step);
  const j0 = Math.ceil(wy0 / step);
  const j1 = Math.floor(wy1 / step);
  ctx.fillStyle = dotColor;
  ctx.globalAlpha = DOT_ALPHA;
  for (let ix = i0; ix <= i1; ix++) {
    const sx = view.panX + (view.contentOffsetX + ix * step) * view.zoom;
    for (let jy = j0; jy <= j1; jy++) {
      const sy = view.panY + (view.contentOffsetY + jy * step) * view.zoom;
      ctx.fillRect(sx, sy, DOT_SIZE_PX, DOT_SIZE_PX);
    }
  }
  ctx.globalAlpha = 1;
}
function fontString(p: Extract<ScorePrimitive, { kind: "text" }>): string {
  return `${p.fontStyle} ${p.fontWeight} ${p.fontSizePx}px ${p.fontFamily}`.trim();
}
export function hash01(seed: number): number {
  let h = (seed | 0) + 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
export function smoothstep01(r: number): number {
  const c = r < 0 ? 0 : r > 1 ? 1 : r;
  return c * c * (3 - 2 * c);
}
function screenToContentX(screenX: number, view: ScoreViewState): number {
  return (screenX - view.panX) / view.zoom - view.contentOffsetX;
}
const TINT_QUANT = 24;
const tintCache = new Map<string, string>();
const TINT_CACHE_MAX = 2048;
function parseHex(color: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})(?:[0-9a-f]{2})?$/i.exec(
    color.trim(),
  );
  if (!m) return null;
  return [
    parseInt(m[1] as string, 16),
    parseInt(m[2] as string, 16),
    parseInt(m[3] as string, 16),
  ];
}
function mixHexColors(
  base: string,
  highlight: string,
  t: number,
): string | null {
  if (t <= 0) return base;
  const pa = parseHex(base);
  if (!pa) return null; // 非 hex 基色一律不染（含 t=1 满强度）
  if (t >= 1) return highlight;
  const pb = parseHex(highlight);
  if (!pb) return null;
  const q = Math.round(t * TINT_QUANT);
  if (q <= 0) return base;
  const key = `${base}|${highlight}|${q}`;
  const hit = tintCache.get(key);
  if (hit !== undefined) return hit;
  const f = q / TINT_QUANT;
  const mixed = `rgb(${Math.round(pa[0] + (pb[0]! - pa[0]!) * f)},${Math.round(pa[1] + (pb[1]! - pa[1]!) * f)},${Math.round(pa[2] + (pb[2]! - pa[2]!) * f)})`;
  if (tintCache.size >= TINT_CACHE_MAX) tintCache.clear();
  tintCache.set(key, mixed);
  return mixed;
}
function tintStrength(
  p: ScorePrimitive,
  glow: GlowEffect,
  playheadX: number,
): number {
  const dx = p.x + p.w / 2 - playheadX;
  const r = 1 - Math.abs(dx) / glow.range;
  if (r <= 0) return 0;
  return glow.intensity * smoothstep01(r);
}
export function drawScoreFrame(
  ctx: ScoreContext2D,
  index: PrimitiveIndex,
  opts: ScoreFrameOptions,
): void {
  const { view, cssWidth, cssHeight, dpr } = opts;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssWidth, cssHeight);
  const bg = opts.background;
  if (bg) {
    ctx.fillStyle = bg.base;
    ctx.fillRect(0, 0, cssWidth, cssHeight);
    if (bg.kind === "dots" && bg.dot) {
      drawDotGrid(ctx, view, cssWidth, cssHeight, bg.dot);
    }
  }
  const zx = dpr * view.zoom;
  const ty = dpr * (view.panY + view.contentOffsetY * view.zoom);
  const tx = dpr * (view.panX + view.contentOffsetX * view.zoom);
  ctx.setTransform(zx, 0, 0, zx, tx, ty);
  const x0 = (0 - view.panX) / view.zoom - view.contentOffsetX - CULL_MARGIN_PX;
  const x1 =
    (cssWidth - view.panX) / view.zoom - view.contentOffsetX + CULL_MARGIN_PX;
  const flyIn = opts.flyIn;
  const flyOut = opts.flyOut;
  const glow = opts.glow;
  const edgeX =
    flyIn || flyOut
      ? screenToContentX(
          (cssWidth * (opts.scanline?.positionPct ?? 50)) / 100,
          view,
        )
      : Number.POSITIVE_INFINITY;
  const band = flyIn ? Math.max(1, flyIn.bandWidth) : 1;
  const outBand = flyOut ? Math.max(1, flyOut.bandWidth) : 1;
  const playheadX = glow ? glow.playheadX : 0;
  const items = index.items;
  const visible = index.queryVisible(x0, x1);
  let degraded = false;
  if (flyIn || flyOut) {
    let inBand = 0;
    for (let k = 0; k < visible.length; k++) {
      const p = items[visible[k] as number];
      if (isStaffLinePrimitive(p)) continue;
      const dist = p.x - edgeX;
      const inFlyIn = flyIn && dist > 0 && dist < band + flyIn.delay;
      const inFlyOut = flyOut && dist < 0 && -dist < outBand + flyOut.delay;
      if (inFlyIn || inFlyOut) {
        if (++inBand > MAX_FLY_IN_PRIMITIVES) {
          degraded = true;
          break;
        }
      }
    }
  }
  let lastAlpha = 1;
  let lastFill = "";
  let lastStroke = "";
  let lastFont = "";
  let lastAlign = "";
  for (let k = 0; k < visible.length; k++) {
    const p = items[visible[k] as number];
    let ease = 1;
    let ox = 0;
    let oy = 0;
    let skip = false;
    if (!isStaffLinePrimitive(p)) {
      const dist = p.x - edgeX; // 距扫描线的内容距离（右侧为正，未播放）
      if (flyIn) {
        if (dist > band + flyIn.delay) skip = true; // 飞入带远端之外：未显现
        else if (dist > 0) {
          const u = 1 - (dist - hash01(p.seq) * flyIn.delay) / band;
          if (u <= 0) skip = true; // 仍在自身延迟区，尚未起步
          else if (u < 1) {
            ease = 1 - (1 - u) ** 3;
            if (!degraded) {
              ox =
                (hash01(p.seq + 0x27d4eb2f) * flyIn.distance +
                  FLY_IN_MIN_OFFSET_PX) *
                (1 - ease);
              oy =
                (hash01(p.seq + 0x1b873593) - 0.5) * flyIn.scatter * (1 - ease);
            }
          }
        }
      }
      if (flyOut && !skip) {
        const outDist = -dist; // 已越过扫描线的距离（左侧为正）
        if (outDist > outBand + flyOut.delay) skip = true; // 完全飞出
        else if (outDist > 0) {
          const raw =
            (outDist - hash01(p.seq + 0x9e3779b9) * flyOut.delay) / outBand;
          if (raw >= 1) skip = true;
          else if (raw > 0) {
            const flyE = 1 - (1 - raw) ** 3;
            ease = 1 - flyE;
            if (!degraded) {
              ox =
                -(
                  hash01(p.seq + 0x85ebca6b) * flyOut.distance +
                  FLY_IN_MIN_OFFSET_PX
                ) * flyE;
              oy = (hash01(p.seq + 0xc2b2ae35) - 0.5) * flyOut.scatter * flyE;
            }
          }
        }
      }
    }
    if (skip) continue;
    const alpha = p.opacity * ease;
    const translated = ox !== 0 || oy !== 0;
    let fill = p.fill;
    let stroke = p.kind === "path" ? p.stroke : null;
    if (glow && glow.range > 0 && isGlowTinted(p, glow.fullBand)) {
      const t = tintStrength(p, glow, playheadX);
      if (t > 0) {
        if (fill) {
          const mixed = mixHexColors(fill, glow.tint, t);
          if (mixed) fill = mixed;
        }
        if (stroke) {
          const mixed = mixHexColors(stroke, glow.tint, t);
          if (mixed) stroke = mixed;
        }
      }
    }
    if (p.kind === "path") {
      if (alpha !== lastAlpha) {
        ctx.globalAlpha = alpha;
        lastAlpha = alpha;
      }
      if (translated) {
        ctx.save();
        ctx.translate(ox, oy);
      }
      if (fill) {
        if (fill !== lastFill) {
          ctx.fillStyle = fill;
          lastFill = fill;
        }
        ctx.fill(p.path);
      }
      if (stroke) {
        if (stroke !== lastStroke) {
          ctx.strokeStyle = stroke;
          lastStroke = stroke;
        }
        ctx.lineWidth = p.strokeWidth;
        ctx.stroke(p.path);
      }
      if (translated) {
        ctx.restore();
        lastAlpha = -1;
        lastFill = "";
        lastStroke = "";
      }
    } else {
      if (!fill) continue;
      if (alpha !== lastAlpha) {
        ctx.globalAlpha = alpha;
        lastAlpha = alpha;
      }
      if (translated) {
        ctx.save();
        ctx.translate(ox, oy);
      }
      const font = fontString(p);
      if (font !== lastFont) {
        ctx.font = font;
        lastFont = font;
      }
      if (fill !== lastFill) {
        ctx.fillStyle = fill;
        lastFill = fill;
      }
      if (p.textAlign !== lastAlign) {
        ctx.textAlign = p.textAlign;
        lastAlign = p.textAlign;
      }
      ctx.fillText(p.text, p.ax, p.ay);
      if (translated) {
        ctx.restore();
        lastAlpha = -1;
        lastFill = "";
        lastFont = "";
        lastAlign = "";
      }
    }
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  if (opts.scanline) {
    const sx = (cssWidth * opts.scanline.positionPct) / 100;
    ctx.strokeStyle = opts.scanline.color;
    ctx.lineWidth = 1;
    ctx.shadowBlur = 8;
    ctx.shadowColor = opts.scanline.color;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, cssHeight);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }
}
export function backingStoreSize(
  cssWidth: number,
  cssHeight: number,
  dpr: number,
  currentWidth: number,
  currentHeight: number,
): { width: number; height: number } | null {
  const w = Math.max(1, Math.round(cssWidth * dpr));
  const h = Math.max(1, Math.round(cssHeight * dpr));
  if (w === currentWidth && h === currentHeight) return null;
  return { width: w, height: h };
}
