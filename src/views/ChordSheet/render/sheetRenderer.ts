/**
 * ChordSheet 高保真谱面渲染（Canvas 2D 纯函数，不经 grid 逆变换）。
 *
 * 逻辑坐标 480×N 整页：标题块 + 拍格网格（每拍一列 28.7px、行距 74px），
 * 缩放 / 滚动 / dpr 由 SheetCanvas 处理；颜色一律读 daisyUI CSS 变量。
 * 命中区域返回屏幕坐标（逻辑坐标 × scale）供点击选中。
 *
 * 字形约定：升降号用 Bravura SMuFL 字形（U+E260/E261），不可用时回退 ♭/♯；
 * 音名字母用 sans-serif 粗体（Bravura 无 A-G 字形）。
 */
import type {
  ChordSheetSong,
  ChordUnit,
  Measure,
  TimeSignature,
} from "../domain/types";

// ---- 逻辑版面常量 ----
const PAGE_W = 480; // 逻辑页宽
const GRID_LEFT = 14; // 网格左缘
const COL_W = 28.7; // 每拍列宽
const ROW_END_X = 473; // 行末小节线位置（= 14 + 16 × 28.7，不足整行时补线到此）
const STAFF_H = 50; // 小节线高度
const ROW_PITCH = 74; // 行距 = 50 + 间隔 24
const FIRST_ROW_TOP = 60; // 首行顶
const BOTTOM_PAD = 16; // 底部余量

const UI_FONT = "Arial, 'Noto Sans', sans-serif";
const SMUFL_SHARP = "\uE260"; // accidentalSharp
const SMUFL_FLAT = "\uE261"; // accidentalFlat

/** 拍号 → 每小节拍数（按分子计，决定每小节列数与每行小节数）。 */
const BEATS_BY_TS: Record<TimeSignature, number> = {
  T22: 2,
  T24: 2,
  T32: 3,
  T34: 3,
  T38: 3,
  T44: 4,
  T54: 5,
  T58: 5,
  T64: 6,
  T68: 6,
  T74: 7,
  T78: 7,
  T98: 9,
  T12: 12,
};

const TIME_SIG_TEXT: Record<TimeSignature, string> = {
  T22: "2/2",
  T24: "2/4",
  T32: "3/2",
  T34: "3/4",
  T38: "3/8",
  T44: "4/4",
  T54: "5/4",
  T58: "5/8",
  T64: "6/4",
  T68: "6/8",
  T74: "7/4",
  T78: "7/8",
  T98: "9/8",
  T12: "12/8",
};

