import i18n from "@/locales/i18n";
import type { SettingsPageSchema } from "@/components/Settings/pageSchema";

/**
 * 「通用」设置页 schema。
 * 语言/帧率走通用控件；主题与音源走控件注册表（widget）；
 * 每个字段通过统一设置服务路径（path）读写与重置。
 */
export const generalPageSchema: SettingsPageSchema = {
  id: "general",
  sections: [
    {
      id: "display",
      titleKey: "settings.generalSettings.sectionDisplay",
      icon: "translate",
      fields: [
        {
          key: "language",
          path: "general.language",
          control: "select",
          options: [
            { label: "English", value: "en" },
            { label: "简体中文", value: "zh" },
          ],
          onChange: (value) => {
            if (value === "en" || value === "zh") {
              i18n.global.locale.value = value;
            }
          },
        },
        {
          key: "showFps",
          path: "general.showFps",
          control: "toggle",
        },
      ],
    },
    {
      id: "theme",
      titleKey: "settings.generalSettings.theme",
      icon: "palette",
      fields: [
        {
          key: "theme",
          path: "theme",
          control: "widget",
          widget: "themePicker",
          layout: "stack",
          hideLabel: true,
          descriptionKey: "themeHint",
        },
      ],
    },
    {
      id: "toneSource",
      titleKey: "settings.generalSettings.toneSource",
      icon: "music",
      fields: [
        {
          key: "toneSource",
          path: "toneSource.toneSource",
          control: "widget",
          widget: "toneSource",
          layout: "stack",
          hideLabel: true,
          descriptionKey: "toneSourceHint",
        },
      ],
    },
  ],
};
