import { ref, watch } from "vue";
import { defineStore } from "pinia";
import { createPersisted } from "@/helpers/persist";
import { isObject } from "@/helpers/object";
import {
  BPM_MAX,
  BPM_MIN,
  DEFAULT_PARAMS,
  DENOMINATORS,
  NUMERATOR_MAX,
  NUMERATOR_MIN,
  SUBDIVISIONS,
  normalizeAccents,
  type AccentLevel,
  type MetronomeParams,
  type SubdivisionMode,
} from "../types";
import {
  METRONOME_SETTINGS_VERSION,
  METRONOME_STORAGE_KEY,
} from "../constants";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
function clampVolume(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? clamp(value, 0, 1)
    : fallback;
}
function sanitizeParams(raw: unknown): MetronomeParams {
  const source = (raw ?? {}) as Record<string, unknown>;
  const timeSignature = (source.timeSignature ?? {}) as Record<string, unknown>;
  const denominator = DENOMINATORS.find((d) => d === timeSignature.denominator);
  const numerator =
    typeof timeSignature.numerator === "number" &&
    Number.isFinite(timeSignature.numerator)
      ? clamp(Math.round(timeSignature.numerator), NUMERATOR_MIN, NUMERATOR_MAX)
      : DEFAULT_PARAMS.timeSignature.numerator;
  const subdivision = SUBDIVISIONS.find((s) => s === source.subdivision);
  const accents = Array.isArray(source.accents)
    ? normalizeAccents(source.accents as AccentLevel[], numerator)
    : [...DEFAULT_PARAMS.accents];
  const countInBars =
    typeof source.countInBars === "number" &&
    Number.isFinite(source.countInBars)
      ? (clamp(Math.round(source.countInBars), 0, 2) as 0 | 1 | 2)
      : DEFAULT_PARAMS.countInBars;
  return {
    bpm:
      typeof source.bpm === "number" && Number.isFinite(source.bpm)
        ? clamp(Math.round(source.bpm), BPM_MIN, BPM_MAX)
        : DEFAULT_PARAMS.bpm,
    timeSignature: {
      numerator,
      denominator: denominator ?? DEFAULT_PARAMS.timeSignature.denominator,
    },
    accents,
    subdivision: (subdivision ?? DEFAULT_PARAMS.subdivision) as SubdivisionMode,
    subdivisionVolume: clampVolume(
      source.subdivisionVolume,
      DEFAULT_PARAMS.subdivisionVolume,
    ),
    volume: clampVolume(source.volume, DEFAULT_PARAMS.volume),
    countInBars,
  };
}
const persistedParams = createPersisted<MetronomeParams>({
  key: METRONOME_STORAGE_KEY,
  version: METRONOME_SETTINGS_VERSION,
  defaults: () => structuredClone(DEFAULT_PARAMS),
  // 旧格式：{ version, params }。版本不符时旧实现直接丢弃，这里等价于「没有可用迁移」
  readLegacy: (raw) => {
    if (!isObject(raw)) return null;
    const legacy = raw as { version?: unknown; params?: unknown };
    return {
      data: legacy.params,
      version: typeof legacy.version === "number" ? legacy.version : 1,
    };
  },
  // 任何来源的参数都要过一遍校验，避免脏值（手动改 localStorage / 旧版本越界值）
  merge: (_defaults, data) => sanitizeParams(data),
});
export const useMetronomeStore = defineStore("metronome", () => {
  const params = ref<MetronomeParams>(persistedParams.load().value);
  watch(params, (value) => persistedParams.save(value), { deep: true });
  return { params };
});
