import type { Component } from "vue";
import type { SettingsFieldSchema } from "./schema";

/**
 * 设置自定义控件注册表（阶段 1 基础）。
 *
 * 复杂设置项（主题选择器、调号输入、和弦模块列表、备份/缓存面板等）
 * 仍实现为独立 Vue 组件，但在设置 schema 里只声明 `control: "widget"` 与
 * `widget: "<id>"`，由通用渲染器按 id 取组件，保证位置、搜索条目、重置归属
 * 都在 schema 中声明，而不是各自写整页模板。
 */
export interface SettingsWidgetProps {
  modelValue?: unknown;
  field?: SettingsFieldSchema;
  disabled?: boolean;
}

export type SettingsWidgetId = string;

const registry = new Map<SettingsWidgetId, Component>();

export function registerSettingsWidget(
  id: SettingsWidgetId,
  component: Component,
): void {
  if (!id.trim()) throw new Error("设置控件 id 不能为空");
  registry.set(id, component);
}

export function unregisterSettingsWidget(id: SettingsWidgetId): boolean {
  return registry.delete(id);
}

export function hasSettingsWidget(id: SettingsWidgetId): boolean {
  return registry.has(id);
}

export function getSettingsWidget(
  id: SettingsWidgetId | undefined,
): Component | undefined {
  if (!id) return undefined;
  return registry.get(id);
}

export function listSettingsWidgets(): SettingsWidgetId[] {
  return [...registry.keys()];
}

export function resolveFieldWidget(
  field: SettingsFieldSchema,
): Component | undefined {
  if (field.control !== "widget" || !field.widget) return undefined;
  return getSettingsWidget(field.widget);
}

/** 仅供测试隔离注册表，避免跨用例残留 */
export function resetSettingsWidgetsForTest(): void {
  registry.clear();
}
