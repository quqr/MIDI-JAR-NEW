import type { SettingsFieldSchema } from "@/components/Settings/schema";
import type { SettingsPageSchema } from "@/components/Settings/pageSchema";
import {
  BACKGROUND_STYLES,
  DISPLAY_PARAM_RANGE,
  EFFECT_PARAM_RANGE,
} from "@/views/ScoreScroll/constants";

function displayField(
  key: string,
  labelKey: string,
  extra: Partial<SettingsFieldSchema>,
): SettingsFieldSchema {
  return {
    key,
    path: `scoreScroll.display.${key}`,
    labelI18nKey: labelKey,
    ...extra,
  } as SettingsFieldSchema;
}

/** 「谱面样式」页 schema：乐谱滚动播放显示/外观 + 三维乐谱背景 */
export const scorePageSchema: SettingsPageSchema = {
  id: "score",
  sections: [
    {
      id: "score-appearance",
      titleKey: "scoreScroll.appearance.title",
      icon: "image",
      fields: [
        {
          key: "background",
          path: "scoreScroll.appearance.background",
          control: "select",
          labelI18nKey: "scoreScroll.appearance.background",
          options: BACKGROUND_STYLES.map((style) => ({
            value: style.value,
            label: "",
            labelKey: style.label,
          })),
        },
        {
          key: "customColor",
          path: "scoreScroll.appearance.customColor",
          control: "color",
          labelI18nKey: "scoreScroll.appearance.customColor",
          visibleWhen: (model) => model.background === "custom",
        },
      ],
    },
    {
      id: "score-display",
      titleKey: "scoreScroll.display.title",
      icon: "layout",
      fields: [
        displayField("scanlinePosition", "scoreScroll.display.scanlinePosition", {
          control: "range",
          ...DISPLAY_PARAM_RANGE,
        }),
        displayField("showScanline", "scoreScroll.display.showScanline", {
          control: "toggle",
        }),
        displayField("flyInDuration", "scoreScroll.display.flyInDuration", {
          control: "range",
          ...EFFECT_PARAM_RANGE,
        }),
        displayField("flyInDistance", "scoreScroll.display.flyInDistance", {
          control: "range",
          ...EFFECT_PARAM_RANGE,
        }),
        displayField("flyInScatter", "scoreScroll.display.flyInScatter", {
          control: "range",
          ...EFFECT_PARAM_RANGE,
        }),
        displayField("flyInDelay", "scoreScroll.display.flyInDelay", {
          control: "range",
          ...EFFECT_PARAM_RANGE,
        }),
        displayField("showFlyIn", "scoreScroll.display.showFlyIn", {
          control: "toggle",
        }),
        displayField("showFlyOut", "scoreScroll.display.showFlyOut", {
          control: "toggle",
        }),
        displayField("flyOutDuration", "scoreScroll.display.flyOutDuration", {
          control: "range",
          ...EFFECT_PARAM_RANGE,
          disabledWhen: (model) => !model.showFlyOut,
        }),
        displayField("flyOutDistance", "scoreScroll.display.flyOutDistance", {
          control: "range",
          ...EFFECT_PARAM_RANGE,
          disabledWhen: (model) => !model.showFlyOut,
        }),
        displayField("flyOutScatter", "scoreScroll.display.flyOutScatter", {
          control: "range",
          ...EFFECT_PARAM_RANGE,
          disabledWhen: (model) => !model.showFlyOut,
        }),
        displayField("flyOutDelay", "scoreScroll.display.flyOutDelay", {
          control: "range",
          ...EFFECT_PARAM_RANGE,
          disabledWhen: (model) => !model.showFlyOut,
        }),
        displayField("showGlow", "scoreScroll.display.showGlow", {
          control: "toggle",
        }),
        displayField("glowFullBand", "scoreScroll.display.glowFullBand", {
          control: "toggle",
          disabledWhen: (model) => !model.showGlow,
        }),
        displayField("tintColor", "scoreScroll.display.tintColor", {
          control: "color",
          disabledWhen: (model) => !model.showGlow,
        }),
        displayField("glowRange", "scoreScroll.display.glowRange", {
          control: "range",
          ...EFFECT_PARAM_RANGE,
        }),
        displayField("glowIntensity", "scoreScroll.display.glowIntensity", {
          control: "range",
          ...DISPLAY_PARAM_RANGE,
        }),
      ],
    },
    {
      id: "score3d",
      titleKey: "score3d.settings.title",
      icon: "layers",
      fields: [
        {
          key: "backgroundColor",
          path: "score3d.backgroundColor",
          control: "color",
          labelI18nKey: "score3d.settings.background",
        },
      ],
    },
  ],
};
