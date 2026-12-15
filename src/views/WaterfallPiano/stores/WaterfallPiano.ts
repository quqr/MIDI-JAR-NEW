import { defineStore } from "pinia";
import { ref, watch } from "vue";
import { loadFromStorage, removeFromStorage } from "@/helpers/storage";
import { createPersisted } from "@/helpers/persist";
import { deepClone, isObject } from "@/helpers/object";
import {
  defaultWaterfallSettings,
  STORAGE_KEY,
  SETTINGS_VERSION,
} from "../constants";
import type {
  WaterfallPianoSettings,
  RecordedNote,
  FluidAdvancedParams,
  BackgroundConfig,
} from "../types";
function mergeSection<T extends object>(
  defaults: T,
  stored: Partial<T> | undefined,
): T {
  if (!stored) return deepClone(defaults);
  return { ...deepClone(defaults), ...stored };
}
function migrateFluidParams(
  raw: Record<string, unknown> | undefined,
): FluidAdvancedParams {
  const result: FluidAdvancedParams = {};
  if (!raw) return deepClone(defaultWaterfallSettings.background.fluidParams);
  for (const k of [
    "splatRadius",
    "trailLength",
    "flowPersistence",
    "bloomIntensity",
    "splatColorHue",
  ] as const) {
    if (raw[k] !== undefined) (result as Record<string, unknown>)[k] = raw[k];
  }
  if (raw.bloom !== undefined) result.bloom = raw.bloom as boolean;
  if (raw.hitExplosion !== undefined)
    result.hitExplosion = raw.hitExplosion as boolean;
  if (raw.blockCoverage !== undefined)
    result.blockCoverage = raw.blockCoverage as boolean;
  for (const k of [
    "fluidSplatPerturbation",
    "hitExplosionPerturbation",
    "blockCoveragePerturbation",
    "sustainedSplatPerturbation",
  ] as const) {
    if (raw[k] !== undefined) (result as Record<string, unknown>)[k] = raw[k];
  }
  if (raw.SPLAT_RADIUS !== undefined && result.splatRadius === undefined) {
    let v = raw.SPLAT_RADIUS as number;
    if (v > 10) v = v / 100;
    if (v > 0.01) v = v / 100;
    result.splatRadius = Math.max(0.0001, Math.min(0.01, v));
  }
  if (
    raw.DENSITY_DISSIPATION !== undefined &&
    result.trailLength === undefined
  ) {
    result.trailLength = 1 - (raw.DENSITY_DISSIPATION as number) / 4;
  }
  if (
    raw.VELOCITY_DISSIPATION !== undefined &&
    result.flowPersistence === undefined
  ) {
    result.flowPersistence = 1 - (raw.VELOCITY_DISSIPATION as number) / 4;
  }
  if (raw.BLOOM !== undefined && result.bloom === undefined)
    result.bloom = raw.BLOOM as boolean;
  if (raw.BLOOM_INTENSITY !== undefined && result.bloomIntensity === undefined)
    result.bloomIntensity = raw.BLOOM_INTENSITY as number;
  if (raw.HIT_EXPLOSION !== undefined && result.hitExplosion === undefined)
    result.hitExplosion = raw.HIT_EXPLOSION as boolean;
  if (raw.BLOCK_COVERAGE !== undefined && result.blockCoverage === undefined)
    result.blockCoverage = raw.BLOCK_COVERAGE as boolean;
  if (raw.SPLAT_COLOR_HUE !== undefined && result.splatColorHue === undefined)
    result.splatColorHue = raw.SPLAT_COLOR_HUE as number;
  return {
    ...deepClone(defaultWaterfallSettings.background.fluidParams),
    ...result,
  };
}
function buildSettings(
  defaults: WaterfallPianoSettings,
  data: unknown,
): WaterfallPianoSettings {
  if (!isObject(data) || Object.keys(data).length === 0) {
    return deepClone(defaults);
  }
  const stored = data as Partial<WaterfallPianoSettings>;
  const background: BackgroundConfig = {
    ...defaults.background,
    ...stored.background,
    galaxy: {
      ...defaults.background.galaxy,
      ...stored.background?.galaxy,
    },
    fluidParams: migrateFluidParams(
      stored.background?.fluidParams as Record<string, unknown> | undefined,
    ),
  };
  const legacyBg = background as unknown as Record<string, unknown>;
  delete legacyBg.type;
  delete legacyBg.fluidAdvanced;
  delete legacyBg.fluidResolution;
  return {
    particles: mergeSection(defaults.particles, stored.particles),
    background,
    keyboard: mergeSection(defaults.keyboard, stored.keyboard),
    midiFile: mergeSection(defaults.midiFile, stored.midiFile),
    aura: mergeSection(defaults.aura, stored.aura),
    effects: mergeSection(defaults.effects, stored.effects),
  };
}
const VERSION_KEY = `${STORAGE_KEY}__version`;
const persistedSettings = createPersisted<WaterfallPianoSettings>({
  key: STORAGE_KEY,
  version: SETTINGS_VERSION,
  defaults: () => deepClone(defaultWaterfallSettings),
  // 旧格式：裸设置对象 + 同目录的 `__version` 兄弟键记录版本
  readLegacy: (raw) => ({
    data: raw,
    version: loadFromStorage<number>({ key: VERSION_KEY, defaultValue: 0 }),
  }),
  // 没有迁移链：旧实现遇到版本不符就是整份重置，保持一致
  merge: buildSettings,
});
/**
 * 清掉旧版留下的 `__version` 兄弟键——但必须等新信封真的落盘之后。
 * 否则会出现数据丢失：旧数据（v6）还在、兄弟键被提前删掉，
 * 下次启动按「裸对象 + 版本 0」读取，判定版本不符 → 整份重置。
 */
function dropLegacyVersionKey(): void {
  if (
    loadFromStorage<number | null>({ key: VERSION_KEY, defaultValue: null }) ===
    null
  ) {
    return;
  }
  const text = localStorage.getItem(STORAGE_KEY);
  if (!text) return;
  try {
    const parsed = JSON.parse(text) as unknown;
    if (isObject(parsed) && typeof parsed.v === "number") {
      removeFromStorage(VERSION_KEY);
    }
  } catch {
    // 旧数据不是合法 JSON，保留版本键，交给加载路径判定
  }
}
export const useWaterfallPianoStore = defineStore("WaterfallPiano", () => {
  const settings = ref<WaterfallPianoSettings>(persistedSettings.load().value);
  dropLegacyVersionKey();
  const recordedNotes = ref<RecordedNote[]>([]);
  const currentMidiFileName = ref<string>("");
  function resetSettings() {
    settings.value = deepClone(defaultWaterfallSettings);
  }
  function resetGroup<K extends keyof WaterfallPianoSettings>(group: K) {
    settings.value[group] = deepClone(defaultWaterfallSettings[group]);
  }
  function updateSetting<K extends keyof WaterfallPianoSettings>(
    section: K,
    key: keyof WaterfallPianoSettings[K],
    value: unknown,
  ) {
    (settings.value[section] as Record<string, unknown>)[key as string] = value;
  }
  watch(settings, (s) => persistedSettings.save(s), { deep: true });
  return {
    settings,
    recordedNotes,
    currentMidiFileName,
    resetSettings,
    resetGroup,
    updateSetting,
  };
});
