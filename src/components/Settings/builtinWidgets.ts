import ThemePickerWidget from "./widgets/ThemePickerWidget.vue";
import ToneSourceWidget from "./widgets/ToneSourceWidget.vue";
import { InputNote } from "@/components/InputNote";
import { registerSettingsWidget } from "./widgets";

/**
 * 内置设置控件注册（阶段 1 底座）。
 * 仅注册现有可复用的独立组件；其它复杂面板在页面迁移阶段接入。
 * 通过 main.ts 一次性加载，避免 schema 模块反向依赖具体组件。
 */
export function registerBuiltinSettingsWidgets(): void {
  registerSettingsWidget("themePicker", ThemePickerWidget);
  registerSettingsWidget("toneSource", ToneSourceWidget);
  registerSettingsWidget("noteInput", InputNote);
}
