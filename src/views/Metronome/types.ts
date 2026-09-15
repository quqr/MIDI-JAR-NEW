export type AccentLevel = "strong" | "medium" | "weak" | "silent";
export type SubdivisionMode = "off" | "eighth" | "sixteenth" | "triplet";
export type MetronomeStatus = "idle" | "starting" | "playing";
export interface TimeSignature {
  numerator: number;
  denominator: 2 | 4 | 8 | 16;
}
export interface MetronomeParams {
  bpm: number;
  timeSignature: TimeSignature;
  accents: AccentLevel[];
  subdivision: SubdivisionMode;
  subdivisionVolume: number;
  volume: number;
  countInBars: 0 | 1 | 2;
}
export interface ClickVoiceConfig {
  wave: OscillatorType;
  freq: number;
  decay: number;
  peak: number;
  noisePeak: number;
  noiseDecay: number;
  pan: number;
}
export type ClickKind = AccentLevel | "subdivision";
export interface MetronomeVisualState {
  running: boolean;
  barIndex: number;
  beatIndex: number;
  subIndex: number;
  beatProgress: number;
  barProgress: number;
  slotStart: number;
  slotSec: number;
  now: number;
  kind: ClickKind;
  silent: boolean;
  countInBar: number;
  countInBeat: number;
}
export const BPM_MIN = 30;
export const BPM_MAX = 300;
export const NUMERATOR_MIN = 1;
export const NUMERATOR_MAX = 12;
export const DENOMINATORS = [2, 4, 8, 16] as const;
export const SUBDIVISIONS: readonly SubdivisionMode[] = [
  "off",
  "eighth",
  "sixteenth",
  "triplet",
];
export const ACCENT_CYCLE: readonly AccentLevel[] = [
  "strong",
  "medium",
  "weak",
  "silent",
];
export const DEFAULT_PARAMS: MetronomeParams = {
  bpm: 120,
  timeSignature: { numerator: 4, denominator: 4 },
  accents: ["strong", "medium", "medium", "medium"],
  subdivision: "off",
  subdivisionVolume: 0.6,
  volume: 0.8,
  countInBars: 0,
};
export function slotsPerBeatOf(mode: SubdivisionMode): 1 | 2 | 3 | 4 {
  switch (mode) {
    case "eighth":
      return 2;
    case "triplet":
      return 3;
    case "sixteenth":
      return 4;
    default:
      return 1;
  }
}
export function normalizeAccents(
  accents: AccentLevel[],
  numerator: number,
): AccentLevel[] {
  const next: AccentLevel[] = [];
  for (let i = 0; i < numerator; i++) {
    const value = accents[i];
    next.push(i === 0 ? "strong" : (value ?? "medium"));
  }
  if (next.length > 0) next[0] = "strong";
  return next;
}
