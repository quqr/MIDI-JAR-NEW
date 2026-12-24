import type {
  SettingsFieldSchema,
  SettingsGroupSchema,
} from "@/components/Settings/schema";
import { labelBaseKey } from "@/components/Settings/schema";
import { cursorGroups } from "@/views/Settings/CursorSettings/schema";
import { magicGroups } from "@/views/Settings/MagicSettings/schema";
import {
  browseGroup,
  preferredNotationGroup,
} from "@/views/Settings/ChordDictionarySettings/schema";
import { pianoGroups } from "@/views/Settings/PianoSettings/schema";
import { moduleGroups } from "@/views/Settings/ChordDisplaySettings/moduleSchema";
import {
  notationFieldSchemas,
  notationGroupTitleKeys,
} from "@/components/Notation/settingsSchema";
import type { NotationGroupKey } from "@/components/Notation/settingsSchema";
import { LAYERS } from "@/views/WaterfallPiano/settingsSchema";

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

interface FieldEntryOptions {
  pageTo: string;
  pageLabelKey: string;
  prefix: string;
  sectionLabelKey?: string;
  keywords?: Record<string, readonly string[]>;
}

function fieldEntry(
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
    labelKey: `${options.prefix}.${base}`,
    labelPrefixKey: field.labelPrefixKey
      ? `${options.prefix}.${field.labelPrefixKey}`
      : undefined,
    descriptionKey: `${options.prefix}.${field.descriptionKey ?? `${base}Hint`}`,
    keywords: options.keywords?.[field.key],
    rawKeys: [field.key, base],
  };
}

