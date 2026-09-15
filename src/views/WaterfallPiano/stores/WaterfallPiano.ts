import { defineStore } from "pinia";
import { ref, watch } from "vue";
import { loadFromStorage, saveToStorage } from "@/helpers/storage";
import { debounce } from "@/helpers/debounce";
import { deepClone } from "@/helpers/object";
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
function loadSettings(): WaterfallPianoSettings {
  const versionKey = `${STORAGE_KEY}__version`;
  const storedVersion = loadFromStorage<number>({
    key: versionKey,
    defaultValue: 0,
  });
  if (storedVersion !== SETTINGS_VERSION) {
    saveToStorage(versionKey, SETTINGS_VERSION);
    return deepClone(defaultWaterfallSettings);
  }
  const stored = loadFromStorage<Partial<WaterfallPianoSettings>>({
    key: STORAGE_KEY,
    defaultValue: {},
  });
  if (Object.keys(stored).length > 0) {
    const background: BackgroundConfig = {
      ...defaultWaterfallSettings.background,
      ...stored.background,
      galaxy: {
        ...defaultWaterfallSettings.background.galaxy,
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
      particles: mergeSection(
        defaultWaterfallSettings.particles,
        stored.particles,
      ),
      background,
      keyboard: mergeSection(
        defaultWaterfallSettings.keyboard,
        stored.keyboard,
      ),
      midiFile: mergeSection(
        defaultWaterfallSettings.midiFile,
        stored.midiFile,
      ),
      aura: mergeSection(defaultWaterfallSettings.aura, stored.aura),
      effects: mergeSection(defaultWaterfallSettings.effects, stored.effects),
    };
  }
  return deepClone(defaultWaterfallSettings);
}
export const useWaterfallPianoStore = defineStore("WaterfallPiano", () => {
  const settings = ref<WaterfallPianoSettings>(loadSettings());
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
  const debouncedSave = debounce((...args: unknown[]) => {
    saveToStorage(STORAGE_KEY, args[0] as WaterfallPianoSettings);
  }, 300) as (s: WaterfallPianoSettings) => void;
  watch(settings, (s) => debouncedSave(s), { deep: true });
  return {
    settings,
    recordedNotes,
    currentMidiFileName,
    resetSettings,
    resetGroup,
    updateSetting,
  };
});