/** 根音 / 低音音名解析：字母 + 可选升降号 + 其余性质文本。 */
const ROOT_RE = /^([A-G])([#b♯♭]?)([\s\S]*)$/;

// ---- 对外类型 ----
export interface SelectedCell {
  measureIndex: number;
  unitIndex: number;
}

export interface HitRegion {
  x: number;
  y: number;
  w: number;
  h: number;
  measureIndex: number;
  unitIndex: number;
}

export interface CellRange {
  start: SelectedCell;
  end: SelectedCell;
}

export interface BarRange {
  start: number;
  end: number;
}

export interface RenderOptions {
  selectedCell?: SelectedCell | null;
  /** 编辑模式光标（蓝色 2px 框，26.7×50，对齐原项目）。 */
  cursor?: SelectedCell | null;
  /** 单元格范围选区（primary 20% 填充）。 */
  cellSelection?: CellRange | null;
  /** 播放模式小节选区（小节索引范围，含端点）。 */
  selectedBars?: BarRange | null;
  /** 播放中的单元格：整小节画高亮带（对齐原项目播放高亮）。 */
  playingCell?: SelectedCell | null;
  /** 逻辑 → 屏幕缩放系数（命中区域坐标会乘上它）。 */
  scale?: number;
  /** Bravura 已加载；false 时升降号回退文本 b/#。 */
  bravura?: boolean;
}

export interface SheetLayout {
  width: number;
  height: number;
}

interface Palette {
  bg: string;
  fg: string;
  primary: string;
  error: string;
}

// ---- 布局 ----
interface UnitSpan {
  unit: ChordUnit;
  unitIndex: number;
  /** 起始拍列（含），终点拍列（含前不含后）。 */
  start: number;
  end: number;
}

interface PlacedMeasure {
  measure: Measure;
  index: number;
  x: number;
  width: number;
  beats: number;
  colW: number;
  spans: UnitSpan[];
  /** 小节末空位起点（拍列）；等于 beats 表示无空位。 */
  appendStart: number;
}

interface PlacedRow {
  measures: PlacedMeasure[];
}

function unitSpans(measure: Measure, beats: number): UnitSpan[] {
  const spans: UnitSpan[] = [];
  let beat = 0;
  measure.units.forEach((unit, unitIndex) => {
    const start = Math.min(beat, beats - 1);
    const dur = Math.max(1, unit.beats ?? 1);
    spans.push({
      unit,
      unitIndex,
      start,
      end: Math.max(start + 1, Math.min(beats, start + dur)),
    });
    beat = start + dur;
  });
  return spans;
}

function buildRows(song: ChordSheetSong): PlacedRow[] {
  const rows: PlacedRow[] = [];
  let pending: PlacedMeasure[] = [];
  let limit = 4;
  let ts: TimeSignature = "T44";
  const flush = (): void => {
    if (pending.length === 0) return;
    const totalCols = pending.reduce((sum, pm) => sum + pm.beats, 0);
    // 常规行恰为 16 列；宽拍号行等比压列宽以避免越出页宽
    const colW = totalCols <= 16 ? COL_W : (ROW_END_X - GRID_LEFT) / totalCols;
    let x = GRID_LEFT;
    for (const pm of pending) {
      pm.x = x;
      pm.width = pm.beats * colW;
      pm.colW = colW;
      pm.spans = unitSpans(pm.measure, pm.beats);
      pm.appendStart =
        pm.spans.length > 0 ? pm.spans[pm.spans.length - 1].end : 0;
      x += pm.width;
    }
    rows.push({ measures: pending });
    pending = [];
  };
  song.progression.forEach((measure, index) => {
    if (measure.timeSignature) ts = measure.timeSignature;
    const beats = BEATS_BY_TS[ts] ?? 4;
    if (pending.length === 0) limit = Math.max(3, Math.floor(16 / beats));
    pending.push({
      measure,
      index,
      x: 0,
      width: 0,
      beats,
      colW: COL_W,
      spans: [],
      appendStart: 0,
    });
    if (pending.length >= limit) flush();
  });
  flush();
  return rows;
}

/** 逻辑版面尺寸：宽恒为 480，高 = 首行顶 + 行数 × 行距 + 底部余量。 */
export function computeLayout(song: ChordSheetSong): SheetLayout {
  return {
    width: PAGE_W,
    height: FIRST_ROW_TOP + buildRows(song).length * ROW_PITCH + BOTTOM_PAD,
  };
}

/** 单元格矩形（逻辑坐标）；unitIndex = units.length 表示小节末空位。 */
function cellRect(
  rows: PlacedRow[],
  song: ChordSheetSong,
  cell: SelectedCell,
): { x: number; y: number; w: number; h: number } | null {
  let pm: PlacedMeasure | undefined;
  let row: PlacedRow | undefined;
  for (const r of rows) {
    const found = r.measures.find((m) => m.index === cell.measureIndex);
    if (found) {
      pm = found;
      row = r;
      break;
    }
  }
  if (!pm || !row) return null;
  const measure = song.progression[cell.measureIndex];
  if (!measure) return null;
  const top = FIRST_ROW_TOP + rows.indexOf(row) * ROW_PITCH;
  let rx = 0;
  let rw = 0;
  if (cell.unitIndex < measure.units.length) {
    const span = pm.spans.find((s) => s.unitIndex === cell.unitIndex);
    if (span) {
      rx = pm.x + span.start * pm.colW;
      rw = (span.end - span.start) * pm.colW;
    }
  } else if (pm.appendStart < pm.beats) {
    rx = pm.x + pm.appendStart * pm.colW;
    rw = (pm.beats - pm.appendStart) * pm.colW;
  }
  if (rw <= 0) return null;
  return { x: rx, y: top, w: rw, h: STAFF_H };
}

/** 预加载 Bravura；返回是否可用（失败回退文本 b/#）。 */
export async function loadMusicFont(): Promise<boolean> {
  try {
    await document.fonts.load("16px Bravura");
    return document.fonts.check("16px Bravura");
  } catch {
    return false;
  }
}

function readPalette(): Palette {
  const style = getComputedStyle(document.documentElement);
  const value = (name: string, fallback: string): string =>
    style.getPropertyValue(name).trim() || fallback;
  return {
    bg: value("--color-base-100", "#ffffff"),
    fg: value("--color-base-content", "#1a1a1a"),
    primary: value("--color-primary", "#4a90d9"),
    error: value("--color-error", "#dc2626"),
  };
}

// ---- 基础绘制 ----
function line(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function dot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function pushRegion(
  regions: HitRegion[],
  x: number,
  y: number,
  w: number,
  h: number,
  measureIndex: number,
  unitIndex: number,
  scale: number,
): void {
  regions.push({
    x: x * scale,
    y: y * scale,
    w: w * scale,
    h: h * scale,
    measureIndex,
    unitIndex,
  });
}

// ---- 标题块 ----
function drawTitle(
  ctx: CanvasRenderingContext2D,
  song: ChordSheetSong,
  pal: Palette,
): void {
  ctx.fillStyle = pal.fg;
  let size = 18;
  ctx.font = `bold ${size}px ${UI_FONT}`;
  while (size > 10 && ctx.measureText(song.title).width > PAGE_W) {
    size -= 1;
    ctx.font = `bold ${size}px ${UI_FONT}`;
  }
  ctx.textAlign = "center";
  ctx.fillText(song.title, PAGE_W / 2, 22);
  ctx.font = `16px ${UI_FONT}`;
  if (song.style) {
    ctx.textAlign = "left";
    ctx.fillText(`(${song.style})`, 3, 36);
  }
  ctx.textAlign = "right";
  ctx.fillText(song.composer, 477, 36);
  ctx.textAlign = "left";
}

// ---- 和弦字形 ----
/**
 * 升降号：Bravura SMuFL 字形（accidentalSharp U+E260 / accidentalFlat U+E261），
 * 小号、上浮至根音上半部——此前的渲染错误是按根音同尺寸画在基线上。
 * Bravura 不可用时回退常规字体的 ♭/♯ 记号字符。返回字形宽度。
 */
function drawAccidental(
  ctx: CanvasRenderingContext2D,
  acc: string,
  x: number,
  baseline: number,
  size: number,
  pal: Palette,
  bravura: boolean,
): number {
  if (!acc) return 0;
  const sharp = acc !== "b" && acc !== "♭";
  const glyph = sharp ? SMUFL_SHARP : SMUFL_FLAT;
  const fallback = sharp ? "\u266F" : "\u266D";
  ctx.fillStyle = pal.fg;
  ctx.font = `${size}px ${bravura ? "Bravura" : UI_FONT}`;
  ctx.fillText(bravura ? glyph : fallback, x, baseline);
  return ctx.measureText(bravura ? glyph : fallback).width;
}

function drawNC(
  ctx: CanvasRenderingContext2D,
  ax: number,
  top: number,
  colW: number,
  pal: Palette,
): void {
  const w = Math.min(40, Math.max(24, colW - 2));
  ctx.strokeStyle = pal.fg;
  ctx.fillStyle = pal.fg;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(ax + 1, top + 10, w, 30);
  ctx.font = `bold 13px ${UI_FONT}`;
  ctx.textAlign = "center";
  ctx.fillText("N.C.", ax + 1 + w / 2, top + 29);
  ctx.textAlign = "left";
}

function drawParens(
  ctx: CanvasRenderingContext2D,
  ax: number,
  top: number,
  pal: Palette,
): void {
  // 弧线端点收在行带内（top..top+STAFF_H），避免上探侵入上一行间隔
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(ax + 5, top + 2);
  ctx.quadraticCurveTo(ax - 1, top + 21, ax + 5, top + 44);
  ctx.moveTo(ax + 66, top + 2);
  ctx.quadraticCurveTo(ax + 72, top + 21, ax + 66, top + 44);
  ctx.stroke();
}

function drawPushSlash(
  ctx: CanvasRenderingContext2D,
  ax: number,
  top: number,
  pal: Palette,
): void {
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = 2;
  line(ctx, ax + 4, top + 45, ax + 24, top + 5);
}

/** 和弦绘制：锚点 = 单元格左缘，ay = 小节线顶，colW = 拍列宽（性质文本按宽缩字）。 */
function drawUnit(
  ctx: CanvasRenderingContext2D,
  unit: ChordUnit,
  ax: number,
  ay: number,
  colW: number,
  pal: Palette,
  bravura: boolean,
): void {
  const top = unit.parenthesized ? ay - 24 : ay;
  if (unit.parenthesized) drawParens(ctx, ax, top, pal);
  if (unit.isNC) {
    drawNC(ctx, ax, top, colW, pal);
    return;
  }
  const m = ROOT_RE.exec(unit.symbol);
  if (!m) return;
  ctx.fillStyle = pal.fg;
  ctx.textAlign = "left";
  // 根音字母（大号粗体）+ 升降号（SMuFL 字形、小号、贴字母上半部，对齐原版）
  ctx.font = `bold 28px ${UI_FONT}`;
  ctx.fillText(m[1], ax + 3, top + 46);
  const rootW = ctx.measureText(m[1]).width;
  const accW = drawAccidental(
    ctx,
    m[2],
    ax + 3 + rootW,
    top + 30,
    16,
    pal,
    bravura,
  );
  // 性质文本（下沉排）：起点跟在根音/升降号后，宽度超出列宽时逐级缩字号（最低 8px）
  if (m[3]) {
    const qx = ax + 3 + rootW + accW + 1;
    const maxW = Math.max(14, colW - (qx - ax) - 2);
    let size = 13;
    ctx.font = `${size}px ${UI_FONT}`;
    while (size > 8 && ctx.measureText(m[3]).width > maxW) {
      size -= 1;
      ctx.font = `${size}px ${UI_FONT}`;
    }
    ctx.fillText(m[3], qx, top + 48);
  }
  // 斜线低音：斜线与低音均收在小节线带内（baseline ≤ top+50），仅允许横向延展
  if (unit.bass) {
    ctx.strokeStyle = pal.fg;
    ctx.lineWidth = 1.5;
    line(ctx, ax + 16, top + 50, ax + 34, top + 32);
    const bm = ROOT_RE.exec(unit.bass);
    if (bm) {
      ctx.fillStyle = pal.fg;
      ctx.font = `bold 15px ${UI_FONT}`;
      ctx.fillText(bm[1], ax + 36, top + 50);
      drawAccidental(
        ctx,
        bm[2],
        ax + 36 + ctx.measureText(bm[1]).width,
        top + 50,
        13,
        pal,
        bravura,
      );
    }
  }
}

// ---- 小节线 ----
function drawOpenBar(
  ctx: CanvasRenderingContext2D,
  pm: PlacedMeasure,
  top: number,
  pal: Palette,
  firstInRow: boolean,
): void {
  const x = pm.x;
  const bottom = top + STAFF_H;
  ctx.strokeStyle = pal.fg;
  ctx.fillStyle = pal.fg;
  if (pm.measure.openBar === "[") {
    ctx.lineWidth = 1.5;
    line(ctx, x - 1.5, top, x - 1.5, bottom);
    line(ctx, x + 1.5, top, x + 1.5, bottom);
  } else if (pm.measure.openBar === "{") {
    ctx.lineWidth = 3;
    line(ctx, x - 1, top - 5, x - 1, bottom + 5);
    ctx.lineWidth = 1.5;
    dot(ctx, x + 5, top + 15, 2.5);
    dot(ctx, x + 5, top + 35, 2.5);
  } else if (firstInRow) {
    ctx.lineWidth = 1.5;
    line(ctx, x, top, x, bottom);
  }
}

function drawCloseBar(
  ctx: CanvasRenderingContext2D,
  pm: PlacedMeasure,
  top: number,
  pal: Palette,
  x: number,
): void {
  const bottom = top + STAFF_H;
  const close = pm.measure.closeBar ?? "|";
  ctx.strokeStyle = pal.fg;
  ctx.fillStyle = pal.fg;
  ctx.lineWidth = 1.5;
  if (close === "]") {
    line(ctx, x - 1.5, top, x - 1.5, bottom);
    line(ctx, x + 1.5, top, x + 1.5, bottom);
  } else if (close === "}") {
    ctx.lineWidth = 3;
    line(ctx, x - 1, top - 5, x - 1, bottom + 5);
    ctx.lineWidth = 1.5;
    dot(ctx, x - 5, top + 15, 2.5);
    dot(ctx, x - 5, top + 35, 2.5);
  } else if (close === "Z") {
    line(ctx, x, top, x, bottom);
    ctx.lineWidth = 3;
    line(ctx, x + 3, top, x + 3, bottom);
  } else {
    line(ctx, x, top, x, bottom);
  }
}

// ---- 记号 ----
function drawSegno(
  ctx: CanvasRenderingContext2D,
  mx: number,
  top: number,
  color: string,
): void {
  const cx = mx;
  const cy = top - 16;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, cy - 5, 5, -0.15 * Math.PI, 1.05 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy + 5, 5, 0.85 * Math.PI, 2.05 * Math.PI);
  ctx.stroke();
  line(ctx, cx - 8, cy + 11, cx + 8, cy - 11);
}

function drawCoda(
  ctx: CanvasRenderingContext2D,
  mx: number,
  top: number,
  color: string,
): void {
  const cx = mx;
  const cy = top - 15;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, cy, 6, 0, Math.PI * 2);
  ctx.stroke();
  line(ctx, cx - 10, cy, cx + 10, cy);
  line(ctx, cx, cy - 9, cx, cy + 9);
}

function drawFermata(
  ctx: CanvasRenderingContext2D,
  cx: number,
  top: number,
  color: string,
): void {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, top + 12, 5, Math.PI, Math.PI * 2);
  ctx.stroke();
  dot(ctx, cx, top + 4, 1.6);
}

