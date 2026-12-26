import ThemePickerWidget from "./widgets/ThemePickerWidget.vue";
import ToneSourceWidget from "./widgets/ToneSourceWidget.vue";
import NoteInputWidget from "./widgets/NoteInputWidget.vue";
import ChordDisabledListWidget from "./widgets/ChordDisabledListWidget.vue";
import ChordAliasListWidget from "./widgets/ChordAliasListWidget.vue";
import BackupRestoreWidget from "./widgets/BackupRestoreWidget.vue";
import CacheManagementWidget from "./widgets/CacheManagementWidget.vue";
import VstPluginWidget from "./widgets/VstPluginWidget.vue";
import MidiInputFilterWidget from "./widgets/MidiInputFilterWidget.vue";
import BackgroundImageWidget from "./widgets/BackgroundImageWidget.vue";
import { registerSettingsWidget } from "./widgets";

/**
 * 内置设置控件注册。
 * 页面 schema 只声明 widget id，控件实现通过注册表接入；
 * 由 main.ts 与 SettingsPage 渲染器在首次使用时确保已注册。
 */
export function registerBuiltinSettingsWidgets(): void {
  registerSettingsWidget("themePicker", ThemePickerWidget);
  registerSettingsWidget("toneSource", ToneSourceWidget);
  registerSettingsWidget("noteInput", NoteInputWidget);
  registerSettingsWidget("chordDisabledList", ChordDisabledListWidget);
  registerSettingsWidget("chordAliasList", ChordAliasListWidget);
  registerSettingsWidget("backupRestore", BackupRestoreWidget);
  registerSettingsWidget("cacheManagement", CacheManagementWidget);
  registerSettingsWidget("vstPlugin", VstPluginWidget);
  registerSettingsWidget("midiInputFilter", MidiInputFilterWidget);
  registerSettingsWidget("backgroundImage", BackgroundImageWidget);
}
