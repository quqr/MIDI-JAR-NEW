import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { nextTick } from "vue";
import i18n from "@/locales/i18n";
import ToneSourceIndicator from "@/views/Layout/components/ToneSourceIndicator.vue";
import * as pianoSampler from "@/services/piano/pianoSampler";
import { useVstStore } from "@/stores/vst";

vi.mock("@/services/piano/pianoSampler", async () => {
  const { ref } = await import("vue");
  return {
    pianoSamplerState: {
      status: ref("idle"),
      error: ref<string | null>(null),
    },
    getPianoSamplerStatus: vi.fn(() => "idle"),
    getPianoAudioNow: vi.fn(() => null),
    ensurePianoContextRunning: vi.fn(async () => true),
    preloadPianoSampler: vi.fn(async () => {}),
    pianoNoteOn: vi.fn(),
    pianoNoteOff: vi.fn(),
    pianoAllNotesOff: vi.fn(),
    pianoScheduleNote: vi.fn(),
    pianoStopScheduled: vi.fn(),
    disposePianoSampler: vi.fn(),
  };
});

const mocks = vi.hoisted(() => ({
  inTauri: false,
  mobile: false,
}));

vi.mock("@/utils/tauri", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/utils/tauri")>();
  return {
    ...actual,
    isTauri: () => mocks.inTauri,
  };
});

vi.mock("@/utils/platform", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/utils/platform")>();
  return {
    ...actual,
    isMobilePlatform: () => mocks.mobile,
  };
});

const samplerState = pianoSampler.pianoSamplerState as unknown as {
  status: { value: string };
  error: { value: string | null };
};

let wrapper: VueWrapper | null = null;

function mountIndicator() {
  const pinia = createPinia();
  setActivePinia(pinia);
  wrapper = mount(ToneSourceIndicator, {
    global: {
      plugins: [pinia, i18n],
      stubs: {
        RouterLink: {
          props: ["to"],
          template: '<a :data-to="to"><slot /></a>',
        },
      },
    },
  });
  return { wrapper, store: useVstStore() };
}

beforeEach(() => {
  localStorage.clear();
  mocks.inTauri = false;
  mocks.mobile = false;
  samplerState.status.value = "idle";
  samplerState.error.value = null;
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
});

describe("音源状态指示器", () => {
  it("Web 端钢琴采样指向通用设置", () => {
    const { wrapper: w } = mountIndicator();
    const link = w.find("a");
    expect(link.attributes("data-to")).toBe("/settings/general");
    expect(link.text()).toBe(i18n.global.t("vst.indicatorPiano"));
    expect(link.classes()).toContain("badge-ghost");
  });

  it("桌面端钢琴采样指向 VST 页面", () => {
    mocks.inTauri = true;
    const { wrapper: w } = mountIndicator();
    expect(w.find("a").attributes("data-to")).toBe("/vst");
  });

  it("就绪时显示主色徽标", async () => {
    const { wrapper: w } = mountIndicator();
    samplerState.status.value = "ready";
    await nextTick();
    expect(w.find("a").classes()).toContain("badge-primary");
    expect(w.text()).toBe(i18n.global.t("vst.indicatorPiano"));
  });

  it("加载中与失败状态有对应文案和样式", async () => {
    const { wrapper: w } = mountIndicator();
    samplerState.status.value = "loading";
    await nextTick();
    expect(w.text()).toBe(i18n.global.t("vst.indicatorPianoLoading"));
    expect(w.find("a").classes()).toContain("badge-ghost");
    samplerState.status.value = "error";
    samplerState.error.value = "decode failed";
    await nextTick();
    expect(w.text()).toBe(i18n.global.t("vst.indicatorPianoError"));
    expect(w.find("a").classes()).toContain("badge-error");
    expect(w.find("a").attributes("title")).toContain("decode failed");
  });

  it("VST 音源显示插件名，无音源保持静默样式", async () => {
    const { wrapper: w, store } = mountIndicator();
    store.toneSource = "vst";
    await nextTick();
    expect(w.text()).toBe(i18n.global.t("vst.sourceVst"));
    store.toneSource = "none";
    await nextTick();
    expect(w.text()).toBe(i18n.global.t("vst.indicatorNone"));
    expect(w.find("a").classes()).toContain("opacity-60");
  });
});
