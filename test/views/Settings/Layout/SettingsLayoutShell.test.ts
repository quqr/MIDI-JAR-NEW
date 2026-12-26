import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import { defineComponent, nextTick } from "vue";
import i18n from "@/locales/i18n";
import SettingsLayout from "@/views/Settings/Layout/SettingsLayout.vue";
import GeneralSettings from "@/views/Settings/GeneralSettings/GeneralSettings.vue";
import { useSettingsStore } from "@/stores/settings";
import { useThemeStore } from "@/stores/theme";
import { clearToasts } from "@/composables/useToast";
import { getSetting, setSetting } from "@/settings/service";

const EmptyPage = defineComponent({ template: "<div>empty</div>" });
const StubPage = defineComponent({
  template: '<div data-setting-field="hoverMode" class="stub-field">stub</div>',
});

let wrapper: VueWrapper | null = null;

async function setup(initialPath: string, attach = false) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/settings", redirect: "/settings/general" },
      { path: "/settings/general", component: GeneralSettings },
      { path: "/settings/routing", component: EmptyPage },
      { path: "/settings/cursor", component: StubPage },
      { path: "/settings/magic", component: EmptyPage },
      { path: "/settings/notation", component: EmptyPage },
      { path: "/settings/chord-dictionary", component: EmptyPage },
      { path: "/settings/chords", component: EmptyPage },
      { path: "/settings/waterfall-piano", component: EmptyPage },
      { path: "/settings/piano", component: EmptyPage },
      { path: "/settings/debug", component: EmptyPage },
      { path: "/settings/score", component: EmptyPage },
      { path: "/settings/sound", component: EmptyPage },
      { path: "/settings/midi-input", component: EmptyPage },
      { path: "/settings/quiz", component: EmptyPage },
      { path: "/settings/data", component: EmptyPage },
    ],
  });
  await router.push(initialPath);
  await router.isReady();
  const pinia = createPinia();
  setActivePinia(pinia);
  wrapper = mount(SettingsLayout, {
    global: { plugins: [pinia, i18n, router] },
    attachTo: attach ? document.body : undefined,
  });
  await flushPromises();
  return { router, wrapper };
}

function resetButton(w: VueWrapper) {
  return w
    .findAll("button")
    .find((btn) => btn.attributes("aria-label")?.startsWith("重置"));
}

beforeEach(() => {
  localStorage.clear();
  i18n.global.locale.value = "zh";
  clearToasts();
  Element.prototype.scrollIntoView = vi.fn();
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = vi.fn();
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = vi.fn();
  }
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  clearToasts();
  vi.restoreAllMocks();
});

