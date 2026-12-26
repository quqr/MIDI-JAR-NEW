import type { SettingsGroupSchema } from "@/components/Settings/schema";
import type { SettingsPageSchema } from "@/components/Settings/pageSchema";
export const browseGroup: SettingsGroupSchema = {
  titleKey: "settings.chordDictionarySettings.browse",
  icon: "gamepad",
  fields: [
    {
      key: "interactive",
      control: "radio",
      optionsKey: "settings.chordDictionarySettings.interactiveOptions",
    },
    {
      key: "groupBy",
      control: "radio",
      labelKey: "groupChords",
      optionsKey: "settings.chordDictionarySettings.groupByOptions",
    },
    {
      key: "hideDisabled",
      control: "toggle",
      labelKey: "hideDisabledChords",
    },
    {
      key: "filterInKey",
      control: "toggle",
      labelKey: "filterChordsInKey",
    },
  ],
};
export const preferredNotationGroup: SettingsGroupSchema = {
  titleKey: "settings.chordDictionarySettings.preferredNotation",
  icon: "book",
  fields: [
    {
      key: "defaultNotation",
      control: "select",
      optionsKey: "settings.chordDictionarySettings.defaultNotationOptions",
    },
  ],
};

/** 设置页 schema：浏览设置 + 禁用和弦列表 + 首选记法与别名列表 */
export const chordDictionaryPageSchema: SettingsPageSchema = {
  id: "chord-dictionary",
  sections: [
    {
      id: "browse",
      titleKey: browseGroup.titleKey,
      icon: browseGroup.icon,
      fields: browseGroup.fields.map((field) => ({
        ...field,
        path: `chordDictionary.${field.key}`,
      })),
    },
    {
      id: "disabledChords",
      titleKey: "settings.chordDictionarySettings.disabledChords",
      icon: "cross",
      fields: [
        {
          key: "disabledChords",
          path: "chordDictionary.disabled",
          control: "widget",
          widget: "chordDisabledList",
          layout: "stack",
          hideLabel: true,
        },
      ],
    },
    {
      id: "preferredNotation",
      titleKey: preferredNotationGroup.titleKey,
      icon: preferredNotationGroup.icon,
      fields: [
        ...preferredNotationGroup.fields.map((field) => ({
          ...field,
          path: `chordDictionary.${field.key}`,
        })),
        {
          key: "aliases",
          labelKey: "preferredNotation",
          path: "chordDictionary.aliases",
          control: "widget",
          widget: "chordAliasList",
          layout: "stack",
          hideLabel: true,
        },
      ],
    },
  ],
};
