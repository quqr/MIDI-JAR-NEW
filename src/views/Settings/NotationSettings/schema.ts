import type { SettingsPageSchema } from "@/components/Settings/pageSchema";
import type { SettingsFieldSchema } from "@/components/Settings/schema";
import {
  notationFieldSchemas,
  notationGroupTitleKeys,
} from "@/components/Notation/settingsSchema";
import type { NotationGroupKey } from "@/components/Notation/settingsSchema";

const PREFIX = "settings.notationSettings";

function notationFields(group: NotationGroupKey): SettingsFieldSchema[] {
  return notationFieldSchemas[group].map((field) => ({
    ...field,
    path: `notation.${group}.${field.key}`,
  }));
}

/** 「乐谱记法」页 schema：调号/谱号基础项 + 显示/布局/样式 */
export const notationPageSchema: SettingsPageSchema = {
  id: "notation",
  sections: [
    {
      id: "basic",
      titleKey: `${PREFIX}.title`,
      icon: "music-note",
      fields: [
        {
          key: "key",
          path: "notation.key",
          control: "widget",
          widget: "noteInput",
          labelKey: "keySignature",
        },
        {
          key: "accidentals",
          path: "notation.accidentals",
          control: "select",
          labelKey: "accidentalsInC",
          optionsKey: `${PREFIX}.accidentalsOptions`,
          disabledWhen: (model) => model.key !== "C",
        },
        {
          key: "staffClef",
          path: "notation.staffClef",
          control: "select",
          labelKey: "staffClef",
          optionsKey: `${PREFIX}.staffClefOptions`,
        },
        {
          key: "staffTranspose",
          path: "notation.staffTranspose",
          control: "range",
          labelKey: "staffTranspose",
          descriptionKey: "staffTransposeHint",
          min: -24,
          max: 24,
          step: 1,
        },
      ],
    },
    {
      id: "display",
      titleKey: `${PREFIX}.${notationGroupTitleKeys.display}`,
      icon: "eye",
      fields: notationFields("display"),
    },
    {
      id: "layout",
      titleKey: `${PREFIX}.${notationGroupTitleKeys.layout}`,
      icon: "layout",
      fields: notationFields("layout"),
    },
    {
      id: "style",
      titleKey: `${PREFIX}.${notationGroupTitleKeys.style}`,
      icon: "palette",
      fields: notationFields("style"),
    },
  ],
};
