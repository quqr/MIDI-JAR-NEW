import { describe, it, expect } from "vitest";
import { getLayoutDimensions } from "@/components/Notation/layout";
import {
  defaultLayoutConfig,
  defaultDisplayConfig,
} from "@/components/Notation/types";

const baseOptions = (alteration: number) => ({
  staffClef: "treble" as const,
  alteration,
  layout: defaultLayoutConfig,
  display: defaultDisplayConfig,
});

describe("getLayoutDimensions 调号宽度", () => {
  it("多升号调不压缩谱面（scale 接近 1）", () => {
    // F# 大调 6 个升号，容器 600px
    const dim = getLayoutDimensions(600, 9999, baseOptions(6));
    expect(dim.scale).toBeGreaterThan(0.9);
  });
  it("noteStartX 随调号偏移量 ≈ 每记号 ~14px，而非 120px", () => {
    const cMajor = getLayoutDimensions(600, 9999, baseOptions(0));
    const fSharp = getLayoutDimensions(600, 9999, baseOptions(6));
    const delta = fSharp.noteStartX - cMajor.noteStartX;
    // 6 个升号 × ~14px = ~84px；120px/记号则 delta ≈ 720px
    expect(delta).toBeGreaterThan(40);
    expect(delta).toBeLessThan(150);
  });
});
