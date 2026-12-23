import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import i18n from "@/locales/i18n";
import CacheManagementSection from "@/views/Settings/AdvancedDebug/sections/CacheManagementSection.vue";

function createCachesMock() {
  const entries = new Map<string, Map<string, Blob>>([
    ["midi-jar-v1", new Map([["/a", new Blob(["x".repeat(128)])]])],
    ["other-cache", new Map([["/b", new Blob(["y".repeat(512)])]])],
  ]);
  return {
    entries,
    async keys() {
      return [...entries.keys()];
    },
    async open(name: string) {
      const cache = entries.get(name);
      if (!cache) throw new Error(`missing cache ${name}`);
      return {
        async keys() {
          return [...cache.keys()];
        },
        async match(request: string) {
          const blob = cache.get(request);
          return blob ? { blob: async () => blob } : undefined;
        },
      };
    },
    async delete(name: string) {
      return entries.delete(name);
    },
  };
}

function mountSection() {
  return mount(CacheManagementSection, {
    props: { open: true },
    global: { plugins: [i18n] },
  });
}

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("CacheManagementSection 统计与清理范围", () => {
  it("统计只包含注册表中可清理的 localStorage 键与项目 CacheStorage", async () => {
    localStorage.setItem("midi-jar-settings", "s".repeat(10000));
    localStorage.setItem("midi-jar-theme", "t".repeat(1000));
    localStorage.setItem("chord-quiz-progress", "p".repeat(5000));
    localStorage.setItem("x", "abc");
    const clearableKey = "midi-jar-window-state";
    const clearableValue = "w".repeat(100);
    localStorage.setItem(clearableKey, clearableValue);
    const expectedLocalBytes =
      (clearableKey.length + clearableValue.length) * 2;
    vi.stubGlobal("caches", createCachesMock());
    const wrapper = mountSection();
    await flushPromises();
    const badges = wrapper.findAll(".badge");
    expect(badges[0]!.text()).toBe(`${expectedLocalBytes} B`);
    expect(badges[1]!.text()).toBe("128 B");
    expect(badges[2]!.text()).toBe(`${expectedLocalBytes + 128} B`);
    wrapper.unmount();
  });

  it("清理只删除注册表允许的可清理键，保留设置/进度/路由/未知键与外部缓存", async () => {
    localStorage.setItem("midi-jar-settings", "keep-settings");
    localStorage.setItem("midi-jar-theme", "keep-theme");
    localStorage.setItem("chord-quiz-progress", "keep-progress");
    localStorage.setItem("midi-jar-routes", "keep-routes");
    localStorage.setItem("unknown-key", "keep-unknown");
    localStorage.setItem("midi-jar-window-state", "remove-me");
    localStorage.setItem("midi-jar-node-positions", "remove-me-too");
    const mockCaches = createCachesMock();
    vi.stubGlobal("caches", mockCaches);
    const wrapper = mountSection();
    await flushPromises();

    await wrapper.find("button.btn-error").trigger("click");
    await flushPromises();

    expect(localStorage.getItem("midi-jar-settings")).toBe("keep-settings");
    expect(localStorage.getItem("midi-jar-theme")).toBe("keep-theme");
    expect(localStorage.getItem("chord-quiz-progress")).toBe("keep-progress");
    expect(localStorage.getItem("midi-jar-routes")).toBe("keep-routes");
    expect(localStorage.getItem("unknown-key")).toBe("keep-unknown");
    expect(localStorage.getItem("midi-jar-window-state")).toBeNull();
    expect(localStorage.getItem("midi-jar-node-positions")).toBeNull();
    expect(mockCaches.entries.has("midi-jar-v1")).toBe(false);
    expect(mockCaches.entries.has("other-cache")).toBe(true);
    wrapper.unmount();
  });
});
