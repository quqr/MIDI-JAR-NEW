import { isSettingsSliceDomainId } from "./domains";
import type { SettingsDomainId } from "./domains";
import type {
  SettingsGroupId,
  SettingsGroupedNavItem,
  SettingsPageDefinition,
  SettingsPageId,
  SettingsResetScope,
} from "./types";

/**
 * 设置元数据的单一事实来源（阶段 1）。
 *
 * 路由、侧栏导航、搜索页级入口、重置作用域、页面标题都从本文件派生；
 * 页面内的字段 schema / 搜索字段目录后续阶段继续收敛到注册表。
 * 阶段 1 保持原有 3 组 / 11 页与 URL 不变，仅把平行手工表改为派生。
 */
export const SETTINGS_BASE_PATH = "/settings";
export const SETTINGS_DEFAULT_ROUTE_NAME = "settings-general";

export const SETTINGS_GROUP_ORDER: readonly SettingsGroupId[] = [
  "general",
  "display",
  "advanced",
];

export const SETTINGS_GROUP_LABELS: Record<SettingsGroupId, string> = {
  general: "settings.groups.general",
  display: "settings.groups.display",
  advanced: "settings.groups.advanced",
};

export const SETTINGS_PAGES: readonly SettingsPageDefinition[] = [
  {
    id: "general",
    slug: "general",
    path: "/settings/general",
    routeName: "settings-general",
    labelKey: "settings.general",
    descriptionKey: "settings.generalSettings.pageDescription",
    legacyKey: "general",
    icon: "window",
    group: "general",
    kind: "form",
    component: () =>
      import("@/views/Settings/GeneralSettings/GeneralSettings.vue"),
    resetDomains: ["general"],
  },
  {
    id: "routing",
    slug: "routing",
    path: "/settings/routing",
    routeName: "settings-routing",
    labelKey: "settings.routing",
    legacyKey: "routing",
    icon: "routing",
    group: "general",
    kind: "tool",
    component: () => import("@/views/Settings/Routing/Routing.vue"),
    resetDomains: [],
  },
  {
    id: "cursor",
    slug: "cursor",
    path: "/settings/cursor",
    routeName: "settings-cursor",
    labelKey: "settings.cursor",
    legacyKey: "cursor",
    icon: "cursor",
    group: "display",
    kind: "form",
    component: () =>
      import("@/views/Settings/CursorSettings/CursorSettings.vue"),
    resetDomains: ["cursor"],
  },
  {
    id: "magic",
    slug: "magic",
    path: "/settings/magic",
    routeName: "settings-magic",
    labelKey: "settings.magic",
    legacyKey: "magic",
    icon: "sparkles",
    group: "display",
    kind: "form",
    component: () => import("@/views/Settings/MagicSettings/MagicSettings.vue"),
    resetDomains: ["magic"],
  },
  {
    id: "notation",
    slug: "notation",
    path: "/settings/notation",
    routeName: "settings-notation",
    labelKey: "settings.musicNotation",
    legacyKey: "notation",
    icon: "music",
    group: "display",
    kind: "form",
    component: () =>
      import("@/views/Settings/NotationSettings/NotationSettings.vue"),
    resetDomains: ["notation"],
  },
  {
    id: "chord-dictionary",
    slug: "chord-dictionary",
    path: "/settings/chord-dictionary",
    routeName: "settings-chord-dictionary",
    labelKey: "settings.chordDictionary",
    legacyKey: "chordDictionary",
    icon: "dictionary",
    group: "display",
    kind: "form",
    component: () =>
      import("@/views/Settings/ChordDictionarySettings/ChordDictionarySettings.vue"),
    resetDomains: ["chordDictionary"],
  },
  {
    id: "chords",
    slug: "chords",
    path: "/settings/chords",
    routeName: "settings-chords",
    labelKey: "settings.chordDisplay",
    legacyKey: "chordDisplay",
    icon: "piano",
    group: "display",
    kind: "form",
    component: () =>
      import("@/views/Settings/ChordDisplaySettings/ChordDisplaySettings.vue"),
    redirect: "settings-chords-index",
    children: [
      {
        slug: "",
        routeName: "settings-chords-index",
        component: () =>
          import("@/views/Settings/ChordDisplaySettings/ChordDisplayList.vue"),
      },
      {
        slug: ":moduleId",
        routeName: "settings-chords-module",
        component: () =>
          import("@/views/Settings/ChordDisplaySettings/ChordDisplayModuleSettings.vue"),
      },
    ],
    resetDomains: ["chordDisplay"],
  },
  {
    id: "waterfall-piano",
    slug: "waterfall-piano",
    path: "/settings/waterfall-piano",
    routeName: "settings-waterfall-piano",
    labelKey: "settings.WaterfallPiano",
    legacyKey: "WaterfallPiano",
    icon: "piano",
    group: "display",
    kind: "form",
    component: () =>
      import("@/views/WaterfallPiano/WaterfallPianoSettings.vue"),
    resetDomains: ["waterfall"],
  },
  {
    id: "piano",
    slug: "piano",
    path: "/settings/piano",
    routeName: "settings-piano",
    labelKey: "settings.piano",
    legacyKey: "piano",
    icon: "piano",
    group: "display",
    kind: "form",
    component: () => import("@/views/Settings/PianoSettings/PianoSettings.vue"),
    resetDomains: ["piano"],
  },
  {
    id: "debug",
    slug: "debug",
    path: "/settings/debug",
    routeName: "settings-debug",
    labelKey: "settings.debugger",
    legacyKey: "debug",
    icon: "bug",
    group: "advanced",
    kind: "tool",
    component: () => import("@/views/Settings/Debugger/Debugger.vue"),
    resetDomains: [],
  },
  {
    id: "advanced-debug",
    slug: "advanced-debug",
    path: "/settings/advanced-debug",
    routeName: "settings-advanced-debug",
    labelKey: "settings.advancedDebug",
    legacyKey: "advancedDebug",
    icon: "cog",
    group: "advanced",
    kind: "tool",
    component: () => import("@/views/Settings/AdvancedDebug/AdvancedDebug.vue"),
    resetDomains: [],
  },
];

