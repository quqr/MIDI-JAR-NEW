import type {
  SettingsFieldSchema,
  SettingsGroupSchema,
} from "@/components/Settings/schema";
import type { SettingsPageSchema } from "@/components/Settings/pageSchema";
import { labelBaseKey } from "@/components/Settings/schema";
import {
  notationFieldSchemas,
  notationGroupTitleKeys,
} from "@/components/Notation/settingsSchema";
import type { NotationGroupKey } from "@/components/Notation/settingsSchema";
export const moduleGroups: readonly SettingsGroupSchema[] = [
  {
    titleKey: "settings.chordDisplaySettings.chords",
    icon: "music-note",
    fields: [
      { key: "displayChord", control: "toggle" },
      { key: "displayAltChords", control: "toggle" },
      { key: "displayName", control: "toggle", labelKey: "displayChordName" },
      {
        key: "chordNotation",
        control: "select",
        optionsKey: "settings.notationOptions",
      },
      { key: "highlightAlterations", control: "toggle" },
      { key: "useSustain", control: "toggle", labelKey: "useSustainPedal" },
      { key: "detectOnRelease", control: "toggle" },
    ],
  },
  {
    titleKey: "settings.chordDisplaySettings.additionalInfo",
    icon: "info",
    fields: [
      { key: "displayNotation", control: "toggle" },
      { key: "displayIntervals", control: "toggle" },
    ],
  },
  {
    titleKey: "settings.chordDisplaySettings.keyboard",
    icon: "keyboard",
    fields: [
      { key: "displayKeyboard", control: "toggle" },
      { key: "keyboard.from", control: "textInput", labelKey: "noteStart" },
      { key: "keyboard.to", control: "textInput", labelKey: "noteEnd" },
      {
        key: "keyboard.keyName",
        control: "select",
        labelKey: "keyNames",
        optionsKey: "settings.chordDisplaySettings.keyNameOptions",
      },
      {
        key: "keyboard.label",
        control: "select",
        labelKey: "playedKeyLabel",
        optionsKey: "settings.chordDisplaySettings.labelOptions",
      },
    ],
  },
  {
    titleKey: "settings.chordDisplaySettings.keyboardSkin",
    icon: "palette",
    fields: [
      {
        key: "keyboard.skin",
        control: "select",
        labelKey: "skin",
        optionsKey: "settings.chordDisplaySettings.skinOptions",
      },
      {
        key: "keyboard.sizes.radius",
        control: "range",
        labelKey: "keyBorderRadius",
        min: 0,
        max: 1,
        step: 0.05,
      },
    ],
  },
  {
    titleKey: "settings.chordDisplaySettings.keyboardColors",
    icon: "palette",
    fields: [
      { key: "keyboard.colors.black", control: "color", labelKey: "blackKeys" },
      { key: "keyboard.colors.white", control: "color", labelKey: "whiteKeys" },
      {
        key: "keyboard.colors.played",
        control: "color",
        labelKey: "playedKeys",
      },
    ],
  },
];

function notationFields(group: NotationGroupKey): SettingsFieldSchema[] {
  return notationFieldSchemas[group].map((field) => {
    const base = labelBaseKey(field);
    return {
      ...field,
      path: `notation.${group}.${field.key}`,
      labelI18nKey: `settings.notationSettings.${base}`,
      descriptionI18nKey: `settings.notationSettings.${base}Hint`,
    };
  });
}

/**
 * 单个和弦显示模块的设置页 schema。
 * 模块字段路径为 `chordDisplay.<index>.<field>`，由统一设置服务按数组下标读写；
 * 末尾继续复用全局记谱布局/样式字段（与旧页面保持一致）。
 */
export function buildChordDisplayModuleSchema(
  moduleIndex: number,
  moduleId = String(moduleIndex),
): SettingsPageSchema {
  return {
    id: `chords-${moduleId}`,
    sections: [
      ...moduleGroups.map((group, index) => ({
        id: group.titleKey.split(".").pop() ?? `group-${index}`,
        titleKey: group.titleKey,
        icon: group.icon,
        fields: group.fields.map((field) => ({
          ...field,
          path: `chordDisplay.${moduleIndex}.${field.key}`,
        })),
      })),
      {
        id: "notation-layout",
        titleKey: `settings.notationSettings.${notationGroupTitleKeys.layout}`,
        icon: "layout",
        fields: notationFields("layout"),
      },
      {
        id: "notation-style",
        titleKey: `settings.notationSettings.${notationGroupTitleKeys.style}`,
        icon: "palette",
        fields: notationFields("style"),
      },
    ],
  };
}