/** 去掉谱上文本前导位置码（如 "*c"）。 */
function stripPositionCode(text: string): string {
  return text.replace(/^\*[a-zA-Z0-9]/, "");
}

function drawMarks(
  ctx: CanvasRenderingContext2D,
  pm: PlacedMeasure,
  top: number,
  pal: Palette,
): void {
  const mx = pm.x;
  const measure = pm.measure;
  // 尾括号 N1/N2/N3：顶部横线 + 两侧短竖线（右移避开排练框区间）
  if (measure.ending) {
    const ex = mx + 10;
    const ey = top - 18;
    ctx.strokeStyle = pal.fg;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ex, ey + 15);
    ctx.lineTo(ex, ey);
    ctx.lineTo(ex + 70, ey);
    ctx.lineTo(ex + 70, ey + 15);
    ctx.stroke();
    ctx.fillStyle = pal.fg;
    ctx.font = `bold 10px ${UI_FONT}`;
    ctx.textAlign = "left";
    ctx.fillText(`N${measure.ending}`, ex + 4, ey + 11);
  }
  // 拍号变更：两行数字（底色挖底，避免与上一小节末格内容/线重叠）
  if (measure.timeSignature) {
    const [num, den] = TIME_SIG_TEXT[measure.timeSignature].split("/");
    ctx.fillStyle = pal.bg;
    ctx.fillRect(mx - 16, top + 4, 17, 42);
    ctx.strokeStyle = pal.fg;
    ctx.lineWidth = 1;
    ctx.strokeRect(mx - 16.5, top + 3.5, 18, 43);
    ctx.fillStyle = pal.fg;
    ctx.font = `bold 14px ${UI_FONT}`;
    ctx.textAlign = "center";
    ctx.fillText(num, mx - 7.5, top + 20);
    ctx.fillText(den, mx - 7.5, top + 42);
    ctx.textAlign = "left";
  }
  // segno/coda 与排练框同锚点时会互叠 → 有排练记号时右移 22px
  const sectionPresent = measure.marks.some((mark) => mark.type === "section");
  const jumpX = mx + (sectionPresent ? 22 : 0);
  for (const mark of measure.marks) {
    switch (mark.type) {
      case "section": {
        // 排练记号：红框内大写字母
        ctx.strokeStyle = pal.error;
        ctx.fillStyle = pal.error;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(mx - 11, top - 19, 16, 15);
        ctx.font = `bold 11px ${UI_FONT}`;
        ctx.textAlign = "center";
        ctx.fillText((mark.letter ?? "").toUpperCase(), mx - 3, top - 7);
        ctx.textAlign = "left";
        break;
      }
      case "segno":
        drawSegno(ctx, jumpX, top, pal.error);
        break;
      case "coda":
        drawCoda(ctx, jumpX, top, pal.error);
        break;
      case "fermata":
        drawFermata(ctx, mx + 14, top, pal.fg);
        break;
      case "stop":
        ctx.fillStyle = pal.fg;
        ctx.font = `bold 13px ${UI_FONT}`;
        ctx.fillText("U", mx + 6, top - 6);
        break;
      case "text": {
        const label = stripPositionCode(mark.text ?? "");
        if (!label) break;
        ctx.globalAlpha = 0.6; // base-content/60 灰字
        ctx.fillStyle = pal.fg;
        ctx.font = `10px ${UI_FONT}`;
        ctx.textAlign = "left";
        // 有尾括号时右移出括号内部区域，避免压 "N1" 标签
        ctx.fillText(label, mx + (measure.ending ? 86 : 6), top - 10);
        ctx.globalAlpha = 1;
        break;
      }
    }
  }
}

