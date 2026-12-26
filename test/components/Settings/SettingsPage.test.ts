import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { nextTick } from "vue";
import i18n from "@/locales/i18n";
import SettingsPage from "@/components/Settings/SettingsPage.vue";
import type { SettingsPageSchema } from "@/components/Settings/pageSchema";
import { getSetting, setSetting } from "@/settings/service";
import { clearToasts, useToast } from "@/composables/useToast";
import { useVstStore } from "@/stores/vst";

const onChangeSpy = vi.fn();

const schema: SettingsPageSchema = {
  id: "demo",
  sections: [
    {
      id: "display",
      titleKey: "settings.generalSettings.sectionDisplay",
      icon: "translate",
      fields: [
        {
          key: "language",
          path: "general.language",
          control: "select",
          options: [
            { label: "English", value: "en" },
            { label: "简体中文", value: "zh" },
          ],
          onChange: onChangeSpy,
        },
        {
          key: "showFps",
          path: "general.showFps",
          control: "toggle",
        },
      ],
    },
    {
      id: "toneSource",
      titleKey: "settings.generalSettings.toneSource",
      icon: "music",
      fields: [
        {
          key: "toneSource",
          path: "toneSource.toneSource",
          control: "widget",
          widget: "toneSource",
          layout: "stack",
          hideLabel: true,
          descriptionKey: "toneSourceHint",
        },
      ],
    },
  ],
};

let wrapper: VueWrapper | null = null;

function mountPage() {
  const pinia = createPinia();
  setActivePinia(pinia);
  wrapper = mount(SettingsPage, {
    props: {
      schema,
      i18nPrefix: "settings.generalSettings",
    },
    global: { plugins: [pinia, i18n] },
  });
  return wrapper;
}

beforeEach(() => {
  localStorage.clear();
  i18n.global.locale.value = "zh";
  onChangeSpy.mockClear();
  clearToasts();
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  clearToasts();
  vi.restoreAllMocks();
});

describe("SettingsPage 通用渲染器", () => {
  it("按 schema 渲染区块卡片、字段标签与说明，且不再折叠嵌套", () => {
    const w = mountPage();
    const sections = w.findAll("[data-setting-section]");
    expect(sections.map((s) => s.attributes("data-setting-section"))).toEqual([
      "display",
      "toneSource",
    ]);
    expect(w.find(".collapse").exists()).toBe(false);
    const display = w.find('[data-setting-section="display"]');
    expect(display.text()).toContain("语言与显示");
    expect(display.text()).toContain("语言");
    expect(display.text()).toContain("选择应用语言");
    expect(display.text()).toContain("显示帧数");
    expect(
      display
        .find('[data-setting-field="showFps"] input[role="switch"]')
        .exists(),
    ).toBe(true);
    expect(w.find('[data-setting-field="language"] select').exists()).toBe(
      true,
    );
    const tone = w.find('[data-setting-section="toneSource"]');
    expect(tone.text()).toContain("选择键盘与播放使用的发声方式");
  });

  it("字段变化通过统一设置服务写入，偏离默认值时才出现字段级重置", async () => {
    const w = mountPage();
    expect(w.find('[data-testid="reset-field-showFps"]').exists()).toBe(false);
    const toggle = w.find(
      '[data-setting-field="showFps"] input[role="switch"]',
    );
    await toggle.setValue(true);
    expect(getSetting("general.showFps")).toBe(true);
    const resetBtn = w.find('[data-testid="reset-field-showFps"]');
    expect(resetBtn.exists()).toBe(true);
    expect(resetBtn.attributes("aria-label")).toContain("显示帧数");

    await resetBtn.trigger("click");
    expect(getSetting("general.showFps")).toBe(false);
    expect(w.find('[data-testid="reset-field-showFps"]').exists()).toBe(false);
    const toasts = useToast().toasts.value;
    expect(toasts.length).toBe(1);
    expect(toasts[0]!.message).toContain("已恢复默认值");
    expect(toasts[0]!.message).toContain("显示帧数");
  });

  it("下拉选择走服务写入并触发字段 onChange 钩子，字段重置同样触发钩子", async () => {
    const w = mountPage();
    const initial = String(getSetting("general.language") ?? "zh");
    const next = initial === "en" ? "zh" : "en";
    const select = w.find('[data-setting-field="language"] select');
    await select.setValue(next);
    expect(getSetting("general.language")).toBe(next);
    expect(onChangeSpy).toHaveBeenLastCalledWith(
      next,
      expect.any(Object),
      expect.any(Function),
    );
    const reset = w.find('[data-testid="reset-field-language"]');
    expect(reset.exists()).toBe(true);
    onChangeSpy.mockClear();
    await reset.trigger("click");
    expect(getSetting("general.language")).toBe(initial);
    expect(onChangeSpy).toHaveBeenCalled();
    expect(onChangeSpy.mock.calls[0]![0]).toBe(initial);
  });

  it("控件注册表中的自定义控件（toneSource）参与绑定与字段重置", async () => {
    const w = mountPage();
    const select = w.find('[data-setting-field="toneSource"] select');
    expect(select.exists()).toBe(true);
    expect(select.findAll("option").map((o) => o.attributes("value"))).toEqual([
      "piano",
      "none",
    ]);
    await select.setValue("none");
    expect(useVstStore().toneSource).toBe("none");
    expect(getSetting("toneSource.toneSource")).toBe("none");

    const reset = w.find('[data-testid="reset-field-toneSource"]');
    expect(reset.exists()).toBe(true);
    await reset.trigger("click");
    expect(useVstStore().toneSource).toBe("piano");
    expect(w.find('[data-testid="reset-field-toneSource"]').exists()).toBe(
      false,
    );
  });

  it("多区块时渲染右侧页内目录，点击目录项滚动并标记当前区块", async () => {
    const w = mountPage();
    const toc = w.find('nav[aria-label="本页目录"]');
    expect(toc.exists()).toBe(true);
    const buttons = toc.findAll("button");
    expect(buttons.map((b) => b.text())).toEqual(["语言与显示", "音源"]);
    expect(buttons[0]!.classes()).toContain("border-primary");
    await buttons[1]!.trigger("click");
    await nextTick();
    expect(elementScrollToMock()).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "start",
    });
    expect(toc.findAll("button")[1]!.classes()).toContain("border-primary");
  });

  it("支持 visibleWhen / disabledWhen 依赖其它字段值", async () => {
    const conditional: SettingsPageSchema = {
      id: "cond",
      sections: [
        {
          id: "main",
          titleKey: "settings.generalSettings.sectionDisplay",
          fields: [
            { key: "showFps", path: "general.showFps", control: "toggle" },
            {
              key: "language",
              path: "general.language",
              control: "select",
              options: [{ label: "English", value: "en" }],
              disabledWhen: (model) => Boolean(model.showFps),
            },
          ],
        },
      ],
    };
    setSetting("general.showFps", false);
    const pinia = createPinia();
    setActivePinia(pinia);
    wrapper = mount(SettingsPage, {
      props: { schema: conditional, i18nPrefix: "settings.generalSettings" },
      global: { plugins: [pinia, i18n] },
    });
    const select = wrapper.find('[data-setting-field="language"] select');
    expect(select.attributes("disabled")).toBeUndefined();
    await wrapper
      .find('[data-setting-field="showFps"] input[role="switch"]')
      .setValue(true);
    expect(
      wrapper
        .find('[data-setting-field="language"] select')
        .attributes("disabled"),
    ).toBeDefined();
  });
});

function elementScrollToMock() {
  return Element.prototype.scrollIntoView as ReturnType<typeof vi.fn>;
}
