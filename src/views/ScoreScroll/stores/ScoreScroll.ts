import { defineStore } from "pinia";
import { ref, watch } from "vue";
import { createPersisted } from "@/helpers/persist";
import { deepClone, isObject } from "@/helpers/object";
import {
  BACKGROUND_STYLES,
  DEFAULT_CUSTOM_BACKGROUND,
  defaultScoreScrollSettings,
  STORAGE_KEY,
  SETTINGS_VERSION,
} from "../constants";
import type { ScoreScrollSettings } from "../types";
function isHexColor(v: unknown): v is string {
  return (
    typeof v === "string" &&
    /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v)
  );
}
function mergeSection<T extends object>(
  defaults: T,
  stored: Partial<T> | undefined,
): T {
  if (!stored) return deepClone(defaults);
  return { ...deepClone(defaults), ...stored };
}
function buildSettings(
  defaults: ScoreScrollSettings,
  data: unknown,
): ScoreScrollSettings {
  const raw = isObject(data)
    ? (data as Partial<ScoreScrollSettings>)
    : undefined;
  const appearance = mergeSection(defaults.appearance, raw?.appearance);
  if (!BACKGROUND_STYLES.some((b) => b.value === appearance.background)) {
    appearance.background =
      (appearance as { background?: string }).background === "black"
        ? "custom"
        : defaults.appearance.background;
    if (appearance.background === "custom") {
      appearance.customColor = DEFAULT_CUSTOM_BACKGROUND;
    }
  }
  if (!isHexColor(appearance.customColor)) {
    appearance.customColor = defaults.appearance.customColor;
  }
  const display = mergeSection(defaults.display, raw?.display);
  stripLegacyKeys(display);
  return {
    display,
    appearance,
  };
}
const persistedSettings = createPersisted<ScoreScrollSettings>({
  key: STORAGE_KEY,
  version: SETTINGS_VERSION,
  defaults: () => deepClone(defaultScoreScrollSettings),
  // 旧格式：{ version, settings }
  readLegacy: (raw) => {
    if (!isObject(raw)) return null;
    const legacy = raw as { version?: unknown; settings?: unknown };
    const storedVersion =
      typeof legacy.version === "number" ? legacy.version : SETTINGS_VERSION;
    return {
      data: legacy.settings,
      // 旧实现从不校验版本号，比当前版本旧的数据也要照常接受（只有更高版本才回落）
      version: Math.max(storedVersion, SETTINGS_VERSION),
    };
  },
  merge: buildSettings,
});
/** 死设定清理：丢弃历史版本存储中的已删除字段（如 snapPosition） */
function stripLegacyKeys(display: ScoreScrollSettings["display"]): void {
  delete (display as { snapPosition?: number }).snapPosition;
}
export const useScoreScrollStore = defineStore("scoreScroll", () => {
  const settings = ref<ScoreScrollSettings>(persistedSettings.load().value);
  watch(settings, (value) => persistedSettings.save(value), { deep: true });
  function updateDisplay<K extends keyof ScoreScrollSettings["display"]>(
    key: K,
    value: ScoreScrollSettings["display"][K],
  ): void {
    settings.value.display[key] = value;
  }
  function updateAppearance<K extends keyof ScoreScrollSettings["appearance"]>(
    key: K,
    value: ScoreScrollSettings["appearance"][K],
  ): void {
    settings.value.appearance[key] = value;
  }
  function resetSettings(): void {
    settings.value = deepClone(defaultScoreScrollSettings);
  }
  return {
    settings,
    updateDisplay,
    updateAppearance,
    resetSettings,
  };
});
