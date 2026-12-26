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

describe("通用设置 · schema 渲染与字段重置", () => {
  it("主题选择器通过控件注册表渲染，偏离默认主题时可单项重置", async () => {
    const { wrapper: w } = mountGeneral();
    const { useThemeStore } = await import("@/stores/theme");
    const theme = useThemeStore();
    expect(theme.currentTheme).toBe("light");
    expect(w.find('[data-setting-field="theme"]').exists()).toBe(true);
    expect(w.find('[data-testid="reset-field-theme"]').exists()).toBe(false);
    theme.setTheme("dark");
    await nextTick();
    const reset = w.find('[data-testid="reset-field-theme"]');
    expect(reset.exists()).toBe(true);
    expect(reset.attributes("aria-label")).toContain(
      i18n.global.t("settings.generalSettings.theme"),
    );
    await reset.trigger("click");
    expect(theme.currentTheme).toBe("light");
    expect(w.find('[data-testid="reset-field-theme"]').exists()).toBe(false);
  });

  it("显示帧数开关写入统一设置服务，可单项重置", async () => {
    const { wrapper: w } = mountGeneral();
    const { getSetting } = await import("@/settings/service");
    const toggle = w.find(
      '[data-setting-field="showFps"] input[role="switch"]',
    );
    expect(getSetting("general.showFps")).toBe(false);
    await toggle.setValue(true);
    expect(getSetting("general.showFps")).toBe(true);
    const reset = w.find('[data-testid="reset-field-showFps"]');
    expect(reset.exists()).toBe(true);
    await reset.trigger("click");
    expect(getSetting("general.showFps")).toBe(false);
  });
});
