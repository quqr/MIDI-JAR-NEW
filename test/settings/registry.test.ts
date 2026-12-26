import { beforeEach, describe, expect, it } from "vitest";
import type { RouteRecordRaw } from "vue-router";
import i18n from "@/locales/i18n";
import {
  getSettingsAliasRedirects,
  getSettingsItemsByGroup,
  getSettingsNavItems,
  getSettingsPageById,
  matchSettingsPage,
  resetDomainsForRoute,
  resetScopeForRoute,
  SETTINGS_GROUP_LABELS,
  SETTINGS_GROUP_ORDER,
  SETTINGS_PAGES,
  SETTING_SECTION_LABEL_KEYS,
  settingKeyForRoute,
} from "@/settings/registry";
import {
  createSettingsRoutes,
  createSettingsRoutesFromPages,
} from "@/settings/routes";
import type { SettingsPageDefinition } from "@/settings/types";
import {
  settingsPageEntries,
  settingsSearchEntries,
} from "@/views/Settings/Layout/searchIndex";

const EXPECTED_PATHS = [
  "/settings/general",
  "/settings/cursor",
  "/settings/magic",
  "/settings/piano",
  "/settings/waterfall-piano",
  "/settings/notation",
  "/settings/score",
  "/settings/chords",
  "/settings/chord-dictionary",
  "/settings/sound",
  "/settings/routing",
  "/settings/midi-input",
  "/settings/quiz",
  "/settings/debug",
  "/settings/data",
];

beforeEach(() => {
  i18n.global.locale.value = "zh";
});

describe("设置注册表结构与导航派生", () => {
  it("注册表覆盖 4 组 15 个设置页且 id / 路径 / 路由名唯一", () => {
    expect(SETTINGS_PAGES.map((page) => page.path)).toEqual(EXPECTED_PATHS);
    const ids = SETTINGS_PAGES.map((page) => page.id);
    const routeNames = SETTINGS_PAGES.map((page) => page.routeName);
    const slugs = SETTINGS_PAGES.map((page) => page.slug);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(routeNames).size).toBe(routeNames.length);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const page of SETTINGS_PAGES) {
      expect(page.path).toBe(`/settings/${page.slug}`);
      expect(page.labelKey.startsWith("settings.")).toBe(true);
      expect(typeof page.component).toBe("function");
      expect(getSettingsPageById(page.id)).toBe(page);
    }
  });

  it("工具页标记为 tool，其余表单页为 form", () => {
    const tools = SETTINGS_PAGES.filter((page) => page.kind === "tool").map(
      (page) => page.id,
    );
    expect(tools).toEqual(["routing", "debug", "data"]);
  });

  it("页面、分组与页面说明文案在 zh / en 下都存在", () => {
    for (const locale of ["zh", "en"] as const) {
      i18n.global.locale.value = locale;
      for (const page of SETTINGS_PAGES) {
        expect(
          i18n.global.te(page.labelKey),
          `${locale}:${page.labelKey}`,
        ).toBe(true);
        expect(
          i18n.global.te(page.descriptionKey!),
          `${locale}:${page.descriptionKey}`,
        ).toBe(true);
      }
      for (const group of SETTINGS_GROUP_ORDER) {
        expect(
          i18n.global.te(SETTINGS_GROUP_LABELS[group]),
          `${locale}:${SETTINGS_GROUP_LABELS[group]}`,
        ).toBe(true);
      }
    }
  });

  it("侧栏导航由注册表派生且保持原分组与顺序", () => {
    expect(getSettingsNavItems()).toEqual(
      SETTINGS_PAGES.map((page) => ({
        icon: page.icon,
        to: page.path,
        labelKey: page.labelKey,
        group: page.group,
      })),
    );
    expect(SETTINGS_GROUP_ORDER).toEqual([
      "appearance",
      "score",
      "sound",
      "practice",
    ]);
    expect(getSettingsItemsByGroup("appearance").map((i) => i.to)).toEqual([
      "/settings/general",
      "/settings/cursor",
      "/settings/magic",
      "/settings/piano",
      "/settings/waterfall-piano",
    ]);
    expect(getSettingsItemsByGroup("score").map((i) => i.to)).toEqual([
      "/settings/notation",
      "/settings/score",
      "/settings/chords",
      "/settings/chord-dictionary",
    ]);
    expect(getSettingsItemsByGroup("sound").map((i) => i.to)).toEqual([
      "/settings/sound",
      "/settings/routing",
      "/settings/midi-input",
    ]);
    expect(getSettingsItemsByGroup("practice").map((i) => i.to)).toEqual([
      "/settings/quiz",
      "/settings/debug",
      "/settings/data",
    ]);
  });

  it("路径匹配支持子路由，但不误匹配前缀相同的其他路径", () => {
    expect(matchSettingsPage("/settings/chords")?.id).toBe("chords");
    expect(matchSettingsPage("/settings/chords/cmaj7")?.id).toBe("chords");
    expect(matchSettingsPage("/settings/data/foo")?.id).toBe("data");
    expect(matchSettingsPage("/settings/advanced-debug")).toBeUndefined();
    expect(matchSettingsPage("/settings/unknown")).toBeUndefined();
    expect(matchSettingsPage("/settings/chords-x")).toBeUndefined();
  });

  it("旧 settingKeyForRoute / 标题映射 / 重置作用域由注册表派生", () => {
    expect(settingKeyForRoute("/settings/general")).toBe("general");
    expect(settingKeyForRoute("/settings/chords")).toBe("chordDisplay");
    expect(settingKeyForRoute("/settings/chords/cmaj7")).toBe("chordDisplay");
    expect(settingKeyForRoute("/settings/data/foo")).toBe("data");
    expect(settingKeyForRoute("/settings/advanced-debug/foo")).toBe("");
    expect(settingKeyForRoute("/settings/unknown")).toBe("");
    expect(SETTING_SECTION_LABEL_KEYS).toMatchObject({
      general: "settings.general",
      chordDisplay: "settings.chordDisplay",
      WaterfallPiano: "settings.WaterfallPiano",
      data: "settings.data",
    });

    expect(resetDomainsForRoute("/settings/general")).toEqual(["general"]);
    expect(resetDomainsForRoute("/settings/chords/cmaj7")).toEqual([
      "chordDisplay",
    ]);
    expect(resetDomainsForRoute("/settings/waterfall-piano")).toEqual([
      "waterfall",
    ]);
    expect(resetDomainsForRoute("/settings/sound")).toEqual([
      "toneSource",
      "vst",
    ]);
    expect(resetDomainsForRoute("/settings/score")).toEqual([
      "scoreScroll",
      "score3d",
    ]);
    expect(resetDomainsForRoute("/settings/midi-input")).toEqual(["midiInput"]);
    expect(resetDomainsForRoute("/settings/quiz")).toEqual(["quiz"]);
    expect(resetDomainsForRoute("/settings/routing")).toEqual([]);
    expect(resetDomainsForRoute("/settings/data")).toEqual([]);
    expect(resetDomainsForRoute("/settings/unknown")).toEqual([]);

    expect(resetScopeForRoute("/settings/cursor")).toEqual({
      kind: "settings",
      key: "cursor",
    });
    expect(resetScopeForRoute("/settings/waterfall-piano")).toEqual({
      kind: "waterfall",
    });
    expect(resetScopeForRoute("/settings/sound")).toBeNull();
    expect(resetScopeForRoute("/settings/score")).toBeNull();
    expect(resetScopeForRoute("/settings/midi-input")).toBeNull();
    expect(resetScopeForRoute("/settings/debug")).toBeNull();
    expect(resetScopeForRoute("/settings/data")).toBeNull();
    expect(resetScopeForRoute("/settings/advanced-debug")).toBeNull();
    expect(resetScopeForRoute("/settings/unknown")).toBeNull();
  });

  it("搜索的页面级与字段级条目都指向注册表中的有效页面", () => {
    expect(settingsPageEntries.map((entry) => entry.pageTo)).toEqual(
      SETTINGS_PAGES.map((page) => page.path),
    );
    for (const entry of settingsSearchEntries) {
      const page = matchSettingsPage(entry.pageTo);
      expect(page, entry.id).toBeTruthy();
      expect(page!.labelKey).toBe(entry.pageLabelKey);
    }
  });
});

