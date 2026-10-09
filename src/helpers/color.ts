import { colord, extend } from "colord";
import harmoniesPlugin from "colord/plugins/harmonies";
import type { HarmonyType } from "colord/plugins/harmonies";
import mixPlugin from "colord/plugins/mix";
extend([harmoniesPlugin, mixPlugin]);
interface RGBColor {
  r: number;
  g: number;
  b: number;
}
export interface Rgb {
  r: number;
  g: number;
  b: number;
}
export interface RgbNorm {
  r: number;
  g: number;
  b: number;
}
export interface ParsedColor {
  r: number;
  g: number;
  b: number;
  a: number;
}
export type DaisyUIColorName =
  | "primary"
  | "secondary"
  | "accent"
  | "neutral"
  | "success"
  | "warning"
  | "error"
  | "info"
  | "base-100"
  | "base-200"
  | "base-300"
  | "base-content";
export type HarmonyName =
  | "complementary"
  | "analogous"
  | "triadic"
  | "splitComplementary"
  | "tetradic";
export function parseColor(
  input: string | null | undefined,
): ParsedColor | null {
  if (input == null) return null;
  const s = input.trim().toLowerCase();
  if (s === "" || s === "transparent" || s === "none") {
    return { r: 0, g: 0, b: 0, a: 0 };
  }
  const c = colord(s);
  if (!c.isValid()) return null;
  const rgba = c.toRgb();
  return { r: rgba.r / 255, g: rgba.g / 255, b: rgba.b / 255, a: rgba.a };
}
export function isValidHexColor(hex: string): boolean {
  return /^#?([a-f\d]{6}|[a-f\d]{8})$/i.test(hex);
}
export function colorHexToRGB(color: string): RGBColor {
  if (typeof color !== "string") return colorHexToRGB("000000");
  if (color.startsWith("#")) {
    return colorHexToRGB(color.substring(1));
  }
  if (color.length === 3) {
    return colorHexToRGB(
      `${color.substring(0, 1).repeat(2)}${color.substring(1, 2).repeat(2)}${color
        .substring(2, 3)
        .repeat(2)}`,
    );
  }
  if (color.length === 8) {
    return colorHexToRGB(color.substring(0, 6));
  }
  if (color.length === 6) {
    return {
      r: Math.min(255, parseInt(color.substring(0, 2), 16)) / 255,
      g: Math.min(255, parseInt(color.substring(2, 4), 16)) / 255,
      b: Math.min(255, parseInt(color.substring(4, 6), 16)) / 255,
    };
  }
  return colorHexToRGB("000000");
}
function rgb01ToHex(rgb: RGBColor): string {
  return `#${(
    (1 << 24) |
    ((rgb.r * 255) << 16) |
    ((rgb.g * 255) << 8) |
    (rgb.b * 255)
  )
    .toString(16)
    .slice(1)}`;
}
export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    "#" + [r, g, b].map((v) => clamp(v).toString(16).padStart(2, "0")).join("")
  );
}
export function hexToRgb(hex: string): Rgb | null {
  const result =
    /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})(?:[a-f\d]{2})?$/i.exec(hex);
  return result
    ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16),
      }
    : null;
}
export function toHex6(color: string): string {
  const hex = cssColorToHex(color);
  const rgb = hexToRgb(hex);
  return rgb ? rgbToHex(rgb.r, rgb.g, rgb.b) : color;
}
export function hexToRgba(hex: string, alpha: number): string {
  if (!isValidHexColor(hex)) return hex;
  const { r, g, b } = colorHexToRGB(hex);
  return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${alpha})`;
}
export function interpolateHex(low: string, high: string, t: number): string {
  const c1 = hexToRgb(low) ?? { r: 0, g: 0, b: 0 };
  const c2 = hexToRgb(high) ?? { r: 0, g: 0, b: 0 };
  const tClamped = Math.max(0, Math.min(1, t));
  const lerp = (a: number, b: number) => a + (b - a) * tClamped;
  return rgbToHex(lerp(c1.r, c2.r), lerp(c1.g, c2.g), lerp(c1.b, c2.b));
}
export function hslToHex(h: number, s: number, l: number): string {
  const sNorm = s / 100;
  const lNorm = l / 100;
  const a = sNorm * Math.min(lNorm, 1 - lNorm);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return lNorm - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  return `#${clamp(f(0)).toString(16).padStart(2, "0")}${clamp(f(8)).toString(16).padStart(2, "0")}${clamp(f(4)).toString(16).padStart(2, "0")}`;
}
export function hexToRgbNorm(hex: string): Rgb {
  const normalized = hex.replace("#", "").padEnd(6, "0");
  return {
    r: (parseInt(normalized.slice(0, 2), 16) || 0) / 255,
    g: (parseInt(normalized.slice(2, 4), 16) || 0) / 255,
    b: (parseInt(normalized.slice(4, 6), 16) || 0) / 255,
  };
}
export function hslToRgbNorm(h: number, s: number, l: number): RgbNorm {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    return l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
  };
  return { r: f(0), g: f(8), b: f(4) };
}
export function oklchToHex(L: number, C: number, H: number): string {
  const a_ = C * Math.cos((H * Math.PI) / 180);
  const b_ = C * Math.sin((H * Math.PI) / 180);
  const l_ = L + 0.3963377774 * a_ + 0.2158037573 * b_;
  const m_ = L - 0.1055613458 * a_ - 0.0638541728 * b_;
  const s_ = L - 0.0894841775 * a_ - 1.291485548 * b_;
  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;
  const rL = +4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
  const gL = -1.2684380046 * l3 + 2.6097575279 * m3 - 0.3413193965 * s3;
  const bL = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3;
  const srgbGamma = (c: number): number => {
    const v = Math.max(0, Math.min(1, c));
    return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  };
  const r = Math.round(srgbGamma(rL) * 255);
  const g = Math.round(srgbGamma(gL) * 255);
  const b = Math.round(srgbGamma(bL) * 255);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}
