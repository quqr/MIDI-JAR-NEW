import type { SettingsGroupSchema } from "@/components/Settings/schema";
import type { SettingsPageSchema } from "@/components/Settings/pageSchema";
export const magicGroups: readonly SettingsGroupSchema[] = [
  {
    titleKey: "settings.magicSettings.title",
    icon: "sparkles",
    fields: [
      { key: "enabled", control: "toggle" },
      {
        key: "borderGlow",
        control: "toggle",
        visibleWhen: (model) => Boolean(model.enabled),
      },
      {
        key: "glowIntensity",
        control: "range",
        min: 0.1,
        max: 1,
        step: 0.05,
        visibleWhen: (model) =>
          Boolean(model.enabled) && Boolean(model.borderGlow),
      },
      {
        key: "glowWidth",
        control: "range",
        min: 2,
        max: 16,
        step: 1,
        visibleWhen: (model) =>
          Boolean(model.enabled) && Boolean(model.borderGlow),
      },
      {
        key: "spotlight",
        control: "toggle",
        visibleWhen: (model) => Boolean(model.enabled),
      },
      {
        key: "spotlightRadius",
        control: "range",
        min: 150,
        max: 600,
        step: 10,
        visibleWhen: (model) =>
          Boolean(model.enabled) && Boolean(model.spotlight),
      },
      {
        key: "spotlightOpacity",
        control: "range",
        min: 0.1,
        max: 1,
        step: 0.05,
        visibleWhen: (model) =>
          Boolean(model.enabled) && Boolean(model.spotlight),
      },
      {
        key: "tilt",
        control: "toggle",
        visibleWhen: (model) => Boolean(model.enabled),
      },
      {
        key: "tiltMaxAngle",
        control: "range",
        min: 0,
        max: 15,
        step: 1,
        visibleWhen: (model) => Boolean(model.enabled) && Boolean(model.tilt),
      },
      {
        key: "magnetism",
        control: "toggle",
        visibleWhen: (model) => Boolean(model.enabled),
      },
      {
        key: "magnetismStrength",
        control: "range",
        min: 0,
        max: 0.2,
        step: 0.01,
        visibleWhen: (model) =>
          Boolean(model.enabled) && Boolean(model.magnetism),
      },
      {
        key: "clickEffect",
        control: "toggle",
        visibleWhen: (model) => Boolean(model.enabled),
      },
      {
        key: "rippleSize",
        control: "range",
        min: 0.5,
        max: 3,
        step: 0.1,
        visibleWhen: (model) =>
          Boolean(model.enabled) && Boolean(model.clickEffect),
      },
      {
        key: "rippleDuration",
        control: "range",
        min: 300,
        max: 1200,
        step: 50,
        visibleWhen: (model) =>
          Boolean(model.enabled) && Boolean(model.clickEffect),
      },
      {
        key: "glowColor",
        control: "color",
        visibleWhen: (model) =>
          Boolean(model.enabled) &&
          Boolean(model.borderGlow || model.spotlight || model.clickEffect),
      },
    ],
  },
];

/** 设置页 schema：由 magicGroups 派生，字段通过统一设置服务读写 */
export const magicPageSchema: SettingsPageSchema = {
  id: "magic",
  sections: magicGroups.map((group, index) => ({
    id: group.titleKey.split(".").pop() ?? `group-${index}`,
    titleKey: group.titleKey,
    icon: group.icon,
    fields: group.fields.map((field) => ({
      ...field,
      path: `magic.${field.key}`,
    })),
  })),
};
