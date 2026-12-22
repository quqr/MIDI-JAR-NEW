import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import i18n from "@/locales/i18n";
import ScoreViewport from "@/views/ScoreScroll/components/ScoreViewport.vue";
import { PrimitiveIndex } from "@/views/ScoreScroll/utils/primitives";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
});
afterAll(() => {
  vi.unstubAllGlobals();
});

function mountViewport(overrides: Record<string, unknown> = {}) {
  return mount(ScoreViewport, {
    props: {
      zoom: 1,
      scanlinePosition: 50,
      showScanline: false,
      showFlyIn: false,
      flyInDistance: 0,
      flyInScatter: 0,
      flyInDelay: 0,
      flyInDuration: 0,
      showFlyOut: false,
      flyOutDistance: 0,
      flyOutScatter: 0,
      flyOutDelay: 0,
      flyOutDuration: 0,
      showGlow: false,
      glowFullBand: false,
      playheadX: 0,
      playheadY: 0,
      glowRange: 0,
      glowIntensity: 0,
      tintColor: "",
      background: "theme",
      customColor: "",
      dark: false,
      primitives: new PrimitiveIndex(),
      primitivesVersion: 0,
      loading: false,
      playbackState: "idle",
      ...overrides,
    },
    global: { plugins: [i18n] },
  });
}

describe("ScoreViewport 缩放按钮", () => {
  it("放大与缩小发出不同的缩放值，Reset 回到 100%", async () => {
    const wrapper = mountViewport();
    const zoomIn = wrapper.find('button[aria-label="zoom-in"]');
    const zoomOut = wrapper.find('button[aria-label="zoom-out"]');
    const reset = wrapper.find('button[aria-label="reset-view"]');

    await zoomIn.trigger("click");
    const first = wrapper.emitted("update:zoom") as number[][];
    expect(first).toBeDefined();
    expect(first[0]![0]).toBeCloseTo(1.2, 5);

    await wrapper.setProps({ zoom: first[0]![0] });
    await zoomOut.trigger("click");
    const zoomEvents = wrapper.emitted("update:zoom") as number[][];
    expect(zoomEvents[1]![0]).toBeCloseTo(1, 5);

    await wrapper.setProps({ zoom: 1.2 });
    await reset.trigger("click");
    const events = wrapper.emitted("update:zoom") as number[][];
    expect(events[events.length - 1]![0]).toBe(1);
  });
});
