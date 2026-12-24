import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { nextTick } from "vue";
import i18n from "@/locales/i18n";
import GeneralSettings from "@/views/Settings/GeneralSettings/GeneralSettings.vue";
import { useVstStore } from "@/stores/vst";

const mocks = vi.hoisted(() => ({
  inTauri: false,
}));

vi.mock("@/utils/tauri", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/utils/tauri")>();
  return {
    ...actual,
    isTauri: () => mocks.inTauri,
  };
});

let wrapper: VueWrapper | null = null;

function mountGeneral() {
  const pinia = createPinia();
  setActivePinia(pinia);
  wrapper = mount(GeneralSettings, {
    global: {
      plugins: [pinia, i18n],
      stubs: { ThemePicker: true },
    },
  });
  return { wrapper, store: useVstStore() };
}

function toneSourceSelect(w: VueWrapper) {
  return w.find('[data-setting-field="toneSource"] select');
}

beforeEach(() => {
  localStorage.clear();
  mocks.inTauri = false;
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
});

describe("通用设置 · 音源字段", () => {
  it("Web 端只提供钢琴采样与无音源", () => {
    const { wrapper: w } = mountGeneral();
    const options = toneSourceSelect(w).findAll("option");
    expect(options.map((o) => o.attributes("value"))).toEqual([
      "piano",
      "none",
    ]);
    expect(options.map((o) => o.text())).toEqual(
      expect.arrayContaining([
        i18n.global.t("vst.sourcePiano"),
        i18n.global.t("vst.sourceNone"),
      ]),
    );
  });

  it("桌面端提供钢琴采样、VST 与无音源，并改写共享音源状态", async () => {
    mocks.inTauri = true;
    const { wrapper: w, store } = mountGeneral();
    const options = toneSourceSelect(w).findAll("option");
    expect(options.map((o) => o.attributes("value"))).toEqual([
      "piano",
      "vst",
      "none",
    ]);
    expect(store.toneSource).toBe("piano");
    await toneSourceSelect(w).setValue("none");
    await nextTick();
    expect(store.toneSource).toBe("none");
  });
});
