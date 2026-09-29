import { defineStore } from "pinia";
import { ref, watch } from "vue";
import { loadFromStorage, saveToStorage } from "@/helpers/storage";
import { debounce } from "@/helpers/debounce";
import { deepClone } from "@/helpers/object";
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
function loadSettings(): ScoreScrollSettings {
  const stored = loadFromStorage<{
    version?: number;
    settings?: Partial<ScoreScrollSettings>;
  }>({ key: STORAGE_KEY, defaultValue: {} });
  const raw = stored?.settings;
  if (!raw) return deepClone(defaultScoreScrollSettings);
  const appearance = mergeSection(
    defaultScoreScrollSettings.appearance,
    raw.appearance,
  );
  if (!BACKGROUND_STYLES.some((b) => b.value === appearance.background)) {
    appearance.background =
      (appearance as { background?: string }).background === "black"
        ? "custom"
        : defaultScoreScrollSettings.appearance.background;
    if (appearance.background === "custom") {
      appearance.customColor = DEFAULT_CUSTOM_BACKGROUND;
    }
  }
  if (!isHexColor(appearance.customColor)) {
    appearance.customColor = defaultScoreScrollSettings.appearance.customColor;
  }
  const display = mergeSection(defaultScoreScrollSettings.display, raw.display);
  stripLegacyKeys(display);
  return {
    display,
    appearance,
  };
}
/** 死设定清理：丢弃历史版本存储中的已删除字段（如 snapPosition） */
function stripLegacyKeys(display: ScoreScrollSettings["display"]): void {
  delete (display as { snapPosition?: number }).snapPosition;
}
export const useScoreScrollStore = defineStore("scoreScroll", () => {
  const settings = ref<ScoreScrollSettings>(loadSettings());
  const persist = debounce((value: ScoreScrollSettings) => {
    saveToStorage(STORAGE_KEY, { version: SETTINGS_VERSION, settings: value });
  }, 300);
  watch(settings, (value) => persist(value), { deep: true });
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
