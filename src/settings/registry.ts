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
 * 设置元数据的单一事实来源。
 *
 * 路由、侧栏导航、搜索页级入口、重置作用域、页面标题都从本文件派生；
 * 阶段 3 按 4 组信息架构重排页面（外观与交互 / 乐谱与和弦 / 声音与设备 / 练习与数据），
 * 旧路径通过 `aliases` 统一生成重定向。
 */
export const SETTINGS_BASE_PATH = "/settings";
export const SETTINGS_DEFAULT_ROUTE_NAME = "settings-general";

export const SETTINGS_GROUP_ORDER: readonly SettingsGroupId[] = [
  "appearance",
  "score",
  "sound",
  "practice",
];

export const SETTINGS_GROUP_LABELS: Record<SettingsGroupId, string> = {
  appearance: "settings.groups.appearance",
  score: "settings.groups.score",
  sound: "settings.groups.sound",
  practice: "settings.groups.practice",
};

const pageDescriptionKeys: Record<SettingsPageId, string> = {
  general: "settings.generalSettings.pageDescription",
  cursor: "settings.pageDescriptions.cursor",
  magic: "settings.pageDescriptions.magic",
  piano: "settings.pageDescriptions.piano",
  "waterfall-piano": "settings.pageDescriptions.waterfall",
  notation: "settings.pageDescriptions.notation",
  score: "settings.pageDescriptions.score",
  chords: "settings.pageDescriptions.chords",
  "chord-dictionary": "settings.pageDescriptions.chordDictionary",
  sound: "settings.pageDescriptions.sound",
  routing: "settings.pageDescriptions.routing",
  "midi-input": "settings.pageDescriptions.midiInput",
  quiz: "settings.pageDescriptions.quiz",
  debug: "settings.pageDescriptions.debug",
  data: "settings.pageDescriptions.data",
};