export function cssColorToHex(color: string): string {
  const hexMatch = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(color);
  if (hexMatch) return `#${hexMatch[1]}`;
  const oklchMatch = color.match(
    /^oklch\(\s*([\d.]+)%?\s+([\d.eE+-]+)\s+([\d.eE+-]+)\s*\)$/,
  );
  if (oklchMatch) {
    const L = parseFloat(oklchMatch[1]) / (color.includes("%") ? 100 : 1);
    const C = parseFloat(oklchMatch[2]);
    const H = parseFloat(oklchMatch[3]);
    return oklchToHex(L, C, H);
  }
  const rgbMatch = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (rgbMatch) {
    const r = parseInt(rgbMatch[1]).toString(16).padStart(2, "0");
    const g = parseInt(rgbMatch[2]).toString(16).padStart(2, "0");
    const b = parseInt(rgbMatch[3]).toString(16).padStart(2, "0");
    return `#${r}${g}${b}`;
  }
  const hslMatch = color.match(
    /hsla?\(\s*([\d.]+)\s*,\s*([\d.]+)%?\s*,\s*([\d.]+)%?/,
  );
  if (hslMatch) {
    const h = parseFloat(hslMatch[1]) / 360;
    const s = parseFloat(hslMatch[2]) / 100;
    const l = parseFloat(hslMatch[3]) / 100;
    const hue2rgb = (p: number, q: number, t: number): number => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const r = Math.round(hue2rgb(p, q, h + 1 / 3) * 255);
    const g = Math.round(hue2rgb(p, q, h) * 255);
    const b = Math.round(hue2rgb(p, q, h - 1 / 3) * 255);
    return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
  }
  if (typeof document !== "undefined") {
    const el = document.createElement("div");
    el.style.color = color;
    document.body.appendChild(el);
    const computed = getComputedStyle(el).color;
    document.body.removeChild(el);
    const m = computed.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    if (m) {
      const r = parseInt(m[1]).toString(16).padStart(2, "0");
      const g = parseInt(m[2]).toString(16).padStart(2, "0");
      const b = parseInt(m[3]).toString(16).padStart(2, "0");
      return `#${r}${g}${b}`;
    }
  }
  return color;
}
export function getLuminance(color: string): number {
  const normalize = (value: number) =>
    value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  const { r, g, b } = colorHexToRGB(color);
  return 0.2126 * normalize(r) + 0.7152 * normalize(g) + 0.0722 * normalize(b);
}
export function isLightColor(hex: string): boolean {
  return getLuminance(hex) >= 0.5;
}
export function lightenColor(hex: string, amount: number): string {
  const { r, g, b } = colorHexToRGB(hex);
  return rgb01ToHex({
    r: Math.min(1, r + (1 - r) * amount),
    g: Math.min(1, g + (1 - g) * amount),
    b: Math.min(1, b + (1 - b) * amount),
  });
}
export function darkenColor(hex: string, amount: number): string {
  const { r, g, b } = colorHexToRGB(hex);
  return rgb01ToHex({
    r: Math.max(0, r * (1 - amount)),
    g: Math.max(0, g * (1 - amount)),
    b: Math.max(0, b * (1 - amount)),
  });
}
export function readCssVar(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  try {
    const raw = getComputedStyle(document.documentElement)
      .getPropertyValue(name)
      .trim();
    return raw || fallback;
  } catch {
    return fallback;
  }
}

export function readDaisyUiColor(varName: string): string | null {
  if (typeof document === "undefined") return null;
  const el = document.createElement("div");
  el.style.color = `var(${varName})`;
  el.style.display = "none";
  document.body.appendChild(el);
  const computed = getComputedStyle(el).color;
  document.body.removeChild(el);
  const rgbMatch = computed.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (rgbMatch) {
    const r = parseInt(rgbMatch[1]);
    const g = parseInt(rgbMatch[2]);
    const b = parseInt(rgbMatch[3]);
    return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
  }
  const raw = readCssVar(varName, "");
  const oklchMatch = raw.match(/oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)/);
  if (oklchMatch) {
    return oklchToHex(
      parseFloat(oklchMatch[1]),
      parseFloat(oklchMatch[2]),
      parseFloat(oklchMatch[3]),
    );
  }
  const hslMatch = raw.match(/hsl\(\s*([\d.]+)\s+([\d.]+)%?\s+([\d.]+)%?/);
  if (hslMatch) {
    return hslToHex(
      parseFloat(hslMatch[1]),
      parseFloat(hslMatch[2]),
      parseFloat(hslMatch[3]),
    );
  }
  return null;
}
const DAISY_UI_DEFAULT_COLORS: Record<DaisyUIColorName, string> = {
  primary: "#570df8",
  secondary: "#f000b5",
  accent: "#37cdbe",
  neutral: "#3d4451",
  success: "#36d399",
  warning: "#fcb716",
  error: "#f87272",
  info: "#3abff8",
  "base-100": "#ffffff",
  "base-200": "#f2f2f2",
  "base-300": "#e5e6e6",
  "base-content": "#1f2937",
};
function getDaisyUiDefaultColor(colorName: DaisyUIColorName): string {
  return DAISY_UI_DEFAULT_COLORS[colorName] || "#000000";
}
export function getDaisyUIColor(colorName: DaisyUIColorName): string {
  try {
    if (typeof document === "undefined") {
      return getDaisyUiDefaultColor(colorName);
    }
    const color = readCssVar(`--color-${colorName}`, "");
    if (!color) return getDaisyUiDefaultColor(colorName);
    return cssColorToHex(color);
  } catch {
    return getDaisyUiDefaultColor(colorName);
  }
}
const HARMONY_SCHEMES: Record<HarmonyName, HarmonyType> = {
  complementary: "complementary",
  analogous: "analogous",
  triadic: "triadic",
  splitComplementary: "split-complementary",
  tetradic: "tetradic",
};
export function harmonyColors(hex: string, name: HarmonyName): string[] {
  const base = colord(hex);
  if (!base.isValid()) return [];
  const source = base.toHex();
  return base
    .harmonies(HARMONY_SCHEMES[name])
    .map((c) => c.toHex())
    .filter((h) => h !== source);
}
export function tints(hex: string, count = 9): string[] {
  const base = colord(hex);
  if (!base.isValid()) return [];
  return Array.from(
    { length: count },
    (_, i) => base.mix("#ffffff", (i + 1) / (count + 1)).toHex() as string,
  );
}
export function shades(hex: string, count = 9): string[] {
  const base = colord(hex);
  if (!base.isValid()) return [];
  return Array.from({ length: count }, (_, i) =>
    base.mix("#000000", (i + 1) / (count + 1)).toHex(),
  );
}
interface EyeDropperResult {
  sRGBHex: string;
}
interface EyeDropperInstance {
  open(options?: { signal?: AbortSignal }): Promise<EyeDropperResult>;
}
declare global {
  interface Window {
    EyeDropper?: new () => EyeDropperInstance;
  }
}
export function isEyeDropperSupported(): boolean {
  return (
    typeof window !== "undefined" && typeof window.EyeDropper === "function"
  );
}
export async function pickColorWithEyeDropper(): Promise<string | null> {
  if (!isEyeDropperSupported()) return null;
  try {
    const result = await new window.EyeDropper!().open();
    return result.sRGBHex.toLowerCase();
  } catch {
    return null;
  }
}
