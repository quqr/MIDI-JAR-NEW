import { parseColor } from "@/helpers/color";
import { hsvToHex } from "./colorPicker";
import type { ColorMode, HsvState } from "./colorPicker";

/** 单个滑块通道的展示数据（key/值/上限/渐变轨道）。 */
export interface SliderChannel {
  key: string;
  value: number;
  max: number;
  track: string;
}

export const HUE_TRACK =
  "linear-gradient(to right, #f00 0%, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00 100%)";

/** hex → {r,g,b}（0-255 整数）；解析失败按黑处理。 */
export function rgb255OfHex(hex: string): { r: number; g: number; b: number } {
  const parsed = parseColor(hex);
  return {
    r: Math.round((parsed?.r ?? 0) * 255),
    g: Math.round((parsed?.g ?? 0) * 255),
    b: Math.round((parsed?.b ?? 0) * 255),
  };
}

/** hex → HSL（h 0-360，s/l 0-100）。 */
export function hslOf(hex: string): { h: number; s: number; l: number } {
  const parsed = parseColor(hex);
  if (!parsed) return { h: 0, s: 0, l: 0 };
  const r = parsed.r;
  const g = parsed.g;
  const b = parsed.b;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

/** HSL → {r,g,b}（0-255 整数）。 */
export function hslToRgb(next: { h: number; s: number; l: number }): {
  r: number;
  g: number;
  b: number;
} {
  const h = next.h / 360;
  const s = next.s / 100;
  const l = next.l / 100;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (pp: number, qq: number, tt: number): number => {
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return pp + (qq - pp) * 6 * tt;
    if (tt < 1 / 2) return qq;
    if (tt < 2 / 3) return pp + (qq - pp) * (2 / 3 - tt) * 6;
    return pp;
  };
  return {
    r: Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, h) * 255),
    b: Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  };
}

/**
 * 按当前色彩模式生成滑块通道列表（RGB / HSV / HSL 各 3 通道，
 * alpha 开启时追加 A 通道）。
 */
export function sliderChannels(
  hsv: HsvState,
  mode: ColorMode,
  alpha: boolean,
): SliderChannel[] {
  const list: SliderChannel[] = [];
  const h = Math.round(hsv.h);
  const hexNoAlpha = hsvToHex(hsv, false);
  const { r, g, b } = rgb255OfHex(hexNoAlpha);
  if (mode === "rgb") {
    list.push(
      {
        key: "R",
        value: r,
        max: 255,
        track: `linear-gradient(to right, rgb(0, ${g}, ${b}), rgb(255, ${g}, ${b}))`,
      },
      {
        key: "G",
        value: g,
        max: 255,
        track: `linear-gradient(to right, rgb(${r}, 0, ${b}), rgb(${r}, 255, ${b}))`,
      },
      {
        key: "B",
        value: b,
        max: 255,
        track: `linear-gradient(to right, rgb(${r}, ${g}, 0), rgb(${r}, ${g}, 255))`,
      },
    );
  } else if (mode === "hsv") {
    const s = Math.round(hsv.s * 100);
    const v = Math.round(hsv.v * 100);
    const sLow = hsvToHex({ h: hsv.h, s: 0, v: hsv.v, a: 1 }, false);
    const sHigh = hsvToHex({ h: hsv.h, s: 1, v: hsv.v, a: 1 }, false);
    const vLow = hsvToHex({ h: hsv.h, s: hsv.s, v: 0, a: 1 }, false);
    const vHigh = hsvToHex({ h: hsv.h, s: hsv.s, v: 1, a: 1 }, false);
    list.push(
      { key: "H", value: h, max: 360, track: HUE_TRACK },
      {
        key: "S",
        value: s,
        max: 100,
        track: `linear-gradient(to right, ${sLow}, ${sHigh})`,
      },
      {
        key: "V",
        value: v,
        max: 100,
        track: `linear-gradient(to right, ${vLow}, ${vHigh})`,
      },
    );
  } else {
    const { h: hh, s: hs, l: hl } = hslOf(hexNoAlpha);
    const sInt = Math.round(hs);
    const lInt = Math.round(hl);
    list.push(
      { key: "H", value: Math.round(hh), max: 360, track: HUE_TRACK },
      {
        key: "S",
        value: sInt,
        max: 100,
        track: `linear-gradient(to right, hsl(${Math.round(hh)}, 0%, ${lInt}%), hsl(${Math.round(hh)}, 100%, ${lInt}%))`,
      },
      {
        key: "L",
        value: lInt,
        max: 100,
        track: `linear-gradient(to right, hsl(${Math.round(hh)}, ${sInt}%, 0%), hsl(${Math.round(hh)}, ${sInt}%, 100%))`,
      },
    );
  }
  if (alpha) {
    list.push({
      key: "A",
      value: Math.round(hsv.a * 255),
      max: 255,
      track: "",
    });
  }
  return list;
}

/** 按当前色彩模式生成可复制的格式化字符串（rgb()/hsv()/hsl()，含 alpha）。 */
export function formatColorString(
  hsv: HsvState,
  mode: ColorMode,
  alpha: boolean,
): string {
  const hex = hsvToHex(hsv, alpha);
  const parsed = parseColor(hex);
  if (!parsed) return hex;
  const { r, g, b } = rgb255OfHex(hsvToHex(hsv, false));
  const a = parsed.a;
  if (mode === "rgb") {
    return alpha && a < 1
      ? `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(2))})`
      : `rgb(${r}, ${g}, ${b})`;
  }
  if (mode === "hsv") {
    const s = Math.round(hsv.s * 100);
    const v = Math.round(hsv.v * 100);
    return alpha && a < 1
      ? `hsv(${Math.round(hsv.h)}, ${s}%, ${v}%, ${Number(a.toFixed(2))})`
      : `hsv(${Math.round(hsv.h)}, ${s}%, ${v}%)`;
  }
  const { h, s, l } = hslOf(hex);
  return alpha && a < 1
    ? `hsl(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(l)}%, ${Number(a.toFixed(2))})`
    : `hsl(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(l)}%)`;
}
