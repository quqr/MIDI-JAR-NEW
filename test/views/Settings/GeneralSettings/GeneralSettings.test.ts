import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { nextTick } from "vue";
import i18n from "@/locales/i18n";
import GeneralSettings from "@/views/Settings/GeneralSettings/GeneralSettings.vue";
import { useThemeStore } from "@/stores/theme";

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
  return { wrapper };
}

beforeEach(() => {
  localStorage.clear();
  i18n.global.locale.value = "zh";
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
});

describe("通用设置 · schema 渲染与字段重置", () => {
  it("音源字段已移至音源页，通用页不再渲染 toneSource", () => {
    const { wrapper: w } = mountGeneral();
    expect(w.find('[data-setting-field="toneSource"]').exists()).toBe(false);
    expect(w.find('[data-setting-field="language"]').exists()).toBe(true);
    expect(w.find('[data-setting-field="showFps"]').exists()).toBe(true);
  });

  it("主题选择器通过控件注册表渲染，偏离默认主题时可单项重置", async () => {
    const { wrapper: w } = mountGeneral();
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
