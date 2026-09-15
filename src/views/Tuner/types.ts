export interface PitchResult {
  freq: number;
  clarity: number;
}
export interface PitchReading {
  freq: number;
  midi: number;
  clarity: number;
}
export type TunerStatus = "idle" | "starting" | "listening" | "error";
export const A4_MIN = 430;
export const A4_MAX = 450;
export const A4_DEFAULT = 440;
export const A4_PRESETS = [432, 440, 442] as const;
