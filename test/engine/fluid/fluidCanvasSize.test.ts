import { describe, it, expect } from "vitest";
import { resolveFluidCanvasBufferSize } from "@/engine/fluid/FluidSimulation";
function detachedCanvas(width: number, height: number) {
  return { clientWidth: 0, clientHeight: 0, width, height };
}
function laidOutCanvas(clientWidth: number, clientHeight: number) {
  return { clientWidth, clientHeight, width: 0, height: 0 };
}
describe("resolveFluidCanvasBufferSize", () => {
  it("离屏 canvas 沿用自身属性尺寸，不被清零", () => {
    const size = resolveFluidCanvasBufferSize(detachedCanvas(426, 240));
    expect(size).toEqual({ width: 426, height: 240 });
  });
  it("离屏 canvas 解析结果幂等（不会逐帧膨胀）", () => {
    let width = 426;
    let height = 240;
    for (let i = 0; i < 10; i++) {
      const size = resolveFluidCanvasBufferSize(detachedCanvas(width, height));
      width = size.width;
      height = size.height;
    }
    expect({ width, height }).toEqual({ width: 426, height: 240 });
  });
  it("可见 canvas 按 CSS 布局尺寸 × dpr 解析", () => {
    const dpr = window.devicePixelRatio || 1;
    const size = resolveFluidCanvasBufferSize(laidOutCanvas(800, 600));
    expect(size).toEqual({
      width: Math.floor(800 * dpr),
      height: Math.floor(600 * dpr),
    });
  });
});
