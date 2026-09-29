import { ref, watch } from "vue";
import { defineStore } from "pinia";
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
  const timeSignature = (source.timeSignature ?? {}) as Record<
    string,
    unknown
  >;
  const denominator = DENOMINATORS.find((d) => d === timeSignature.denominator);
  const numerator =
    typeof timeSignature.numerator === "number" &&
    Number.isFinite(timeSignature.numerator)
      ? clamp(
          Math.round(timeSignature.numerator),
          NUMERATOR_MIN,
          NUMERATOR_MAX,
        )
      : DEFAULT_PARAMS.timeSignature.numerator;
  const subdivision = SUBDIVISIONS.find((s) => s === source.subdivision);
  const accents = Array.isArray(source.accents)
    ? normalizeAccents(source.accents as AccentLevel[], numerator)
    : [...DEFAULT_PARAMS.accents];
  const countInBars =
    typeof source.countInBars === "number" && Number.isFinite(source.countInBars)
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
function loadParams(): MetronomeParams {
  try {
    const raw = localStorage.getItem(METRONOME_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PARAMS };
    const parsed = JSON.parse(raw) as { version?: number; params?: unknown };
    if (parsed.version !== METRONOME_SETTINGS_VERSION) {
      return { ...DEFAULT_PARAMS };
    }
    return sanitizeParams(parsed.params);
  } catch {
    return { ...DEFAULT_PARAMS };
  }
}
export const useMetronomeStore = defineStore("metronome", () => {
  const params = ref<MetronomeParams>(loadParams());
  watch(
    params,
    (value) => {
      try {
        localStorage.setItem(
          METRONOME_STORAGE_KEY,
          JSON.stringify({
            version: METRONOME_SETTINGS_VERSION,
            params: value,
          }),
        );
      } catch {
        // 忽略持久化失败（隐私模式 / 配额不足）
      }
    },
    { deep: true },
  );
  return { params };
});
