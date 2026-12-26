import type { SettingsPageSchema } from "@/components/Settings/pageSchema";

/** 「MIDI 输入」页 schema：全局设备/通道过滤器 */
export const midiInputPageSchema: SettingsPageSchema = {
  id: "midi-input",
  sections: [
    {
      id: "filter",
      titleKey: "settings.midiInputSettings.title",
      icon: "filter",
      fields: [
        {
          key: "filter",
          path: "midiInput",
          control: "widget",
          widget: "midiInputFilter",
          layout: "stack",
          hideLabel: true,
          labelKey: "filterLabel",
        },
      ],
    },
  ],
};
