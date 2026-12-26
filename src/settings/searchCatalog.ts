import type { SettingsGroupSchema } from "@/components/Settings/schema";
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
import { soundPageSchema } from "@/views/Settings/SoundSettings/schema";
import { scorePageSchema } from "@/views/Settings/ScoreSettings/schema";
import { quizPageSchema } from "@/views/Settings/QuizSettings/schema";
import { midiInputPageSchema } from "@/views/Settings/MidiInputSettings/schema";
import type { SettingsPageDefinition, SettingsPageId } from "./types";
import {
  customEntry,
  entriesFromGroups,
  entriesFromPageSchema,
  fieldEntry,
  type SettingsSearchEntry,
} from "./search";

type PageEntryBuilder = (page: SettingsPageDefinition) => SettingsSearchEntry[];

const WATERFALL_KEYWORDS: Record<string, readonly string[]> = {
  // 验收口径：“渐显”用于定位瀑布流音符出现/提前量相关字段
  lookAhead: ["渐显"],
};

function waterfallEntries(page: SettingsPageDefinition): SettingsSearchEntry[] {
  const entries: SettingsSearchEntry[] = [];
  const pageTo = page.path;
  const pageLabelKey = page.labelKey;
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

function generalEntries(page: SettingsPageDefinition): SettingsSearchEntry[] {
  const pageTo = page.path;
  const pageLabelKey = page.labelKey;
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
  ];
}

function notationEntries(page: SettingsPageDefinition): SettingsSearchEntry[] {
  const pageTo = page.path;
  const pageLabelKey = page.labelKey;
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

function chordDictionaryEntries(
  page: SettingsPageDefinition,
): SettingsSearchEntry[] {
  const pageTo = page.path;
  const pageLabelKey = page.labelKey;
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

function chordDisplayEntries(
  page: SettingsPageDefinition,
): SettingsSearchEntry[] {
  return entriesFromGroups(
    {
      pageTo: page.path,
      pageLabelKey: page.labelKey,
      prefix: "settings.chordDisplaySettings",
    },
    moduleGroups,
  );
}

function soundEntries(page: SettingsPageDefinition): SettingsSearchEntry[] {
  return entriesFromPageSchema(
    {
      pageTo: page.path,
      pageLabelKey: page.labelKey,
      prefix: "settings.soundSettings",
      keywords: {
        toneSource: ["钢琴", "采样", "VST", "声音", "音源"],
        vstPlugin: ["VST", "插件", "扫描目录"],
      },
    },
    soundPageSchema,
  );
}

function scoreEntries(page: SettingsPageDefinition): SettingsSearchEntry[] {
  return entriesFromPageSchema(
    {
      pageTo: page.path,
      pageLabelKey: page.labelKey,
      prefix: "settings.scoreSettings",
    },
    scorePageSchema,
  );
}

function quizEntries(page: SettingsPageDefinition): SettingsSearchEntry[] {
  return entriesFromPageSchema(
    {
      pageTo: page.path,
      pageLabelKey: page.labelKey,
      prefix: "settings.quizSettings",
    },
    quizPageSchema,
  );
}

function midiInputEntries(page: SettingsPageDefinition): SettingsSearchEntry[] {
  return entriesFromPageSchema(
    {
      pageTo: page.path,
      pageLabelKey: page.labelKey,
      prefix: "settings.midiInputSettings",
      keywords: { filter: ["MIDI", "设备", "通道", "过滤"] },
    },
    midiInputPageSchema,
  );
}

function dataEntries(page: SettingsPageDefinition): SettingsSearchEntry[] {
  const pageTo = page.path;
  const pageLabelKey = page.labelKey;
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

function cursorEntries(page: SettingsPageDefinition): SettingsSearchEntry[] {
  return entriesFromGroups(
    {
      pageTo: page.path,
      pageLabelKey: page.labelKey,
      prefix: "settings.cursorSettings",
    },
    cursorGroups,
  );
}

function magicEntries(page: SettingsPageDefinition): SettingsSearchEntry[] {
  return entriesFromGroups(
    {
      pageTo: page.path,
      pageLabelKey: page.labelKey,
      prefix: "settings.magicSettings",
    },
    magicGroups,
  );
}

function pianoEntries(page: SettingsPageDefinition): SettingsSearchEntry[] {
  return entriesFromGroups(
    {
      pageTo: page.path,
      pageLabelKey: page.labelKey,
      prefix: "settings.pianoSettings",
    },
    pianoGroups,
  );
}

/**
 * 各设置页贡献的字段级搜索条目；key 为注册表页面 id。
 * 未登记的页面（routing / debug 等工具页）只会有页面级搜索入口。
 */
export const SETTINGS_SEARCH_CATALOG: Partial<
  Record<SettingsPageId, PageEntryBuilder>
> = {
  general: generalEntries,
  cursor: cursorEntries,
  magic: magicEntries,
  notation: notationEntries,
  "chord-dictionary": chordDictionaryEntries,
  chords: chordDisplayEntries,
  "waterfall-piano": waterfallEntries,
  piano: pianoEntries,
  sound: soundEntries,
  score: scoreEntries,
  quiz: quizEntries,
  "midi-input": midiInputEntries,
  data: dataEntries,
};