describe("SettingsLayout 新外壳", () => {
  it("页面头部显示标题、说明与当前页重置按钮，侧栏按组渲染导航", async () => {
    const { wrapper: w } = await setup("/settings/general");
    expect(w.find("header h1").text()).toBe("通用");
    expect(w.find("header").text()).toContain(
      i18n.global.t("settings.generalSettings.pageDescription"),
    );
    const reset = resetButton(w)!;
    expect(reset.attributes("aria-label")).toBe("重置「通用」");
    expect(reset.attributes("disabled")).toBeUndefined();
    const groups = w.findAll('[data-testid="settings-group-toggle"]');
    expect(groups.map((g) => g.text())).toEqual([
      "外观与交互",
      "乐谱与和弦",
      "声音与设备",
      "练习与数据",
    ]);
    expect(groups.every((g) => g.attributes("aria-expanded") === "true")).toBe(
      true,
    );
    expect(w.find('nav[aria-label="设置导航"]').text()).toContain("光标");
  });

  it("侧栏分组可折叠/展开", async () => {
    const { wrapper: w } = await setup("/settings/general");
    const first = w.findAll('[data-testid="settings-group-toggle"]')[0]!;
    const listId = first.attributes("aria-controls")!;
    expect(first.attributes("aria-expanded")).toBe("true");
    await first.trigger("click");
    expect(first.attributes("aria-expanded")).toBe("false");
    expect(w.find(`#${listId}`).attributes("style")).toContain("display: none");
    await first.trigger("click");
    expect(first.attributes("aria-expanded")).toBe("true");
    expect(w.find(`#${listId}`).attributes("style") ?? "").not.toContain(
      "display: none",
    );
  });

  it("Ctrl+K 聚焦侧栏搜索框", async () => {
    const { wrapper: w } = await setup("/settings/general", true);
    const input = w.find('input[type="search"]');
    expect(document.activeElement).not.toBe(input.element);
    window.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "k",
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    await nextTick();
    expect(document.activeElement).toBe(input.element);
  });

  it("移动端返回按钮打开全屏设置列表抽屉，选择页面后关闭并跳转", async () => {
    const { router, wrapper: w } = await setup("/settings/general");
    const back = w.find('button[aria-label="返回设置列表"]');
    expect(back.exists()).toBe(true);
    await back.trigger("click");
    await nextTick();
    const drawer = w.find('[role="dialog"][aria-label="设置导航"]');
    expect(drawer.exists()).toBe(true);
    expect(drawer.attributes("aria-modal")).toBe("true");
    const link = drawer
      .findAll("a")
      .find((a) => a.attributes("href")?.includes("/settings/cursor"));
    expect(link).toBeTruthy();
    await link!.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/settings/cursor");
    expect(w.find('[role="dialog"][aria-label="设置导航"]').exists()).toBe(
      false,
    );
  });

  it("移动端抽屉可通过关闭按钮关闭", async () => {
    const { wrapper: w } = await setup("/settings/general");
    await w.find('button[aria-label="返回设置列表"]').trigger("click");
    await nextTick();
    const drawer = w.find('[role="dialog"][aria-label="设置导航"]');
    await drawer.find('button[aria-label="关闭"]').trigger("click");
    await nextTick();
    expect(w.find('[role="dialog"][aria-label="设置导航"]').exists()).toBe(
      false,
    );
  });

  it("移动端更多菜单提供重置本页与全部重置，全部重置确认列出影响说明并执行", async () => {
    const { wrapper: w } = await setup("/settings/general");
    setSetting("general.showFps", true);
    useThemeStore().setTheme("dark");
    await nextTick();
    await w.find('button[aria-label="更多操作"]').trigger("click");
    const menu = w.find('[role="menu"]');
    expect(menu.exists()).toBe(true);
    const items = menu.findAll('[role="menuitem"]');
    expect(items).toHaveLength(2);
    expect(items[0]!.text()).toContain("重置「通用」");
    expect(items[1]!.text()).toContain("全部重置");
    await items[1]!.trigger("click");
    expect(w.find("dialog").text()).toContain(
      i18n.global.t("settings.resetAllConfirmNote"),
    );
    const confirm = w
      .findAll("button")
      .find(
        (b) =>
          b.text() === i18n.global.t("settings.resetConfirm") &&
          b.classes().includes("btn-error"),
      );
    await confirm!.trigger("click");
    await nextTick();
    expect(getSetting("general.showFps")).toBe(false);
    expect(useThemeStore().currentTheme).toBe("light");
  });

  it("旧路径 /settings/general 使用新渲染器，?field= 深链高亮对应字段", async () => {
    const { wrapper: w } = await setup("/settings/general?field=showFps");
    await flushPromises();
    await nextTick();
    expect(w.find('[data-setting-section="display"]').exists()).toBe(true);
    const field = w.find('[data-setting-field="showFps"]');
    expect(field.exists()).toBe(true);
    expect(field.classes()).toContain("settings-field-highlight");
    expect(w.find('nav[aria-label="本页目录"]').exists()).toBe(true);
  });

  it("重置当前页只影响当前页对应领域并弹出成功提示", async () => {
    const { wrapper: w } = await setup("/settings/general");
    setSetting("general.showFps", true);
    setSetting("general.language", "en");
    const settingsStore = useSettingsStore();
    settingsStore.settings.cursor.hoverMode = "cover";
    await nextTick();
    resetButton(w)!.trigger("click");
    await nextTick();
    const confirm = w
      .findAll("button")
      .find(
        (b) =>
          b.text() === i18n.global.t("settings.resetConfirm") &&
          b.classes().includes("btn-error"),
      );
    await confirm!.trigger("click");
    await nextTick();
    expect(getSetting("general.showFps")).toBe(false);
    expect(settingsStore.settings.cursor.hoverMode).toBe("cover");
  });
});
