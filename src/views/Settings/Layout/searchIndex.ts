import { SETTINGS_PAGES } from "@/settings/registry";
import { SETTINGS_SEARCH_CATALOG } from "@/settings/searchCatalog";
import { filterSettingsEntries } from "@/settings/search";
import type { SearchTranslator, SettingsSearchEntry } from "@/settings/search";

export type { SearchTranslator, SettingsSearchEntry };
export {
  settingsEntryDescription,
  settingsEntryLabel,
  settingsEntryHaystack,
} from "@/settings/search";

/**
 * 字段级搜索条目：按注册表页面顺序聚合各页在 searchCatalog 中贡献的条目
 * （4 组信息架构：外观与交互 → 乐谱与和弦 → 声音与设备 → 练习与数据）。
 */
export const settingsSearchEntries: readonly SettingsSearchEntry[] =
  SETTINGS_PAGES.flatMap((page) => {
    const build = SETTINGS_SEARCH_CATALOG[page.id];
    return build ? build(page) : [];
  });

/** 页面级入口：所有设置页（含工具页）都由注册表自动生成 */
export const settingsPageEntries: readonly SettingsSearchEntry[] =
  SETTINGS_PAGES.map((page) => ({
    id: `page:${page.path}`,
    pageTo: page.path,
    pageLabelKey: page.labelKey,
    ...(page.searchKeywords ? { keywords: page.searchKeywords } : {}),
  }));

const allEntries: readonly SettingsSearchEntry[] = [
  ...settingsPageEntries,
  ...settingsSearchEntries,
];

/**
 * 在页面级 + 字段级索引中搜索设置项。
 * 多个空格分隔的词必须同时命中（AND），结果保持索引顺序（页面按导航顺序）。
 */
export function searchSettings(
  query: string,
  i18n: SearchTranslator,
  entries: readonly SettingsSearchEntry[] = allEntries,
  limit = 40,
): SettingsSearchEntry[] {
  return filterSettingsEntries(query, i18n, entries, limit);
}
