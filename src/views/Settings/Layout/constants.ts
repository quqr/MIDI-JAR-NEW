import type { IconName } from "@/components/Icon/types";
import type { Settings } from "@/types";
export type { IconName };
export interface NavItem {
  icon: IconName;
  to: string;
  labelKey: string;
}
export type SettingsGroup = "general" | "display" | "advanced";
export interface GroupedNavItem extends NavItem {
  group: SettingsGroup;
}
export const groupLabels: Record<SettingsGroup, string> = {
  general: "settings.groups.general",
  display: "settings.groups.display",
  advanced: "settings.groups.advanced",
};
export const navItems: GroupedNavItem[] = [
  {
    icon: "window",
    to: "/settings/general",
    labelKey: "settings.general",
    group: "general",
  },
  {
    icon: "routing",
    to: "/settings/routing",
    labelKey: "settings.routing",
    group: "general",
  },
  {
    icon: "cursor",
    to: "/settings/cursor",
    labelKey: "settings.cursor",
    group: "display",
  },
  {
    icon: "sparkles",
    to: "/settings/magic",
    labelKey: "settings.magic",
    group: "display",
  },
  {
    icon: "music",
    to: "/settings/notation",
    labelKey: "settings.musicNotation",
    group: "display",
  },
  {
    icon: "dictionary",
    to: "/settings/chord-dictionary",
    labelKey: "settings.chordDictionary",
    group: "display",
  },
  {
    icon: "piano",
    to: "/settings/chords",
    labelKey: "settings.chordDisplay",
    group: "display",
  },
  {
    icon: "piano",
    to: "/settings/waterfall-piano",
    labelKey: "settings.WaterfallPiano",
    group: "display",
  },
  {
    icon: "piano",
    to: "/settings/piano",
    labelKey: "settings.piano",
    group: "display",
  },
  {
    icon: "bug",
    to: "/settings/debug",
    labelKey: "settings.debugger",
    group: "advanced",
  },
  {
    icon: "cog",
    to: "/settings/advanced-debug",
    labelKey: "settings.advancedDebug",
    group: "advanced",
  },
];
export const groupOrder: SettingsGroup[] = ["general", "display", "advanced"];

const ROUTE_TO_SETTING_KEY: Record<string, string> = {
  "/settings/general": "general",
  "/settings/routing": "routing",
  "/settings/cursor": "cursor",
  "/settings/magic": "magic",
  "/settings/notation": "notation",
  "/settings/chords": "chordDisplay",
  "/settings/chord-dictionary": "chordDictionary",
  "/settings/waterfall-piano": "WaterfallPiano",
  "/settings/piano": "piano",
  "/settings/debug": "debug",
  "/settings/advanced-debug": "advancedDebug",
};

/** 设置分组 key → 界面显示用的 i18n label key */
export const SETTING_SECTION_LABEL_KEYS: Record<string, string> = {
  general: "settings.general",
  routing: "settings.routing",
  cursor: "settings.cursor",
  magic: "settings.magic",
  notation: "settings.musicNotation",
  chordDisplay: "settings.chordDisplay",
  chordDictionary: "settings.chordDictionary",
  WaterfallPiano: "settings.WaterfallPiano",
  piano: "settings.piano",
  debug: "settings.debugger",
  advancedDebug: "settings.advancedDebug",
};

/** 将设置子路由归一到 settingsStore.resetSetting 使用的设置分组 key。 */
export function settingKeyForRoute(path: string): string {
  for (const [routePath, key] of Object.entries(ROUTE_TO_SETTING_KEY)) {
    if (path === routePath || path.startsWith(`${routePath}/`)) return key;
  }
  return "";
}

export type SettingsResetScope =
  | { kind: "settings"; key: keyof Settings }
  | { kind: "waterfall" };

/** 各设置页可重置的统一 key；没有可重置设置的分组（路由/调试器/高级调试）返回 null。 */
const RESETTABLE_SETTING_KEYS: ReadonlySet<string> = new Set([
  "general",
  "cursor",
  "magic",
  "notation",
  "chordDisplay",
  "chordDictionary",
  "piano",
]);

export function resetScopeForRoute(path: string): SettingsResetScope | null {
  const key = settingKeyForRoute(path);
  if (!key) return null;
  if (key === "WaterfallPiano") return { kind: "waterfall" };
  if (RESETTABLE_SETTING_KEYS.has(key)) {
    return { kind: "settings", key: key as keyof Settings };
  }
  return null;
}