describe("设置路由生成", () => {
  it("按注册表生成页面路由、标题与 chords 子路由", () => {
    const routes = createSettingsRoutes();
    expect(
      routes.slice(0, SETTINGS_PAGES.length).map((route) => route.path),
    ).toEqual(SETTINGS_PAGES.map((page) => page.slug));
    const byName = new Map(
      routes
        .filter((route) => typeof route.name === "string")
        .map((route) => [route.name as string, route]),
    );
    for (const page of SETTINGS_PAGES) {
      const route = byName.get(page.routeName);
      expect(route, page.routeName).toBeTruthy();
      expect(route!.meta).toEqual({ title: page.labelKey });
    }
    const chords = byName.get("settings-chords")!;
    expect(chords.redirect).toEqual({ name: "settings-chords-index" });
    expect(
      (chords.children ?? []).map((child) => [child.path, child.name]),
    ).toEqual([
      ["", "settings-chords-index"],
      [":moduleId", "settings-chords-module"],
    ]);
    expect(getSettingsAliasRedirects()).toEqual([
      { path: "/settings/advanced-debug", redirect: "/settings/data" },
    ]);
    expect(routes[SETTINGS_PAGES.length]).toMatchObject({
      path: "advanced-debug",
      redirect: { path: "/settings/data" },
    });
  });

  it("页面声明 aliases 时自动生成相对 /settings 的重定向路由", () => {
    const base = SETTINGS_PAGES[0]!;
    const withAlias: SettingsPageDefinition = {
      ...base,
      aliases: ["/settings/old-general", "/settings/legacy/general"],
    };
    const routes = createSettingsRoutesFromPages([withAlias]);
    const redirects = routes.filter(
      (route) => (route as RouteRecordRaw).redirect !== undefined,
    );
    expect(redirects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "old-general",
          redirect: { path: "/settings/general" },
        }),
        expect.objectContaining({
          path: "legacy/general",
          redirect: { path: "/settings/general" },
        }),
      ]),
    );
  });
});
