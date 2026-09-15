import { vi, beforeEach } from "vitest";
import { mockTransport } from "./src/__mocks__/tone";
beforeEach(() => {
  mockTransport.bpm.value = 120;
  mockTransport.seconds = 0;
  mockTransport.position = "0:0:0";
  mockTransport.state = "stopped";
  mockTransport.loop = false;
  mockTransport.loopStart = 0;
  mockTransport.loopEnd = 0;
  rafCallbacks.clear();
  rafId = 0;
});
const mockCanvasContext = {
  fillStyle: "",
  strokeStyle: "",
  lineWidth: 1,
  font: "10px sans-serif",
  textAlign: "left" as const,
  textBaseline: "top" as const,
  globalAlpha: 1,
  globalCompositeOperation: "source-over" as const,
  clearRect: vi.fn(),
  fillRect: vi.fn(),
  strokeRect: vi.fn(),
  fillText: vi.fn(),
  strokeText: vi.fn(),
  measureText: vi.fn(() => ({ width: 10 })),
  beginPath: vi.fn(),
  closePath: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  arc: vi.fn(),
  arcTo: vi.fn(),
  rect: vi.fn(),
  ellipse: vi.fn(),
  fill: vi.fn(),
  stroke: vi.fn(),
  clip: vi.fn(),
  save: vi.fn(),
  restore: vi.fn(),
  translate: vi.fn(),
  rotate: vi.fn(),
  scale: vi.fn(),
  transform: vi.fn(),
  setTransform: vi.fn(),
  resetTransform: vi.fn(),
  createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
  createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
  createPattern: vi.fn(),
  drawImage: vi.fn(),
  getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(4) })),
  putImageData: vi.fn(),
  createImageData: vi.fn(() => ({ data: new Uint8ClampedArray(4) })),
  setLineDash: vi.fn(),
  getLineDash: vi.fn(() => []),
  lineDashOffset: 0,
};
HTMLCanvasElement.prototype.getContext = vi.fn(function (
  this: HTMLCanvasElement,
  contextId: string,
  _options?: unknown,
): RenderingContext | null {
  if (contextId === "2d") {
    return mockCanvasContext as unknown as CanvasRenderingContext2D;
  }
  return null;
}) as typeof HTMLCanvasElement.prototype.getContext;
let rafId = 0;
const rafCallbacks = new Map<number, FrameRequestCallback>();
const MAX_RAF_CALLBACKS = 1000; // 防止 Map 溢出
globalThis.requestAnimationFrame = vi.fn((cb: FrameRequestCallback): number => {
  const id = ++rafId;
  if (rafCallbacks.size >= MAX_RAF_CALLBACKS) {
    rafCallbacks.clear();
  }
  rafCallbacks.set(id, cb);
  return id;
});
globalThis.cancelAnimationFrame = vi.fn((id: number) => {
  rafCallbacks.delete(id);
});
if (!globalThis.performance) {
  globalThis.performance = {
    now: () => Date.now(),
  } as Performance;
}
declare global {
  var advanceTestTime: (ms: number) => void;
}
globalThis.advanceTestTime = (ms: number) => {
  const secondsAdvance = ms / 1000;
  mockTransport.seconds += secondsAdvance;
};
