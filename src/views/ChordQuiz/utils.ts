import { NOTE_NAMES } from "@/helpers";
import type { KeyboardRange } from "@/types";

export interface RangeMidi {
  from: number;
  to: number;
  fromName: string;
  toName: string;
}

/** 与 QuestionDisplay 里的 KEYBOARD_RANGES 保持一致，另给出 midi 边界 */
export const RANGE_MIDI: Record<KeyboardRange, RangeMidi> = {
  narrow: { from: 60, to: 72, fromName: "C4", toName: "C5" },
  medium: { from: 48, to: 72, fromName: "C3", toName: "C5" },
  wide: { from: 48, to: 83, fromName: "C3", toName: "B5" },
};

export const PITCH_CLASS_ORDER = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
] as const;

export function pcName(pc: number): string {
  return NOTE_NAMES[((pc % 12) + 12) % 12] ?? "C";
}

export function midiToPc(midi: number): number {
  return ((midi % 12) + 12) % 12;
}

/** 在给定音域内为某个音级挑一个可点击的 midi */
export function midiForPitchClass(pc: number, range: KeyboardRange): number {
  const { from, to } = RANGE_MIDI[range];
  for (let midi = from; midi <= to; midi++) {
    if (midiToPc(midi) === pc) return midi;
  }
  return from;
}

export function pcListNames(pcs: readonly number[]): string[] {
  return pcs.map(pcName);
}