// ---- 单元格内容 / 选区 / 命中区 ----
function drawMeasureContent(
  ctx: CanvasRenderingContext2D,
  pm: PlacedMeasure,
  top: number,
  selected: SelectedCell | null,
  pal: Palette,
  bravura: boolean,
  scale: number,
  regions: HitRegion[],
): void {
  const { measure, colW } = pm;
  // 命中区域（屏幕坐标）
  for (const span of pm.spans) {
    pushRegion(
      regions,
      pm.x + span.start * colW,
      top,
      (span.end - span.start) * colW,
      STAFF_H,
      pm.index,
      span.unitIndex,
      scale,
    );
  }
  if (pm.appendStart < pm.beats) {
    pushRegion(
      regions,
      pm.x + pm.appendStart * colW,
      top,
      (pm.beats - pm.appendStart) * colW,
      STAFF_H,
      pm.index,
      measure.units.length,
      scale,
    );
  }
  // 选区：primary 20% 填充 + 2px 光标描边
  if (selected && selected.measureIndex === pm.index) {
    let rx = 0;
    let rw = 0;
    if (selected.unitIndex < measure.units.length) {
      const span = pm.spans.find((s) => s.unitIndex === selected.unitIndex);
      if (span) {
        rx = pm.x + span.start * colW;
        rw = (span.end - span.start) * colW;
      }
    } else if (pm.appendStart < pm.beats) {
      rx = pm.x + pm.appendStart * colW;
      rw = (pm.beats - pm.appendStart) * colW;
    }
    if (rw > 0) {
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = pal.primary;
      ctx.fillRect(rx, top, rw, STAFF_H);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = pal.primary;
      ctx.lineWidth = 2;
      ctx.strokeRect(rx + 1, top + 1, colW - 2, STAFF_H - 2);
    }
  }
  // 单元格内容：占多拍只画首格；push 在格内画大斜杠
  for (const span of pm.spans) {
    const ax = pm.x + span.start * colW;
    if (span.unit.push) drawPushSlash(ctx, ax, top, pal);
    drawUnit(ctx, span.unit, ax, top, colW, pal, bravura);
  }
}

