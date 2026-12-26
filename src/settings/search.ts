import type {
  SettingsFieldSchema,
  SettingsGroupSchema,
} from "@/components/Settings/schema";
import { labelBaseKey } from "@/components/Settings/schema";
import type { SettingsPageSchema } from "@/components/Settings/pageSchema";

/**
 * 设置搜索条目与匹配算法（与 UI 页面解耦）。
 * 页面级条目由注册表生成，字段级条目由 `searchCatalog.ts` 按页面 id 贡献。
 */
export interface SettingsSearchEntry {
  /** 结果项唯一标识：页面级为 `page:<to>`，字段级为 `<to>#<fieldKey>` */
  id: string;
  /** 目标页面路径（chordDisplay 由调用方解析为具体模块路由） */
  pageTo: string;
  pageLabelKey: string;
  fieldKey?: string;
  sectionLabelKey?: string;
  /** 字段标签的完整 i18n key（非页面级） */
  labelKey?: string;
  /** 字段标签前缀的完整 i18n key（如“音符触发扰动 · 位置抖动”） */
  labelPrefixKey?: string;
  /** 字段说明的候选 i18n key，需用 te() 判断是否存在 */
  descriptionKey?: string;
  /** 额外搜索别名（如验收口径里的旧称） */
  keywords?: readonly string[];
  /** 额外参与匹配的原始键名/旧键名 */
  rawKeys?: readonly string[];
}

export interface SearchTranslator {
  t(key: string): string;
  te(key: string): boolean;
}

export interface FieldEntryOptions {
  pageTo: string;
  pageLabelKey: string;
  prefix: string;
  sectionLabelKey?: string;
  keywords?: Record<string, readonly string[]>;
}

export function fieldEntry(
  options: FieldEntryOptions,
  field: SettingsFieldSchema,
): SettingsSearchEntry | null {
  if (field.control === "heading") return null;
  const base = labelBaseKey(field);
  return {
    id: `${options.pageTo}#${field.key}`,
    pageTo: options.pageTo,
    pageLabelKey: options.pageLabelKey,
    fieldKey: field.key,
    sectionLabelKey: options.sectionLabelKey,
    labelKey: field.labelI18nKey ?? `${options.prefix}.${base}`,
    labelPrefixKey: field.labelPrefixKey
      ? `${options.prefix}.${field.labelPrefixKey}`
      : undefined,
    descriptionKey:
      field.descriptionI18nKey ??
      `${options.prefix}.${field.descriptionKey ?? `${base}Hint`}`,
    keywords: options.keywords?.[field.key],
    rawKeys: [field.key, base],
  };
}

/** 从 schema 驱动设置页生成字段级搜索条目 */
export function entriesFromPageSchema(
  options: Omit<FieldEntryOptions, "sectionLabelKey">,
  schema: SettingsPageSchema,
): SettingsSearchEntry[] {
  const entries: SettingsSearchEntry[] = [];
  for (const section of schema.sections) {
    for (const field of section.fields) {
      const entry = fieldEntry(
        { ...options, sectionLabelKey: section.titleKey },
        field,
      );
      if (entry) entries.push(entry);
    }
  }
  return entries;
}

export function entriesFromGroups(
  options: FieldEntryOptions,
  groups: readonly SettingsGroupSchema[],
): SettingsSearchEntry[] {
  const entries: SettingsSearchEntry[] = [];
  for (const group of groups) {
    const sectionLabelKey = group.titleKey;
    for (const field of group.fields) {
      const entry = fieldEntry({ ...options, sectionLabelKey }, field);
      if (entry) entries.push(entry);
    }
  }
  return entries;
}

export function customEntry(
  pageTo: string,
  pageLabelKey: string,
  fieldKey: string,
  labelKey: string,
  extra: Partial<SettingsSearchEntry> = {},
): SettingsSearchEntry {
  return {
    id: `${pageTo}#${fieldKey}`,
    pageTo,
    pageLabelKey,
    fieldKey,
    labelKey,
    rawKeys: [fieldKey],
    ...extra,
  };
}

export function settingsEntryLabel(
  entry: SettingsSearchEntry,
  i18n: SearchTranslator,
): string {
  if (!entry.labelKey) return i18n.t(entry.pageLabelKey);
  const base = i18n.t(entry.labelKey);
  return entry.labelPrefixKey
    ? `${i18n.t(entry.labelPrefixKey)} · ${base}`
    : base;
}

export function settingsEntryDescription(
  entry: SettingsSearchEntry,
  i18n: SearchTranslator,
): string {
  if (!entry.descriptionKey || !i18n.te(entry.descriptionKey)) return "";
  return i18n.t(entry.descriptionKey);
}

export function settingsEntryHaystack(
  entry: SettingsSearchEntry,
  i18n: SearchTranslator,
): string {
  const parts: string[] = [
    i18n.t(entry.pageLabelKey),
    settingsEntryLabel(entry, i18n),
    settingsEntryDescription(entry, i18n),
  ];
  if (entry.sectionLabelKey && i18n.te(entry.sectionLabelKey)) {
    parts.push(i18n.t(entry.sectionLabelKey));
  }
  if (entry.keywords) parts.push(...entry.keywords);
  if (entry.rawKeys) parts.push(...entry.rawKeys);
  if (entry.fieldKey) parts.push(entry.fieldKey);
  if (entry.labelKey) parts.push(entry.labelKey);
  return parts.join(" ").toLowerCase();
}

/**
 * 在给定条目集合中搜索。多个空格分隔的词必须同时命中（AND），
 * 结果保持传入顺序（页面按导航顺序）。
 */
export function filterSettingsEntries(
  query: string,
  i18n: SearchTranslator,
  entries: readonly SettingsSearchEntry[],
  limit = 40,
): SettingsSearchEntry[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const results: SettingsSearchEntry[] = [];
  for (const entry of entries) {
    const haystack = settingsEntryHaystack(entry, i18n);
    if (tokens.every((token) => haystack.includes(token))) {
      results.push(entry);
      if (results.length >= limit) break;
    }
  }
  return results;
}