function entriesFromGroups(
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

function customEntry(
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

const WATERFALL_KEYWORDS: Record<string, readonly string[]> = {
  // 验收口径：“渐显”用于定位瀑布流音符出现/提前量相关字段
  lookAhead: ["渐显"],
};

function waterfallEntries(): SettingsSearchEntry[] {
  const entries: SettingsSearchEntry[] = [];
  const pageTo = "/settings/waterfall-piano";
  const pageLabelKey = "settings.WaterfallPiano";
  for (const layer of LAYERS) {
    for (const { field } of layer.fields) {
      const entry = fieldEntry(
        {
          pageTo,
          pageLabelKey,
          prefix: "WaterfallPiano",
          sectionLabelKey: layer.titleKey,
          keywords: WATERFALL_KEYWORDS,
        },
        field,
      );
      if (entry) entries.push(entry);
    }
    if (layer.id === "background") {
      entries.push(
        customEntry(
          pageTo,
          pageLabelKey,
          "backgroundImage",
          "WaterfallPiano.backgroundImage",
          {
            sectionLabelKey: layer.titleKey,
            descriptionKey: "WaterfallPiano.backgroundImageHint",
          },
        ),
      );
    }
  }
  return entries;
}

function generalEntries(): SettingsSearchEntry[] {
  const pageTo = "/settings/general";
  const pageLabelKey = "settings.general";
  const prefix = "settings.generalSettings";
  return [
    customEntry(pageTo, pageLabelKey, "language", `${prefix}.language`, {
      sectionLabelKey: `${prefix}.language`,
      descriptionKey: `${prefix}.languageHint`,
    }),
    customEntry(pageTo, pageLabelKey, "showFps", `${prefix}.showFps`, {
      sectionLabelKey: `${prefix}.language`,
      descriptionKey: `${prefix}.showFpsHint`,
    }),
    customEntry(pageTo, pageLabelKey, "theme", `${prefix}.theme`, {
      sectionLabelKey: `${prefix}.language`,
      descriptionKey: `${prefix}.themeHint`,
      keywords: ["外观", "深色", "浅色"],
    }),
    customEntry(pageTo, pageLabelKey, "toneSource", `${prefix}.toneSource`, {
      sectionLabelKey: `${prefix}.language`,
      descriptionKey: `${prefix}.toneSourceHint`,
      keywords: ["钢琴", "采样", "VST", "声音", "音源"],
    }),
  ];
}

function notationEntries(): SettingsSearchEntry[] {
  const pageTo = "/settings/notation";
  const pageLabelKey = "settings.musicNotation";
  const prefix = "settings.notationSettings";
  const entries: SettingsSearchEntry[] = [
    customEntry(pageTo, pageLabelKey, "key", `${prefix}.keySignature`, {
      sectionLabelKey: `${prefix}.title`,
    }),
    customEntry(
      pageTo,
      pageLabelKey,
      "accidentals",
      `${prefix}.accidentalsInC`,
      {
        sectionLabelKey: `${prefix}.title`,
      },
    ),
    customEntry(pageTo, pageLabelKey, "staffClef", `${prefix}.staffClef`, {
      sectionLabelKey: `${prefix}.title`,
    }),
    customEntry(
      pageTo,
      pageLabelKey,
      "staffTranspose",
      `${prefix}.staffTranspose`,
      {
        sectionLabelKey: `${prefix}.title`,
        descriptionKey: `${prefix}.staffTransposeHint`,
      },
    ),
  ];
  const groups: SettingsGroupSchema[] = (
    Object.keys(notationFieldSchemas) as NotationGroupKey[]
  ).map((group) => ({
    titleKey: `${prefix}.${notationGroupTitleKeys[group]}`,
    fields: notationFieldSchemas[group],
  }));
  entries.push(...entriesFromGroups({ pageTo, pageLabelKey, prefix }, groups));
  return entries;
}

function chordDictionaryEntries(): SettingsSearchEntry[] {
  const pageTo = "/settings/chord-dictionary";
  const pageLabelKey = "settings.chordDictionary";
  const prefix = "settings.chordDictionarySettings";
  return [
    ...entriesFromGroups({ pageTo, pageLabelKey, prefix }, [
      browseGroup,
      preferredNotationGroup,
    ]),
    customEntry(
      pageTo,
      pageLabelKey,
      "disabledChords",
      `${prefix}.disabledChords`,
      {
        sectionLabelKey: `${prefix}.browse`,
      },
    ),
    customEntry(
      pageTo,
      pageLabelKey,
      "aliases",
      `${prefix}.preferredNotation`,
      {
        sectionLabelKey: `${prefix}.preferredNotation`,
        keywords: ["首选别名", "别名"],
      },
    ),
  ];
}

function chordDisplayEntries(): SettingsSearchEntry[] {
  const pageTo = "/settings/chords";
  const pageLabelKey = "settings.chordDisplay";
  const prefix = "settings.chordDisplaySettings";
  return entriesFromGroups({ pageTo, pageLabelKey, prefix }, moduleGroups);
}

function advancedDebugEntries(): SettingsSearchEntry[] {
  const pageTo = "/settings/advanced-debug";
  const pageLabelKey = "settings.advancedDebug";
  return [
    customEntry(pageTo, pageLabelKey, "backup", "advancedDebug.backup.title", {
      descriptionKey: "advancedDebug.backup.description",
      keywords: ["导出", "导入", "恢复", "备份"],
    }),
    customEntry(pageTo, pageLabelKey, "cache", "advancedDebug.cache.title", {
      descriptionKey: "advancedDebug.cache.note",
      keywords: ["清理", "清除", "缓存"],
    }),
  ];
}

export const settingsSearchEntries: readonly SettingsSearchEntry[] = [
  ...generalEntries(),
  ...cursorEntries(),
  ...magicEntries(),
  ...notationEntries(),
  ...chordDictionaryEntries(),
  ...chordDisplayEntries(),
  ...waterfallEntries(),
  ...pianoEntries(),
  ...advancedDebugEntries(),
];

function cursorEntries(): SettingsSearchEntry[] {
  return entriesFromGroups(
    {
      pageTo: "/settings/cursor",
      pageLabelKey: "settings.cursor",
      prefix: "settings.cursorSettings",
    },
    cursorGroups,
  );
}

function magicEntries(): SettingsSearchEntry[] {
  return entriesFromGroups(
    {
      pageTo: "/settings/magic",
      pageLabelKey: "settings.magic",
      prefix: "settings.magicSettings",
    },
    magicGroups,
  );
}

function pianoEntries(): SettingsSearchEntry[] {
  return entriesFromGroups(
    {
      pageTo: "/settings/piano",
      pageLabelKey: "settings.piano",
      prefix: "settings.pianoSettings",
    },
    pianoGroups,
  );
}

const PAGE_LABEL_KEYS: readonly (readonly [string, string])[] = [
  ["/settings/general", "settings.general"],
  ["/settings/routing", "settings.routing"],
  ["/settings/cursor", "settings.cursor"],
  ["/settings/magic", "settings.magic"],
  ["/settings/notation", "settings.musicNotation"],
  ["/settings/chord-dictionary", "settings.chordDictionary"],
  ["/settings/chords", "settings.chordDisplay"],
  ["/settings/waterfall-piano", "settings.WaterfallPiano"],
  ["/settings/piano", "settings.piano"],
  ["/settings/debug", "settings.debugger"],
  ["/settings/advanced-debug", "settings.advancedDebug"],
];

/** 页面级入口（只匹配页面名称，用于搜索页名时仍能跳转） */
export const settingsPageEntries: readonly SettingsSearchEntry[] =
  PAGE_LABEL_KEYS.map(([pageTo, pageLabelKey]) => ({
    id: `page:${pageTo}`,
    pageTo,
    pageLabelKey,
  }));

const allEntries: readonly SettingsSearchEntry[] = [
  ...settingsPageEntries,
  ...settingsSearchEntries,
];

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
 * 在页面级 + 字段级索引中搜索设置项。
 * 多个空格分隔的词必须同时命中（AND），结果保持索引顺序（页面按导航顺序）。
 */
export function searchSettings(
  query: string,
  i18n: SearchTranslator,
  entries: readonly SettingsSearchEntry[] = allEntries,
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