// ---- 主入口 ----
export function renderSheet(
  ctx: CanvasRenderingContext2D,
  song: ChordSheetSong,
  options: RenderOptions = {},
): HitRegion[] {
  const scale = options.scale ?? 1;
  const pal = readPalette();
  const rows = buildRows(song);
  const regions: HitRegion[] = [];
  const selected = options.selectedCell ?? null;

  ctx.save();
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = pal.bg;
  ctx.fillRect(
    0,
    0,
    PAGE_W,
    FIRST_ROW_TOP + rows.length * ROW_PITCH + BOTTOM_PAD,
  );
  drawTitle(ctx, song, pal);

  // 小节选区：primary 35% 填充整小节宽度
  if (options.selectedBars) {
    const from = Math.min(options.selectedBars.start, options.selectedBars.end);
    const to = Math.max(options.selectedBars.start, options.selectedBars.end);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = pal.primary;
    for (const row of rows) {
      for (const pm of row.measures) {
        if (pm.index >= from && pm.index <= to) {
          const top = FIRST_ROW_TOP + rows.indexOf(row) * ROW_PITCH;
          const closeX =
            row.measures.indexOf(pm) === row.measures.length - 1
              ? ROW_END_X
              : pm.x + pm.width;
          ctx.fillRect(pm.x, top, closeX - pm.x, STAFF_H);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  // 单元格范围选区：primary 20% 填充
  if (options.cellSelection) {
    const s = options.cellSelection.start;
    const e = options.cellSelection.end;
    const fromM = Math.min(s.measureIndex, e.measureIndex);
    const toM = Math.max(s.measureIndex, e.measureIndex);
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = pal.primary;
    for (let mi = fromM; mi <= toM; mi++) {
      const uS = mi === s.measureIndex ? s.unitIndex : 0;
      const uE = mi === e.measureIndex ? e.unitIndex : Number.MAX_SAFE_INTEGER;
      const lo = Math.min(uS, uE);
      const hi = Math.max(uS, uE);
      for (let ui = lo; ui <= hi; ui++) {
        const rect = cellRect(rows, song, { measureIndex: mi, unitIndex: ui });
        if (rect) ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      }
    }
    ctx.globalAlpha = 1;
  }

  // 编辑光标：2px 蓝框（26.7×50），隐藏于激活选区时由调用方传 null
  if (options.cursor) {
    const rect = cellRect(rows, song, options.cursor);
    if (rect) {
      ctx.strokeStyle = "#1793E6";
      ctx.lineWidth = 2;
      ctx.strokeRect(
        rect.x,
        rect.y + 1,
        Math.min(26.7, rect.w) - 1,
        STAFF_H - 2,
      );
    }
  }

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const top = FIRST_ROW_TOP + r * ROW_PITCH;
    // 播放高亮带：高 60px（小节线上下各扩 5px），黄 35% 叠加
    const playing = row.measures.find(
      (pm) =>
        options.playingCell && options.playingCell.measureIndex === pm.index,
    );
    if (playing) {
      const closeX =
        row.measures.indexOf(playing) === row.measures.length - 1
          ? ROW_END_X
          : playing.x + playing.width;
      ctx.save();
      ctx.globalCompositeOperation = "multiply";
      ctx.fillStyle = "rgba(255, 220, 0, 0.35)";
      ctx.fillRect(playing.x, top - 5, closeX - playing.x, STAFF_H + 10);
      ctx.restore();
    }
    row.measures.forEach((pm, m) => {
      drawOpenBar(ctx, pm, top, pal, m === 0);
      drawCloseBar(
        ctx,
        pm,
        top,
        pal,
        m === row.measures.length - 1 ? ROW_END_X : pm.x + pm.width,
      );
    });
    row.measures.forEach((pm) => {
      drawMeasureContent(
        ctx,
        pm,
        top,
        selected,
        pal,
        options.bravura ?? false,
        scale,
        regions,
      );
      drawMarks(ctx, pm, top, pal);
    });
  }

  ctx.restore();
  return regions;
}
