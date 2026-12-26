import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import { defineComponent, nextTick } from "vue";
import i18n from "@/locales/i18n";
import SettingsLayout from "@/views/Settings/Layout/SettingsLayout.vue";
import { useSettingsStore } from "@/stores/settings";
import { defaultSettings } from "@/types";

const StubPage = defineComponent({
  template: '<div data-setting-field="hoverMode" class="stub-field">stub</div>',
});
const EmptyPage = defineComponent({ template: "<div>empty</div>" });

let wrapper: VueWrapper | null = null;

async function setup(initialPath: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/settings",
        component: SettingsLayout,
        redirect: "/settings/general",
        children: [
          { path: "general", component: EmptyPage },
          { path: "routing", component: EmptyPage },
          { path: "cursor", component: StubPage },
          { path: "magic", component: EmptyPage },
          { path: "notation", component: EmptyPage },
          { path: "chord-dictionary", component: EmptyPage },
          {
            path: "chords",
            component: EmptyPage,
            children: [
              { path: "", component: EmptyPage },
              { path: ":moduleId", component: EmptyPage },
            ],
          },
          { path: "waterfall-piano", component: EmptyPage },
          { path: "piano", component: EmptyPage },
          { path: "debug", component: EmptyPage },
          { path: "score", component: EmptyPage },
          { path: "sound", component: EmptyPage },
          { path: "midi-input", component: EmptyPage },
          { path: "quiz", component: EmptyPage },
          { path: "data", component: EmptyPage },
        ],
      },
    ],
  });
  await router.push(initialPath);
  await router.isReady();
  const pinia = createPinia();
  setActivePinia(pinia);
  wrapper = mount(SettingsLayout, {
    global: { plugins: [pinia, i18n, router] },
  });
  return { router, wrapper };
}

function resetButton(w: VueWrapper) {
  return w
    .findAll("button")
    .find((btn) => btn.attributes("aria-label")?.startsWith("重置"));
}

async function confirmReset(w: VueWrapper) {
  const btn = resetButton(w);
  expect(btn, "reset current button").toBeTruthy();
  await btn!.trigger("click");
  const confirm = w
    .findAll("button")
    .find((b) => b.text() === "重置" && b.classes().includes("btn-error"));
  expect(confirm, "confirm reset button").toBeTruthy();
  await confirm!.trigger("click");
  await nextTick();
}

beforeEach(() => {
  localStorage.clear();
  i18n.global.locale.value = "zh";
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
  vi.restoreAllMocks();
});

describe("SettingsLayout 搜索与 reset scope", () => {
  it("搜索“光标”列出匹配页面并可跳转，跳转后清空搜索", async () => {
    const { router, wrapper: w } = await setup("/settings/general");
    const input = w.find('input[type="search"]');
    await input.setValue("光标");
    const results = w.findAll('[role="listitem"]');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]!.text()).toContain("光标");
    await results[0]!.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/settings/cursor");
    expect(
      (w.find('input[type="search"]').element as HTMLInputElement).value,
    ).toBe("");
  });

  it("字段搜索结果带 field 参数跳转并高亮目标字段", async () => {
    const { router, wrapper: w } = await setup("/settings/general");
    await w.find('input[type="search"]').setValue("悬停模式");
    const result = w
      .findAll('[role="listitem"]')
      .find((item) => item.text().includes("悬停模式"));
    expect(result).toBeTruthy();
    await result!.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/settings/cursor");
    expect(router.currentRoute.value.query.field).toBe("hoverMode");
    expect(w.find(".stub-field").classes()).toContain(
      "settings-field-highlight",
    );

    await w.find('input[type="search"]').setValue("渐显");
    const waterfallResult = w
      .findAll('[role="listitem"]')
      .find((item) => item.text().includes("出现提前量"));
    expect(waterfallResult).toBeTruthy();
    await waterfallResult!.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/settings/waterfall-piano");
    expect(router.currentRoute.value.query.field).toBe("lookAhead");
  });

  it("重置当前按钮显示作用域，重置只影响当前分组", async () => {
    const { router, wrapper: w } = await setup("/settings/general");
    const settingsStore = useSettingsStore();
    settingsStore.settings.general.language = "en";
    settingsStore.settings.cursor.hoverMode = "border";

    await router.push("/settings/cursor");
    await flushPromises();
    const btn = resetButton(w);
    expect(btn!.attributes("aria-label")).toBe("重置「光标」");
    expect(btn!.attributes("disabled")).toBeUndefined();

    await confirmReset(w);
    expect(settingsStore.settings.cursor.hoverMode).toBe(
      defaultSettings.cursor.hoverMode,
    );
    expect(settingsStore.settings.general.language).toBe("en");
  });

  it("/settings/chords 索引页映射到 chordDisplay 重置作用域", async () => {
    const { wrapper: w } = await setup("/settings/chords");
    const settingsStore = useSettingsStore();
    settingsStore.settings.chordDisplay.push({
      ...(JSON.parse(
        JSON.stringify(settingsStore.settings.chordDisplay[0]),
      ) as (typeof settingsStore.settings.chordDisplay)[number]),
      id: "second",
    });
    await flushPromises();
    const btn = resetButton(w);
    expect(btn!.attributes("aria-label")).toBe("重置「和弦显示」");
    expect(btn!.attributes("disabled")).toBeUndefined();
    await confirmReset(w);
    expect(settingsStore.settings.chordDisplay).toHaveLength(1);
  });

  it("备份与缓存页不提供重置，瀑布流页使用独立 store 作用域", async () => {
    const { router, wrapper: w } = await setup("/settings/data");
    const btn = resetButton(w)!;
    expect(btn.attributes("disabled")).toBeDefined();
    expect(btn.attributes("title")).toBe("当前页面不支持重置");

    await router.push("/settings/waterfall-piano");
    await flushPromises();
    const waterfallBtn = resetButton(w)!;
    expect(waterfallBtn.attributes("aria-label")).toBe("重置「瀑布流钢琴」");
    expect(waterfallBtn.attributes("disabled")).toBeUndefined();
  });
});
