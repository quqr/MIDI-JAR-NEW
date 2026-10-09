import { A4_MIN, A4_MAX, A4_DEFAULT } from "../types";

// 音名转换统一走 helpers/note.ts 的唯一实现，此处 re-export 保持既有导入路径
import { midiToNoteName } from "@/helpers/note";
export { midiToNoteName };

export function frequencyToMidi(freq: number, a4: number): number {
  if (freq <= 0 || a4 <= 0) return NaN;
  return 69 + 12 * Math.log2(freq / a4);
}
export function midiToFrequency(midi: number, a4: number): number {
  return a4 * Math.pow(2, (midi - 69) / 12);
}
export function centsOff(freq: number, midi: number, a4: number): number {
  if (freq <= 0 || a4 <= 0) return 0;
  return 1200 * Math.log2(freq / midiToFrequency(midi, a4));
}
export interface NearestNote {
  midi: number;
  name: string | null;
  cents: number;
}
export function nearestNote(freq: number, a4: number): NearestNote {
  const midi = Math.round(frequencyToMidi(freq, a4));
  return { midi, name: midiToNoteName(midi), cents: centsOff(freq, midi, a4) };
}
const IN_TUNE_CENTS = 5;
const NEAR_TUNE_CENTS = 10;
export interface TuneQuality {
  exact: boolean;
  near: boolean;
}
export function isInTune(cents: number): TuneQuality {
  const abs = Math.abs(cents);
  return { exact: abs <= IN_TUNE_CENTS, near: abs <= NEAR_TUNE_CENTS };
}
export function clampA4(value: number): number {
  const rounded = Math.round(value);
  if (Number.isNaN(rounded)) return A4_DEFAULT;
  return Math.min(A4_MAX, Math.max(A4_MIN, rounded));
}