export const SETTINGS_PAGES: readonly SettingsPageDefinition[] = [
  // ---------- 外观与交互 ----------
  {
    id: "general",
    slug: "general",
    path: "/settings/general",
    routeName: "settings-general",
    labelKey: "settings.general",
    descriptionKey: pageDescriptionKeys.general,
    legacyKey: "general",
    icon: "window",
    group: "appearance",
    kind: "form",
    component: () =>
      import("@/views/Settings/GeneralSettings/GeneralSettings.vue"),
    resetDomains: ["general"],
  },
  {
    id: "cursor",
    slug: "cursor",
    path: "/settings/cursor",
    routeName: "settings-cursor",
    labelKey: "settings.cursor",
    descriptionKey: pageDescriptionKeys.cursor,
    legacyKey: "cursor",
    icon: "cursor",
    group: "appearance",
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
    descriptionKey: pageDescriptionKeys.magic,
    legacyKey: "magic",
    icon: "sparkles",
    group: "appearance",
    kind: "form",
    component: () => import("@/views/Settings/MagicSettings/MagicSettings.vue"),
    resetDomains: ["magic"],
  },
  {
    id: "piano",
    slug: "piano",
    path: "/settings/piano",
    routeName: "settings-piano",
    labelKey: "settings.piano",
    descriptionKey: pageDescriptionKeys.piano,
    legacyKey: "piano",
    icon: "piano",
    group: "appearance",
    kind: "form",
    component: () => import("@/views/Settings/PianoSettings/PianoSettings.vue"),
    resetDomains: ["piano"],
  },
  {
    id: "waterfall-piano",
    slug: "waterfall-piano",
    path: "/settings/waterfall-piano",
    routeName: "settings-waterfall-piano",
    labelKey: "settings.WaterfallPiano",
    descriptionKey: pageDescriptionKeys["waterfall-piano"],
    legacyKey: "WaterfallPiano",
    icon: "piano",
    group: "appearance",
    kind: "form",
    component: () =>
      import("@/views/WaterfallPiano/WaterfallPianoSettings.vue"),
    resetDomains: ["waterfall"],
    searchKeywords: ["瀑布流", "背景", "音符", "粒子"],
  },

  // ---------- 乐谱与和弦 ----------
  {
    id: "notation",
    slug: "notation",
    path: "/settings/notation",
    routeName: "settings-notation",
    labelKey: "settings.musicNotation",
    descriptionKey: pageDescriptionKeys.notation,
    legacyKey: "notation",
    icon: "music",
    group: "score",
    kind: "form",
    component: () =>
      import("@/views/Settings/NotationSettings/NotationSettings.vue"),
    resetDomains: ["notation"],
  },
  {
    id: "score",
    slug: "score",
    path: "/settings/score",
    routeName: "settings-score",
    labelKey: "settings.score",
    descriptionKey: pageDescriptionKeys.score,
    legacyKey: "score",
    icon: "file-music",
    group: "score",
    kind: "form",
    component: () => import("@/views/Settings/ScoreSettings/ScoreSettings.vue"),
    resetDomains: ["scoreScroll", "score3d"],
    searchKeywords: ["谱面", "乐谱滚动", "三维乐谱", "ScoreScroll", "Score3D"],
  },
  {
    id: "chords",
    slug: "chords",
    path: "/settings/chords",
    routeName: "settings-chords",
    labelKey: "settings.chordDisplay",
    descriptionKey: pageDescriptionKeys.chords,
    legacyKey: "chordDisplay",
    icon: "piano",
    group: "score",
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
    id: "chord-dictionary",
    slug: "chord-dictionary",
    path: "/settings/chord-dictionary",
    routeName: "settings-chord-dictionary",
    labelKey: "settings.chordDictionary",
    descriptionKey: pageDescriptionKeys["chord-dictionary"],
    legacyKey: "chordDictionary",
    icon: "dictionary",
    group: "score",
    kind: "form",
    component: () =>
      import("@/views/Settings/ChordDictionarySettings/ChordDictionarySettings.vue"),
    resetDomains: ["chordDictionary"],
  },

  // ---------- 声音与设备 ----------
  {
    id: "sound",
    slug: "sound",
    path: "/settings/sound",
    routeName: "settings-sound",
    labelKey: "settings.sound",
    descriptionKey: pageDescriptionKeys.sound,
    legacyKey: "sound",
    icon: "speaker",
    group: "sound",
    kind: "form",
    component: () => import("@/views/Settings/SoundSettings/SoundSettings.vue"),
    resetDomains: ["toneSource", "vst"],
    searchKeywords: ["音源", "钢琴", "采样", "VST", "发声"],
  },
  {
    id: "routing",
    slug: "routing",
    path: "/settings/routing",
    routeName: "settings-routing",
    labelKey: "settings.routing",
    descriptionKey: pageDescriptionKeys.routing,
    legacyKey: "routing",
    icon: "routing",
    group: "sound",
    kind: "tool",
    component: () => import("@/views/Settings/Routing/Routing.vue"),
    resetDomains: [],
    searchKeywords: ["MIDI 路由", "输入设备", "输出设备"],
  },
  {
    id: "midi-input",
    slug: "midi-input",
    path: "/settings/midi-input",
    routeName: "settings-midi-input",
    labelKey: "settings.midiInput",
    descriptionKey: pageDescriptionKeys["midi-input"],
    legacyKey: "midiInput",
    icon: "midi",
    group: "sound",
    kind: "form",
    component: () =>
      import("@/views/Settings/MidiInputSettings/MidiInputSettings.vue"),
    resetDomains: ["midiInput"],
    searchKeywords: ["MIDI", "输入", "设备", "通道", "过滤"],
  },

  // ---------- 练习与数据 ----------
  {
    id: "quiz",
    slug: "quiz",
    path: "/settings/quiz",
    routeName: "settings-quiz",
    labelKey: "settings.quiz",
    descriptionKey: pageDescriptionKeys.quiz,
    legacyKey: "quiz",
    icon: "quiz",
    group: "practice",
    kind: "form",
    component: () => import("@/views/Settings/QuizSettings/QuizSettings.vue"),
    resetDomains: ["quiz"],
    searchKeywords: ["和弦练习", "ChordQuiz", "练习", "题数", "难度"],
  },
  {
    id: "debug",
    slug: "debug",
    path: "/settings/debug",
    routeName: "settings-debug",
    labelKey: "settings.debugger",
    descriptionKey: pageDescriptionKeys.debug,
    legacyKey: "debug",
    icon: "bug",
    group: "practice",
    kind: "tool",
    component: () => import("@/views/Settings/Debugger/Debugger.vue"),
    resetDomains: [],
    searchKeywords: ["MIDI 监视器", "调试"],
  },
  {
    id: "data",
    slug: "data",
    path: "/settings/data",
    routeName: "settings-data",
    labelKey: "settings.data",
    descriptionKey: pageDescriptionKeys.data,
    legacyKey: "data",
    icon: "save",
    group: "practice",
    kind: "tool",
    component: () => import("@/views/Settings/DataSettings/DataSettings.vue"),
    resetDomains: [],
    aliases: ["/settings/advanced-debug"],
    searchKeywords: ["高级调试", "备份", "恢复", "缓存", "清理"],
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
 * 供旧 UI 与现有测试继续使用。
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
