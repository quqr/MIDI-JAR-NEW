import type { IconName } from "@/components/Icon/types";
import type { SettingsFieldSchema } from "./schema";

/** schema 驱动设置页中的一个区块（卡片） */
export interface SettingsPageSectionSchema {
  id: string;
  titleKey: string;
  descriptionKey?: string;
  icon?: IconName;
  fields: readonly SettingsFieldSchema[];
}

/** schema 驱动设置页定义（由通用 SettingsPage 渲染器消费） */
export interface SettingsPageSchema {
  id: string;
  sections: readonly SettingsPageSectionSchema[];
}
