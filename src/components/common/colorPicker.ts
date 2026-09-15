import { colord } from "colord";
import { isValidHexColor, parseColor, type HarmonyName } from "@/helpers/color";
import { loadFromStorage, saveToStorage } from "@/helpers/storage";
export type ColorMode = "rgb" | "hsv" | "hsl";
export type { HarmonyName };
export interface HsvState {
  h: number;
  s: number;
  v: number;
  a: number;
}
export function hexToHsv(hex: string): HsvState {
  const hsv = colord(hex).toHsv();
  return { h: hsv.h, s: hsv.s / 100, v: hsv.v / 100, a: hsv.a };
}
export function hsvToHex(state: HsvState, alpha: boolean): string {
  const a = alpha ? Math.max(0, Math.min(1, state.a)) : 1;
  const { r, g, b } = colord({
    h: state.h,
    s: state.s * 100,
    v: state.v * 100,
    a,
  }).toRgb();
  const byte = (n: number): string =>
    Math.round(n).toString(16).padStart(2, "0");
  const base = `#${byte(r)}${byte(g)}${byte(b)}`;
  if (!alpha || a >= 1) return base;
  return `${base}${byte(a * 255)}`;
}
export interface WheelPoint {
  x: number;
  y: number;
}
export function hueVector(hue: number): WheelPoint {
  const rad = (hue * Math.PI) / 180;
  return { x: Math.sin(rad), y: -Math.cos(rad) };
}
export function offsetToHue(dx: number, dy: number): number {
  return ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
}
export function triangleVertices(
  hue: number,
  radius: number,
): [WheelPoint, WheelPoint, WheelPoint] {
  const h = hueVector(hue);
  const w = hueVector(hue + 120);
  const k = hueVector(hue + 240);
  return [
    { x: h.x * radius, y: h.y * radius },
    { x: w.x * radius, y: w.y * radius },
    { x: k.x * radius, y: k.y * radius },
  ];
}
export function barycentric(
  p: WheelPoint,
  [vh, vw, vk]: [WheelPoint, WheelPoint, WheelPoint],
): { hc: number; wc: number; kc: number } {
  const denom = (vw.y - vk.y) * (vh.x - vk.x) + (vk.x - vw.x) * (vh.y - vk.y);
  if (Math.abs(denom) < 1e-9) return { hc: 0, wc: 0, kc: 1 };
  const hc =
    ((vw.y - vk.y) * (p.x - vk.x) + (vk.x - vw.x) * (p.y - vk.y)) / denom;
  const wc =
    ((vk.y - vh.y) * (p.x - vk.x) + (vh.x - vk.x) * (p.y - vk.y)) / denom;
  return { hc, wc, kc: 1 - hc - wc };
}
export function clampToTriangle(
  p: WheelPoint,
  verts: [WheelPoint, WheelPoint, WheelPoint],
): WheelPoint {
  const [a, b, c] = verts;
  const closestOnSeg = (
    pt: WheelPoint,
    pa: WheelPoint,
    pb: WheelPoint,
  ): WheelPoint => {
    const abx = pb.x - pa.x;
    const aby = pb.y - pa.y;
    const t = Math.max(
      0,
      Math.min(
        1,
        ((pt.x - pa.x) * abx + (pt.y - pa.y) * aby) / (abx * abx + aby * aby),
      ),
    );
    return { x: pa.x + abx * t, y: pa.y + aby * t };
  };
  const { hc, wc, kc } = barycentric(p, verts);
  if (hc >= -1e-9 && wc >= -1e-9 && kc >= -1e-9) return { x: p.x, y: p.y };
  const candidates = [
    closestOnSeg(p, a, b),
    closestOnSeg(p, b, c),
    closestOnSeg(p, c, a),
  ];
  let best = candidates[0];
  let bestD = Infinity;
  for (const q of candidates) {
    const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return best;
}
export function pointToSv(
  p: WheelPoint,
  verts: [WheelPoint, WheelPoint, WheelPoint],
): { s: number; v: number } {
  const { hc, wc } = barycentric(p, verts);
  const cH = Math.max(0, hc);
  const cW = Math.max(0, wc);
  const sum = cH + cW;
  return { s: sum > 1e-6 ? cH / sum : 0, v: Math.max(0, Math.min(1, sum)) };
}
export function svToPoint(
  s: number,
  v: number,
  verts: [WheelPoint, WheelPoint, WheelPoint],
): WheelPoint {
  const hc = v * s;
  const wc = v * (1 - s);
  const kc = 1 - v;
  const [vh, vw, vk] = verts;
  return {
    x: hc * vh.x + wc * vw.x + kc * vk.x,
    y: hc * vh.y + wc * vw.y + kc * vk.y,
  };
}
export function drawHsvTriangle(
  canvas: HTMLCanvasElement,
  hue: number,
  cssSize: number,
  radius: number,
): void {
  const dpr = 2;
  canvas.width = cssSize * dpr;
  canvas.height = cssSize * dpr;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const img = ctx.createImageData(canvas.width, canvas.height);
  const data = img.data;
  const half = cssSize / 2;
  const local = triangleVertices(hue, radius).map((p) => ({
    x: p.x + half,
    y: p.y + half,
  })) as [WheelPoint, WheelPoint, WheelPoint];
  const hueRgb = parseColor(hsvToHex({ h: hue, s: 1, v: 1, a: 1 }, false)) ?? {
    r: 0,
    g: 0,
    b: 0,
    a: 1,
  };
  for (let py = 0; py < canvas.height; py++) {
    for (let px = 0; px < canvas.width; px++) {
      const { hc, wc, kc } = barycentric({ x: px / dpr, y: py / dpr }, local);
      const i = (py * canvas.width + px) * 4;
      if (hc >= -1e-4 && wc >= -1e-4 && kc >= -1e-4) {
        data[i] = Math.round(Math.min(1, hc * hueRgb.r + wc) * 255);
        data[i + 1] = Math.round(Math.min(1, hc * hueRgb.g + wc) * 255);
        data[i + 2] = Math.round(Math.min(1, hc * hueRgb.b + wc) * 255);
        data[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}
export const RECENTS_KEY = "midi-jar-color-picker-recents";
export const RECENTS_MAX = 10;
export function loadRecentColors(): string[] {
  const stored = loadFromStorage<string[]>({
    key: RECENTS_KEY,
    defaultValue: [],
  });
  return Array.isArray(stored)
    ? stored.filter((c) => typeof c === "string" && isValidHexColor(c))
    : [];
}
export function pushRecentColor(recents: string[], hex: string): string[] {
  return [hex, ...recents.filter((c) => c !== hex)].slice(0, RECENTS_MAX);
}
export function saveRecentColors(recents: string[]): void {
  saveToStorage(RECENTS_KEY, recents);
}
