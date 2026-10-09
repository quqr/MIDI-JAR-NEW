import { describe, expect, it } from "vitest";
import {
  formatColorString,
  hslOf,
  hslToRgb,
  rgb255OfHex,
  sliderChannels,
} from "@/components/common/colorPickerSliders";
import { hsvToHex } from "@/components/common/colorPicker";

describe("rgb255OfHex", () => {
  it("hex 转 0-255 整数", () => {
    expect(rgb255OfHex("#ff0000")).toEqual({ r: 255, g: 0, b: 0 });
    expect(rgb255OfHex("#336699")).toEqual({ r: 51, g: 102, b: 153 });
  });

  it("非法输入按黑处理", () => {
    expect(rgb255OfHex("not-a-color")).toEqual({ r: 0, g: 0, b: 0 });
  });
});

describe("hslOf / hslToRgb 往返", () => {
  it("纯色往返一致", () => {
    for (const hex of ["#ff0000", "#00ff00", "#0000ff", "#336699"]) {
      const rgb = rgb255OfHex(hex);
      const back = hslToRgb(hslOf(hex));
      expect(back).toEqual(rgb);
    }
  });

  it("hslOf 已知值", () => {
    // 红色 h=0 s=100 l=50
    expect(hslOf("#ff0000")).toEqual({ h: 0, s: 100, l: 50 });
  });

  it("灰色 h=0 s=0", () => {
    const { s } = hslOf("#808080");
    expect(s).toBe(0);
  });
});

describe("sliderChannels", () => {
  const base = { h: 180, s: 0.5, v: 0.8, a: 1 };

  it("三种模式各产 3 通道，key 正确", () => {
    for (const [mode, keys] of [
      ["rgb", ["R", "G", "B"]],
      ["hsv", ["H", "S", "V"]],
      ["hsl", ["H", "S", "L"]],
    ] as const) {
      const ch = sliderChannels(base, mode, false);
      expect(ch.map((c) => c.key)).toEqual(keys);
    }
  });

  it("alpha 开启时追加 A 通道", () => {
    const ch = sliderChannels(base, "rgb", true);
    expect(ch).toHaveLength(4);
    expect(ch[3].key).toBe("A");
    expect(ch[3].max).toBe(255);
  });

  it("通道值都在 0-max 范围内", () => {
    for (const ch of sliderChannels(base, "hsv", true)) {
      expect(ch.value).toBeGreaterThanOrEqual(0);
      expect(ch.value).toBeLessThanOrEqual(ch.max);
    }
  });
});

describe("formatColorString", () => {
  const red = { h: 0, s: 1, v: 1, a: 1 };

  it("rgb 模式", () => {
    expect(formatColorString(red, "rgb", false)).toBe("rgb(255, 0, 0)");
  });

  it("hsv 模式", () => {
    expect(formatColorString(red, "hsv", false)).toBe("hsv(0, 100%, 100%)");
  });

  it("hsl 模式", () => {
    expect(formatColorString(red, "hsl", false)).toBe("hsl(0, 100%, 50%)");
  });

  it("alpha < 1 时输出带透明度", () => {
    const semi = { ...red, a: 0.5 };
    expect(formatColorString(semi, "rgb", true)).toBe("rgba(255, 0, 0, 0.5)");
  });

  it("alpha=1 时即使开启 alpha 开关也不带透明度", () => {
    expect(formatColorString(red, "rgb", true)).toBe("rgb(255, 0, 0)");
  });

  it("与 hsvToHex 输出一致可解析", () => {
    const hex = hsvToHex({ h: 210, s: 0.6, v: 0.9, a: 1 }, false);
    expect(rgb255OfHex(hex)).toEqual(hslToRgb(hslOf(hex)));
  });
});
