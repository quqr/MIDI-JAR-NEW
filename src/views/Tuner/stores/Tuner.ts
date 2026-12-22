import { ref, watch } from "vue";
import { defineStore } from "pinia";
import { A4_DEFAULT } from "../types";
import { clampA4 } from "../utils/pitchMath";
export const TUNER_STORAGE_KEY = "tuner-settings";
export const TUNER_SETTINGS_VERSION = 1;
function loadA4(): number {
  try {
    const raw = localStorage.getItem(TUNER_STORAGE_KEY);
    if (!raw) return A4_DEFAULT;
    const parsed = JSON.parse(raw) as {
      version?: number;
      a4Frequency?: unknown;
    };
    if (parsed.version !== TUNER_SETTINGS_VERSION) return A4_DEFAULT;
    return clampA4(Number(parsed.a4Frequency));
  } catch {
    return A4_DEFAULT;
  }
}
export const useTunerStore = defineStore("tuner", () => {
  const a4Frequency = ref<number>(loadA4());
  watch(a4Frequency, (value) => {
    try {
      localStorage.setItem(
        TUNER_STORAGE_KEY,
        JSON.stringify({ version: TUNER_SETTINGS_VERSION, a4Frequency: value }),
      );
    } catch {
      // 忽略持久化失败（隐私模式 / 配额不足）
    }
  });
  return { a4Frequency };
});
