export interface PathPrimitive {
  kind: "path";
  seq: number;
  path: Path2D;
  d: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string | null;
  stroke: string | null;
  strokeWidth: number;
  opacity: number;
  notehead?: boolean;
}
export interface TextPrimitive {
  kind: "text";
  seq: number;
  x: number;
  y: number;
  ax: number;
  ay: number;
  text: string;
  fill: string | null;
  fontSizePx: number;
  fontFamily: string;
  fontStyle: string;
  fontWeight: string;
  textAlign: "left" | "center" | "right";
  opacity: number;
  w: number;
  h: number;
}
export type ScorePrimitive = PathPrimitive | TextPrimitive;
export interface ParseStats {
  paths: number;
  texts: number;
  rects: number;
  lines: number;
  ellipses: number;
  polys: number;
  groups: number;
  skipped: number;
}
export interface ParseResult {
  prims: ScorePrimitive[];
  stats: ParseStats;
  nodes: Element[];
}
interface BBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
const NUM_RE = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;
function extend(b: BBox | null, x: number, y: number): BBox {
  if (!b) return { x0: x, y0: y, x1: x, y1: y };
  if (x < b.x0) b.x0 = x;
  if (y < b.y0) b.y0 = y;
  if (x > b.x1) b.x1 = x;
  if (y > b.y1) b.y1 = y;
  return b;
}
export function pathBBoxFromD(d: string): BBox | null {
  let box: BBox | null = null;
  const tokens = d.match(/[MmLlHhVvCcSsQqTtAaZz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g);
  if (!tokens) return null;
  let i = 0;
  let cx = 0;
  let cy = 0;
  let startX = 0;
  let startY = 0;
  let prevCtrlX = 0;
  let prevCtrlY = 0;
  let prevCmd = "";
  const num = (): number => (i < tokens.length ? Number(tokens[i++]) : 0);
  while (i < tokens.length) {
    const t = tokens[i];
    if (/[MmLlHhVvCcSsQqTtAaZz]/.test(t)) {
      i++;
      const rel = t === t.toLowerCase();
      const cmd = t.toUpperCase();
      if (cmd === "M") {
        let first = true;
        for (;;) {
          if (i >= tokens.length || /[a-zA-Z]/.test(tokens[i])) break;
          const x = num() + (rel ? cx : 0);
          const y = num() + (rel ? cy : 0);
          if (first) {
            startX = x;
            startY = y;
            cx = x;
            cy = y;
            box = extend(box, x, y);
            first = false;
          } else {
            cx = x;
            cy = y;
            box = extend(box, x, y);
          }
        }
      } else if (cmd === "L") {
        while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) {
          cx = num() + (rel ? cx : 0);
          cy = num() + (rel ? cy : 0);
          box = extend(box, cx, cy);
        }
      } else if (cmd === "H") {
        while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) {
          cx = num() + (rel ? cx : 0);
          box = extend(box, cx, cy);
        }
      } else if (cmd === "V") {
        while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) {
          cy = num() + (rel ? cy : 0);
          box = extend(box, cx, cy);
        }
      } else if (cmd === "C") {
        while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) {
          const x1 = num() + (rel ? cx : 0);
          const y1 = num() + (rel ? cy : 0);
          const x2 = num() + (rel ? cx : 0);
          const y2 = num() + (rel ? cy : 0);
          const x = num() + (rel ? cx : 0);
          const y = num() + (rel ? cy : 0);
          box = extend(box, x1, y1);
          box = extend(box, x2, y2);
          box = extend(box, x, y);
          prevCtrlX = x2;
          prevCtrlY = y2;
          cx = x;
          cy = y;
        }
      } else if (cmd === "S") {
        while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) {
          const rx = prevCmd === "C" || prevCmd === "S";
          const x1 = rx ? 2 * cx - prevCtrlX : cx;
          const y1 = rx ? 2 * cy - prevCtrlY : cy;
          const x2 = num() + (rel ? cx : 0);
          const y2 = num() + (rel ? cy : 0);
          const x = num() + (rel ? cx : 0);
          const y = num() + (rel ? cy : 0);
          box = extend(box, x1, y1);
          box = extend(box, x2, y2);
          box = extend(box, x, y);
          prevCtrlX = x2;
          prevCtrlY = y2;
          cx = x;
          cy = y;
        }
      } else if (cmd === "Q") {
        while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) {
          const x1 = num() + (rel ? cx : 0);
          const y1 = num() + (rel ? cy : 0);
          const x = num() + (rel ? cx : 0);
          const y = num() + (rel ? cy : 0);
          box = extend(box, x1, y1);
          box = extend(box, x, y);
          prevCtrlX = x1;
          prevCtrlY = y1;
          cx = x;
          cy = y;
        }
      } else if (cmd === "T") {
        while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) {
          const rx = prevCmd === "Q" || prevCmd === "T";
          const x1 = rx ? 2 * cx - prevCtrlX : cx;
          const y1 = rx ? 2 * cy - prevCtrlY : cy;
          const x = num() + (rel ? cx : 0);
          const y = num() + (rel ? cy : 0);
          box = extend(box, x1, y1);
          box = extend(box, x, y);
          prevCtrlX = x1;
          prevCtrlY = y1;
          cx = x;
          cy = y;
        }
      } else if (cmd === "A") {
        while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) {
          const rx = num();
          const ry = num();
          num(); // x-axis-rotation
          num(); // large-arc
          num(); // sweep
          const x = num() + (rel ? cx : 0);
          const y = num() + (rel ? cy : 0);
          box = extend(box, x - rx, y - ry);
          box = extend(box, x + rx, y + ry);
          box = extend(box, cx - rx, cy - ry);
          box = extend(box, cx + rx, cy + ry);
          box = extend(box, x, y);
          cx = x;
          cy = y;
        }
      } else if (cmd === "Z") {
        cx = startX;
        cy = startY;
      }
      prevCmd = cmd;
    } else {
      i++;
    }
  }
  return box;
}
function attr(el: Element, name: string): string | null {
  return el.getAttribute(name);
}
function numAttr(el: Element, name: string, fallback = 0): number {
  const v = attr(el, name);
  if (v == null) return fallback;
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
}
interface Inherited {
  fill: string | null;
  stroke: string | null;
  strokeWidth: number;
  opacity: number;
  fontFamily: string;
  fontSizePx: number;
  fontStyle: string;
  fontWeight: string;
  textAnchor: "left" | "center" | "right";
}
const DEFAULT_INHERITED: Inherited = {
  fill: null,
  stroke: null,
  strokeWidth: 1,
  opacity: 1,
  fontFamily: "serif",
  fontSizePx: 10,
  fontStyle: "",
  fontWeight: "",
  textAnchor: "left",
};
interface Affine {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  unsafe: boolean;
}
const IDENTITY: Affine = { sx: 1, sy: 1, tx: 0, ty: 0, unsafe: false };
function parseTransform(value: string): Affine {
  let a = IDENTITY;
  const re = /(translate|scale|matrix)\s*\(([^)]*)\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(value)) !== null) {
    const args = m[2]
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (m[1] === "translate") {
      const tx = args[0] || 0;
      const ty = args.length > 1 ? args[1] : 0;
      a = {
        sx: a.sx,
        sy: a.sy,
        tx: a.tx + tx * a.sx,
        ty: a.ty + ty * a.sy,
        unsafe: a.unsafe,
      };
    } else if (m[1] === "scale") {
      const sx = args[0] ?? 1;
      const sy = args.length > 1 ? args[1] : sx;
      a = {
        sx: a.sx * sx,
        sy: a.sy * sy,
        tx: a.tx,
        ty: a.ty,
        unsafe: a.unsafe,
      };
    } else {
      const [m11, , , m22, m41, m42] = args;
      const isDiag = (args[1] === 0 && args[2] === 0) || args.length < 6;
      a = {
        sx: a.sx * (m11 ?? 1),
        sy: a.sy * (m22 ?? 1),
        tx: a.tx + (m41 ?? 0) * a.sx,
        ty: a.ty + (m42 ?? 0) * a.sy,
        unsafe: a.unsafe || !isDiag,
      };
    }
  }
  return a;
}
function applyAffine(a: Affine, box: BBox | null): BBox | null {
  if (!box) return null;
  const x0 = a.tx + box.x0 * a.sx;
  const x1 = a.tx + box.x1 * a.sx;
  const y0 = a.ty + box.y0 * a.sy;
  const y1 = a.ty + box.y1 * a.sy;
  return {
    x0: Math.min(x0, x1),
    y0: Math.min(y0, y1),
    x1: Math.max(x0, x1),
    y1: Math.max(y0, y1),
  };
}
const PAINT_NONE = new Set(["none", "transparent"]);
const SKIP_TAGS = new Set([
  "defs",
  "clippath",
  "mask",
  "lineargradient",
  "radialgradient",
  "pattern",
  "marker",
  "symbol",
  "style",
  "title",
  "desc",
  "metadata",
]);
function colorOrNull(v: string | null): string | null {
  if (!v) return null;
  const s = v.trim().toLowerCase();
  return PAINT_NONE.has(s) ? null : v.trim();
}
function makePathPrim(
  path: Path2D,
  d: string,
  box: BBox | null,
  inh: Inherited,
  seq: number,
  a: Affine,
): PathPrimitive {
  const b = applyAffine(a, box);
  return {
    kind: "path",
    seq,
    path,
    d,
    x: b ? b.x0 : 0,
    y: b ? b.y0 : 0,
    w: b ? b.x1 - b.x0 : -1, // -1 = 恒绘制
    h: b ? b.y1 - b.y0 : -1,
    fill: inh.fill,
    stroke: inh.stroke,
    strokeWidth: inh.strokeWidth,
    opacity: inh.opacity,
  };
}
function rectToPath(x: number, y: number, w: number, h: number): Path2D {
  const p = new Path2D();
  p.rect(x, y, w, h);
  return p;
}
function rectToD(x: number, y: number, w: number, h: number): string {
  return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
}
function lineToD(x1: number, y1: number, x2: number, y2: number): string {
  return `M${x1} ${y1}L${x2} ${y2}`;
}
function ellipseToD(cx: number, cy: number, rx: number, ry: number): string {
  const SEG = 24;
  let d = "";
  for (let i = 0; i <= SEG; i++) {
    const a = (i / SEG) * Math.PI * 2;
    const x = cx + Math.cos(a) * rx;
    const y = cy + Math.sin(a) * ry;
    d += `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  return d + "Z";
}
function lineToPath(x1: number, y1: number, x2: number, y2: number): Path2D {
  const p = new Path2D();
  p.moveTo(x1, y1);
  p.lineTo(x2, y2);
  return p;
}
function ellipseToPath(cx: number, cy: number, rx: number, ry: number): Path2D {
  const p = new Path2D();
  p.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  return p;
}
function pointsToPath(points: string, close: boolean): Path2D | null {
  const nums = points.match(NUM_RE);
  if (!nums || nums.length < 4) return null;
  const p = new Path2D();
  p.moveTo(Number(nums[0]), Number(nums[1]));
  for (let k = 2; k + 1 < nums.length; k += 2) {
    p.lineTo(Number(nums[k]), Number(nums[k + 1]));
  }
  if (close) p.closePath();
  return p;
}
function pointsToD(points: string, close: boolean): string | null {
  const nums = points.match(NUM_RE);
  if (!nums || nums.length < 4) return null;
  let d = `M${nums[0]} ${nums[1]}`;
  for (let k = 2; k + 1 < nums.length; k += 2) {
    d += `L${nums[k]} ${nums[k + 1]}`;
  }
  return close ? d + "Z" : d;
}
function textEstBox(
  x: number,
  y: number,
  size: number,
  len: number,
  anchor: "left" | "center" | "right",
): { w: number; h: number; x: number; y: number } {
  const w = Math.max(size * 0.62 * len, size * 0.5);
  const bx = anchor === "center" ? x - w / 2 : anchor === "right" ? x - w : x;
  const by = y - size * 0.95;
  return { x: bx, y: by, w, h: size * 1.3 };
}
export function parseSvgTopLevel(
  svg: SVGSVGElement,
  limit = Number.POSITIVE_INFINITY,
): ParseResult {
  const prims: ScorePrimitive[] = [];
  const stats: ParseStats = {
    paths: 0,
    texts: 0,
    rects: 0,
    lines: 0,
    ellipses: 0,
    polys: 0,
    groups: 0,
    skipped: 0,
  };
  const nodes: Element[] = [];
  for (const node of Array.from(svg.children)) {
    if (nodes.length >= limit) break;
    nodes.push(node);
    visit(node, DEFAULT_INHERITED, IDENTITY, prims, stats);
  }
  return { prims, stats, nodes };
}
const NOTEHEAD_MATCH_MARGIN_PX = 2;
const NOTEHEAD_SCAN_BACK_MAX = 256;
export function markNoteheadPrimitives(
  prims: readonly ScorePrimitive[],
  notes: ReadonlyArray<{
    x: number;
    y: number;
    width: number;
    height: number;
  }>,
): void {
  if (notes.length === 0) return;
  const sorted = [...notes].sort((a, b) => a.x - b.x);
  for (const p of prims) {
    if (p.kind !== "path" || p.w < 0 || p.h < 0) continue;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid].x <= cx + NOTEHEAD_MATCH_MARGIN_PX) lo = mid + 1;
      else hi = mid;
    }
    for (
      let i = lo - 1, scanned = 0;
      i >= 0 && scanned < NOTEHEAD_SCAN_BACK_MAX;
      i--, scanned++
    ) {
      const n = sorted[i];
      if (n.x + n.width + NOTEHEAD_MATCH_MARGIN_PX < cx) break; // 再往左矩形更靠左
      if (
        cx >= n.x - NOTEHEAD_MATCH_MARGIN_PX &&
        cx <= n.x + n.width + NOTEHEAD_MATCH_MARGIN_PX &&
        cy >= n.y - NOTEHEAD_MATCH_MARGIN_PX &&
        cy <= n.y + n.height + NOTEHEAD_MATCH_MARGIN_PX
      ) {
        p.notehead = true;
        break;
      }
    }
  }
}
function visit(
  el: Element,
  inh: Inherited,
  aff: Affine,
  out: ScorePrimitive[],
  stats: ParseStats,
): void {
  const tag = el.tagName.toLowerCase();
  if (SKIP_TAGS.has(tag)) {
    stats.skipped++;
    return;
  }
  const next: Inherited = { ...inh };
  const fillAttr = attr(el, "fill");
  if (fillAttr != null) next.fill = colorOrNull(fillAttr);
  const strokeAttr = attr(el, "stroke");
  if (strokeAttr != null) next.stroke = colorOrNull(strokeAttr);
  const swAttr = attr(el, "stroke-width");
  if (swAttr != null) {
    const n = parseFloat(swAttr);
    if (Number.isFinite(n)) next.strokeWidth = n;
  }
  const opAttr = attr(el, "opacity") ?? attr(el, "fill-opacity");
  if (opAttr != null) {
    const n = parseFloat(opAttr);
    if (Number.isFinite(n)) next.opacity = inh.opacity * n;
  }
  const ff = attr(el, "font-family");
  if (ff != null) next.fontFamily = ff;
  const fs = attr(el, "font-size");
  if (fs != null) {
    const n = parseFloat(fs);
    if (Number.isFinite(n)) next.fontSizePx = n;
  }
  const fst = attr(el, "font-style");
  if (fst != null) next.fontStyle = fst === "normal" ? "" : fst;
  const fw = attr(el, "font-weight");
  if (fw != null) next.fontWeight = fw === "normal" ? "" : fw;
  const ta = attr(el, "text-anchor");
  if (ta != null) {
    if (ta === "middle") next.textAnchor = "center";
    else if (ta === "end") next.textAnchor = "right";
    else next.textAnchor = "left";
  }
  const tf = attr(el, "transform");
  const a2 = tf ? parseTransform(tf) : aff;
  const combined: Affine =
    tf && aff !== IDENTITY
      ? {
          sx: a2.sx * aff.sx,
          sy: a2.sy * aff.sy,
          tx: aff.tx + a2.tx * aff.sx,
          ty: aff.ty + a2.ty * aff.sy,
          unsafe: a2.unsafe || aff.unsafe,
        }
      : a2;
  const seq = out.length;
  switch (tag) {
    case "g": {
      stats.groups++;
      for (const child of Array.from(el.children)) {
        visit(child, next, combined, out, stats);
      }
      return;
    }
    case "path": {
      const d = attr(el, "d");
      if (!d) {
        stats.skipped++;
        return;
      }
      stats.paths++;
      out.push(
        makePathPrim(new Path2D(d), d, pathBBoxFromD(d), next, seq, combined),
      );
      return;
    }
    case "rect": {
      stats.rects++;
      const x = numAttr(el, "x");
      const y = numAttr(el, "y");
      const w = numAttr(el, "width");
      const h = numAttr(el, "height");
      if (w <= 0 || h <= 0) return;
      const box: BBox = { x0: x, y0: y, x1: x + w, y1: y + h };
      out.push(
        makePathPrim(
          rectToPath(x, y, w, h),
          rectToD(x, y, w, h),
          box,
          next,
          seq,
          combined,
        ),
      );
      return;
    }
    case "line": {
      stats.lines++;
      const x1 = numAttr(el, "x1");
      const y1 = numAttr(el, "y1");
      const x2 = numAttr(el, "x2");
      const y2 = numAttr(el, "y2");
      const box: BBox = {
        x0: Math.min(x1, x2),
        y0: Math.min(y1, y2),
        x1: Math.max(x1, x2),
        y1: Math.max(y1, y2),
      };
      out.push(
        makePathPrim(
          lineToPath(x1, y1, x2, y2),
          lineToD(x1, y1, x2, y2),
          box,
          next,
          seq,
          combined,
        ),
      );
      return;
    }
    case "circle":
    case "ellipse": {
      stats.ellipses++;
      const cx = numAttr(el, "cx");
      const cy = numAttr(el, "cy");
      const rx = tag === "circle" ? numAttr(el, "r") : numAttr(el, "rx");
      const ry = tag === "circle" ? numAttr(el, "r") : numAttr(el, "ry");
      if (rx <= 0 || ry <= 0) return;
      const box: BBox = { x0: cx - rx, y0: cy - ry, x1: cx + rx, y1: cy + ry };
      out.push(
        makePathPrim(
          ellipseToPath(cx, cy, rx, ry),
          ellipseToD(cx, cy, rx, ry),
          box,
          next,
          seq,
          combined,
        ),
      );
      return;
    }
    case "polygon":
    case "polyline": {
      stats.polys++;
      const pts = attr(el, "points");
      if (!pts) return;
      const p = pointsToPath(pts, tag === "polygon");
      if (!p) return;
      const d = pointsToD(pts, tag === "polygon");
      if (!d) return;
      const nums = pts.match(NUM_RE) ?? [];
      let box: BBox | null = null;
      for (let k = 0; k + 1 < nums.length; k += 2) {
        box = extend(box, Number(nums[k]), Number(nums[k + 1]));
      }
      out.push(makePathPrim(p, d, box, next, seq, combined));
      return;
    }
    case "text": {
      stats.texts++;
      const content = el.textContent ?? "";
      if (!content.trim()) return;
      const x = numAttr(el, "x");
      const y = numAttr(el, "y");
      const est = textEstBox(
        x,
        y,
        next.fontSizePx,
        content.length,
        next.textAnchor,
      );
      const eb = applyAffine(combined, {
        x0: est.x,
        y0: est.y,
        x1: est.x + est.w,
        y1: est.y + est.h,
      });
      const anchorX = combined.tx + x * combined.sx;
      const anchorY = combined.ty + y * combined.sy;
      out.push({
        kind: "text",
        seq,
        x: eb ? eb.x0 : anchorX,
        y: eb ? eb.y0 : anchorY,
        ax: anchorX,
        ay: anchorY,
        text: content,
        fill: next.fill,
        fontSizePx: next.fontSizePx * combined.sx,
        fontFamily: next.fontFamily,
        fontStyle: next.fontStyle,
        fontWeight: next.fontWeight,
        textAlign: next.textAnchor,
        opacity: next.opacity,
        w: eb ? eb.x1 - eb.x0 : -1,
        h: eb ? eb.y1 - eb.y0 : -1,
      });
      return;
    }
    case "a":
    case "tspan": {
      for (const child of Array.from(el.children)) {
        visit(child, next, combined, out, stats);
      }
      return;
    }
    default: {
      stats.skipped++;
      return;
    }
  }
}
const BUCKET_PX = 120;
export class PrimitiveIndex {
  private prims: ScorePrimitive[] = [];
  private buckets = new Map<number, number[]>();
  private always: number[] = [];
  private gens = new Int32Array(0);
  private queryGen = 0;
  private result: number[] = [];
  get count(): number {
    return this.prims.length;
  }
  get items(): readonly ScorePrimitive[] {
    return this.prims;
  }
  clear(): void {
    this.prims.length = 0;
    this.buckets.clear();
    this.always.length = 0;
    this.queryGen = 0;
    this.result.length = 0;
  }
  add(items: ScorePrimitive[]): void {
    const base = this.prims.length;
    if (this.gens.length < base + items.length) {
      const next = new Int32Array(Math.max(64, (base + items.length) * 2));
      next.set(this.gens);
      this.gens = next;
    }
    for (let k = 0; k < items.length; k++) {
      const prim = items[k];
      const idx = base + k;
      this.prims.push(prim);
      if (prim.w < 0) {
        this.always.push(idx);
        continue;
      }
      const b0 = Math.floor(prim.x / BUCKET_PX);
      if (!Number.isFinite(b0)) continue;
      const b1 = Math.floor((prim.x + prim.w) / BUCKET_PX);
      const end = Math.min(b1, b0 + 4096);
      for (let b = b0; b <= end; b++) {
        let bucket = this.buckets.get(b);
        if (!bucket) {
          bucket = [];
          this.buckets.set(b, bucket);
        }
        bucket.push(idx);
      }
    }
  }
  queryVisible(x0: number, x1: number): number[] {
    const gen = ++this.queryGen;
    const result = this.result;
    result.length = 0;
    for (let k = 0; k < this.always.length; k++) {
      const idx = this.always[k];
      this.gens[idx] = gen;
      result.push(idx);
    }
    const b0 = Math.floor(x0 / BUCKET_PX);
    const b1 = Math.floor(x1 / BUCKET_PX);
    if (!Number.isFinite(b0) || !Number.isFinite(b1)) return result;
    for (let b = b0; b <= b1; b++) {
      const bucket = this.buckets.get(b);
      if (!bucket) continue;
      for (let k = 0; k < bucket.length; k++) {
        const idx = bucket[k];
        if (this.gens[idx] === gen) continue;
        this.gens[idx] = gen;
        const p = this.prims[idx];
        if (p.x > x1 || p.x + p.w < x0) continue;
        result.push(idx);
      }
    }
    let sorted = true;
    for (let k = 1; k < result.length; k++) {
      if (this.prims[result[k]].seq < this.prims[result[k - 1]].seq) {
        sorted = false;
        break;
      }
    }
    if (!sorted) {
      result.sort((ia, ib) => this.prims[ia].seq - this.prims[ib].seq);
    }
    return result;
  }
}