const pagesById = new Map<string, SettingsPageDefinition>(
  SETTINGS_PAGES.map((page) => [page.id, page]),
);

export function getSettingsPageById(
  id: SettingsPageId,
): SettingsPageDefinition {
  const page = pagesById.get(id);
  if (!page) throw new Error(`未知设置页面: ${id}`);
  return page;
}

/**
 * 按当前路由路径匹配设置页；`/settings/chords/:moduleId` 等子路径归属父页面。
 */
export function matchSettingsPage(
  path: string,
): SettingsPageDefinition | undefined {
  return SETTINGS_PAGES.find(
    (page) => path === page.path || path.startsWith(`${page.path}/`),
  );
}

export function getSettingsNavItems(): SettingsGroupedNavItem[] {
  return SETTINGS_PAGES.map((page) => ({
    icon: page.icon,
    to: page.path,
    labelKey: page.labelKey,
    group: page.group,
  }));
}

export function getSettingsItemsByGroup(
  group: SettingsGroupId,
): SettingsGroupedNavItem[] {
  return getSettingsNavItems().filter((item) => item.group === group);
}

/** 旧 `SETTING_SECTION_LABEL_KEYS` 的派生版本（key 为旧分组键） */
export const SETTING_SECTION_LABEL_KEYS: Record<string, string> =
  Object.fromEntries(
    SETTINGS_PAGES.map((page) => [page.legacyKey, page.labelKey]),
  );

/** 旧 `settingKeyForRoute`：返回页面 legacyKey，未知路由返回空串 */
export function settingKeyForRoute(path: string): string {
  return matchSettingsPage(path)?.legacyKey ?? "";
}

/** 当前页面重置时需要恢复的设置领域（供统一设置服务使用） */
export function resetDomainsForRoute(
  path: string,
): readonly SettingsDomainId[] {
  return matchSettingsPage(path)?.resetDomains ?? [];
}

/**
 * 旧 `resetScopeForRoute`：保持原返回形状（settings slice / waterfall / null），
 * 供阶段 1 旧 UI 与现有测试继续使用。
 */
export function resetScopeForRoute(path: string): SettingsResetScope | null {
  const page = matchSettingsPage(path);
  if (!page) return null;
  if (page.id === "waterfall-piano") return { kind: "waterfall" };
  const domains = page.resetDomains ?? [];
  if (domains.length === 1 && isSettingsSliceDomainId(domains[0])) {
    return { kind: "settings", key: domains[0] };
  }
  return null;
}

/** 旧路径别名重定向（注册表 aliases → 页面当前路径） */
export function getSettingsAliasRedirects(): Array<{
  path: string;
  redirect: string;
}> {
  return SETTINGS_PAGES.flatMap((page) =>
    (page.aliases ?? []).map((alias) => ({
      path: alias,
      redirect: page.path,
    })),
  );
}
