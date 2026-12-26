import type { SettingsPageSchema } from "@/components/Settings/pageSchema";
import { isTauri } from "@/utils/tauri";

/** 「音源」页 schema：音源选择 + 桌面端 VST 插件库/扫描目录 */
export const soundPageSchema: SettingsPageSchema = {
  id: "sound",
  sections: [
    {
      id: "source",
      titleKey: "settings.soundSettings.sectionSource",
      icon: "speaker",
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
    {
      id: "vst",
      titleKey: "settings.soundSettings.sectionVst",
      icon: "plugin",
      fields: [
        {
          key: "vstPlugin",
          labelKey: "vstPlugin",
          control: "widget",
          widget: "vstPlugin",
          layout: "stack",
          hideLabel: true,
          descriptionKey: "vstPluginHint",
          visibleWhen: (model) => isTauri() && model.toneSource === "vst",
        },
      ],
    },
  ],
};
