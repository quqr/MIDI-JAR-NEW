import type { SettingsPageSchema } from "@/components/Settings/pageSchema";

/** 「备份与缓存」页 schema：备份导出/导入与缓存管理两个动作面板 */
export const dataPageSchema: SettingsPageSchema = {
  id: "data",
  sections: [
    {
      id: "backup",
      titleKey: "advancedDebug.backup.title",
      descriptionKey: "advancedDebug.backup.description",
      icon: "save",
      fields: [
        {
          key: "backup",
          labelKey: "backup",
          control: "widget",
          widget: "backupRestore",
          layout: "stack",
          hideLabel: true,
        },
      ],
    },
    {
      id: "cache",
      titleKey: "advancedDebug.cache.title",
      icon: "trash",
      fields: [
        {
          key: "cache",
          labelKey: "cache",
          control: "widget",
          widget: "cacheManagement",
          layout: "stack",
          hideLabel: true,
        },
      ],
    },
  ],
};
