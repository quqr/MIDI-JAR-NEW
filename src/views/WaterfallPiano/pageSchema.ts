import type { SettingsFieldSchema } from "@/components/Settings/schema";
import type {
  SettingsPageSchema,
  SettingsPageSectionSchema,
} from "@/components/Settings/pageSchema";
import { LAYERS } from "./settingsSchema";
import type { LayerGroupSchema } from "./settingsSchema";

function fieldsOfLayer(layer: LayerGroupSchema): SettingsFieldSchema[] {
  return layer.fields.map((entry) => {
    const field = entry.field;
    if (field.control === "heading") return { ...field };
    return {
      ...field,
      path: `waterfall.${entry.section}.${field.key}`,
    };
  });
}

function sectionOfLayer(layer: LayerGroupSchema): SettingsPageSectionSchema {
  const fields = fieldsOfLayer(layer);
  if (layer.id === "background") {
    fields.push({
      key: "backgroundImage",
      labelKey: "backgroundImage",
      path: "waterfall.background.backgroundImage",
      control: "widget",
      widget: "backgroundImage",
      layout: "stack",
      hideLabel: true,
    });
  }
  return {
    id: layer.id,
    titleKey: layer.titleKey,
    icon: layer.icon,
    fields,
  };
}

/** 瀑布流钢琴设置页 schema：由 LAYERS 派生，字段通过统一设置服务读写 */
export const waterfallPageSchema: SettingsPageSchema = {
  id: "waterfall-piano",
  sections: LAYERS.map((layer) => sectionOfLayer(layer)),
};
