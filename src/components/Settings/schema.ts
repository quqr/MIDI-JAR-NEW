import type { IconName } from "@/components/Icon/types";
export type SettingsFieldControl =
  | "toggle"
  | "range"
  | "color"
  | "themeAwareColor"
  | "select"
  | "radio"
  | "textInput"
  | "dualRange"
  | "heading"
  | "widget";
export type SettingsFieldValue = boolean | number | string | null;
export type SettingsFieldOption = {
  value: string | number;
  label: string;
  /** 可选：以 i18n key 提供标签，渲染时按当前语言解析 */
  labelKey?: string;
  hint?: string;
};
export type SettingsFieldModel = Record<string, unknown>;
export type SettingsFieldSchema = {
  key: string;
  control: SettingsFieldControl;
  /** control 为 "widget" 时在控件注册表（widgets.ts）中查找的自定义控件 id */
  widget?: string;
  /** 统一设置服务路径（domain.field.sub）；schema 驱动的新页面必填 */
  path?: string;
  /** 字段行布局：row 默认左右布局，stack 整行/上下布局（如主题选择器） */
  layout?: "row" | "stack";
  /** 不显示字段标签（由区块标题承担标签） */
  hideLabel?: boolean;
  labelKey?: string;
  /** 完整 i18n key（混合前缀页面使用），优先于 i18nPrefix + labelKey */
  labelI18nKey?: string;
  labelPrefixKey?: string;
  descriptionKey?: string;
  /** 完整说明 i18n key，优先于 i18nPrefix + descriptionKey */
  descriptionI18nKey?: string;
  min?: number;
  max?: number;
  step?: number;
  debugMin?: number;
  debugMax?: number;
  debugStep?: number;
  fallback?: number | string | boolean;
  options?: SettingsFieldOption[];
  optionsKey?: string;
  dualToKey?: string;
  /** dualRange 第二个值对应的统一设置服务路径 */
  dualToPath?: string;
  /** select 选项值类型（number 时把字符串值转为数字，无法转换时保持原值） */
  valueType?: "string" | "number";
  sourceKey?: string;
  visibleWhen?: (model: SettingsFieldModel) => boolean;
  disabledWhen?: (model: SettingsFieldModel) => boolean;
  onChange?: (
    value: SettingsFieldValue,
    model: SettingsFieldModel,
    emit: (key: string, value: SettingsFieldValue | undefined) => void,
  ) => void;
};
export type SettingsGroupSchema = {
  fields: readonly SettingsFieldSchema[];
  titleKey: string;
  icon?: IconName;
};
export function getPathValue(model: SettingsFieldModel, path: string): unknown {
  let current: unknown = model;
  for (const segment of path.split(".")) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}
export function labelBaseKey(field: SettingsFieldSchema): string {
  return (field.labelKey ?? field.key).split(".").pop() ?? field.key;
}
