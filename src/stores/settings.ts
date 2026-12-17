import { defineStore } from "pinia";
import { ref, watch, computed } from "vue";
import { Settings, defaultSettings } from "@/types";
import { setValueByPath, mergeDeep } from "@/helpers/object";
import { createPersisted } from "@/helpers/persist";
import { isObject } from "@/helpers/object";
import { createLogger } from "@/utils/logger";

const logger = createLogger("Settings");
const STORAGE_KEY = "midi-jar-settings";

/**
 * 设置 schema 版本。
 * v1 = 无版本号的历史格式（裸对象），迁移内容见下方 migrations[1]。
 */
const SETTINGS_VERSION = 2;

const persistedSettings = createPersisted<Settings>({
  key: STORAGE_KEY,
  version: SETTINGS_VERSION,
  defaults: () => structuredClone(defaultSettings),
  migrations: {
    // v1 → v2：把历史遗留值修正在迁移里，而不是每次加载都重跑一遍 if
    1: (data) => {
      if (!isObject(data)) return data;
      const general = data.general;
      if (isObject(general) && general.language === "zh-CN") {
        general.language = "zh";
      }
      const cursor = data.cursor;
      if (isObject(cursor) && "transitionDuration" in cursor) {
        delete cursor.transitionDuration;
      }
      return data;
    },
  },
});

export const useSettingsStore = defineStore("settings", () => {
  const loaded = persistedSettings.load();
  const settings = ref<Settings>(loaded.value);
  const inited = ref(false);
  if (loaded.source === "empty") {
    // 首次使用先落一份默认值，保证外部（如 i18n 启动时直接读 localStorage）有据可依
    persistedSettings.save(settings.value);
    persistedSettings.flush();
  }
  if (loaded.source === "reset") {
    logger.warn("设置无法迁移，已回落默认值");
  }
  function updateSetting(key: string, value: unknown): Promise<void> {
    setValueByPath(
      settings.value as unknown as Record<string, unknown>,
      key,
      value,
    );
    return Promise.resolve();
  }
  function updateSettings(value: Settings): Promise<void> {
    settings.value = mergeDeep(defaultSettings, value) as Settings;
    return Promise.resolve();
  }
  function resetSetting(key: keyof Settings): Promise<void> {
    settings.value = {
      ...settings.value,
      [key]: structuredClone(defaultSettings[key]),
    };
    return Promise.resolve();
  }
  function resetSettings(): Promise<void> {
    settings.value = structuredClone(defaultSettings);
    return Promise.resolve();
  }
  function addChordDisplayModule(id: string): void {
    settings.value.chordDisplay.push({
      ...defaultSettings.chordDisplay[0],
      id,
    });
  }
  function removeChordDisplayModule(id: string): void {
    settings.value.chordDisplay = settings.value.chordDisplay.filter(
      (module) => module.id !== id,
    );
  }
  inited.value = true;
  watch(settings, (newSettings) => persistedSettings.save(newSettings), {
    deep: true,
  });
  const chordDisplayModules = computed(() => settings.value.chordDisplay);
  return {
    settings,
    inited,
    updateSetting,
    updateSettings,
    resetSetting,
    resetSettings,
    addChordDisplayModule,
    removeChordDisplayModule,
    chordDisplayModules,
  };
});
