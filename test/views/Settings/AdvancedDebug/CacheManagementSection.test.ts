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
  it("统计只包含清理范围内的 localStorage 与项目 CacheStorage", async () => {
    localStorage.setItem("midi-jar-settings", "s".repeat(10000));
    localStorage.setItem("midi-jar-theme", "t".repeat(1000));
    localStorage.setItem("x", "abc");
    vi.stubGlobal("caches", createCachesMock());
    const wrapper = mountSection();
    await flushPromises();
    const badges = wrapper.findAll(".badge");
    expect(badges[0]!.text()).toBe("8 B");
    expect(badges[1]!.text()).toBe("128 B");
    expect(badges[2]!.text()).toBe("136 B");
    wrapper.unmount();
  });

  it("清理时保留设置/主题与外部缓存，只删除清理范围内的数据", async () => {
    localStorage.setItem("midi-jar-settings", "keep-settings");
    localStorage.setItem("midi-jar-theme", "keep-theme");
    localStorage.setItem("x", "remove-me");
    const mockCaches = createCachesMock();
    vi.stubGlobal("caches", mockCaches);
    const wrapper = mountSection();
    await flushPromises();

    await wrapper.find("button.btn-error").trigger("click");
    await flushPromises();

    expect(localStorage.getItem("midi-jar-settings")).toBe("keep-settings");
    expect(localStorage.getItem("midi-jar-theme")).toBe("keep-theme");
    expect(localStorage.getItem("x")).toBeNull();
    expect(mockCaches.entries.has("midi-jar-v1")).toBe(false);
    expect(mockCaches.entries.has("other-cache")).toBe(true);
    wrapper.unmount();
  });
});
