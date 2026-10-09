import type { KeyboardConfig } from "../types";
import { noteNameToMidi } from "@/helpers/note";
import {
  midiToNoteName,
  midiToPitchClass,
  NARROW_BREAKPOINT,
  KEYBOARD_RANGES,
  NARROW_RANGE,
} from "../constants";
const BLACK_KEY_CLASSES = new Set([1, 3, 6, 8, 10]);
const BLACK_KEY_WIDTH_RATIO = 0.6;
const BLACK_KEY_HEIGHT_RATIO = 0.62;
export function isBlackKey(midi: number): boolean {
  return BLACK_KEY_CLASSES.has(((midi % 12) + 12) % 12);
}
export function isWhiteKey(midi: number): boolean {
  return !isBlackKey(midi);
}
export interface KeyboardLayout {
  whiteKeys: number[];
  whiteKeyWidth: number;
  blackKeyWidth: number;
  height: number;
  blackKeyHeight: number;
  from: number;
  to: number;
}
export class KeyboardLayoutCalculator {
  static calculateLayout(
    width: number,
    height: number,
    from: number,
    to: number,
    blackKeyHeightRatio: number = BLACK_KEY_HEIGHT_RATIO,
  ): KeyboardLayout {
    const whiteKeys: number[] = [];
    for (let m = from; m <= to; m++) {
      if (isWhiteKey(m)) {
        whiteKeys.push(m);
      }
    }
    const count = Math.max(1, whiteKeys.length);
    const whiteKeyWidth = width / count;
    const blackKeyWidth = whiteKeyWidth * BLACK_KEY_WIDTH_RATIO;
    const clampedRatio = Math.max(0.3, Math.min(0.8, blackKeyHeightRatio));
    const blackKeyHeight = height * clampedRatio;
    return {
      whiteKeys,
      whiteKeyWidth,
      blackKeyWidth,
      height,
      blackKeyHeight,
      from,
      to,
    };
  }
  static buildMidiToIndex(from: number, to: number): Map<number, number> {
    const map = new Map<number, number>();
    let whiteIdx = 0;
    for (let m = from; m <= to; m++) {
      if (isWhiteKey(m)) {
        map.set(m, whiteIdx);
        whiteIdx++;
      }
    }
    return map;
  }
  static midiToX(
    midi: number,
    layout: KeyboardLayout,
    midiToIndex: Map<number, number>,
  ): number {
    if (isWhiteKey(midi)) {
      const idx = midiToIndex.get(midi);
      if (idx === undefined) return 0;
      return (idx + 0.5) * layout.whiteKeyWidth;
    }
    const aboveWhite = midi + 1;
    const idx = midiToIndex.get(aboveWhite);
    if (idx === undefined || idx <= 0) return 0;
    return idx * layout.whiteKeyWidth;
  }
  static xToMidi(x: number, layout: KeyboardLayout, y?: number): number | null {
    if (layout.whiteKeys.length === 0) return null;
    const wkw = layout.whiteKeyWidth;
    let wi = Math.floor(x / wkw);
    wi = Math.max(0, Math.min(layout.whiteKeys.length - 1, wi));
    const whiteMidi = layout.whiteKeys[wi];
    const halfBlack = layout.blackKeyWidth / 2;
    const yProvided = y !== undefined;
    const yInBlackZone = !yProvided || y <= layout.blackKeyHeight;
    if (yInBlackZone) {
      const rightBoundary = (wi + 1) * wkw;
      if (
        isBlackKey(whiteMidi + 1) &&
        whiteMidi + 1 <= layout.to &&
        Math.abs(x - rightBoundary) <= halfBlack
      ) {
        return whiteMidi + 1;
      }
      const leftBoundary = wi * wkw;
      if (
        isBlackKey(whiteMidi - 1) &&
        whiteMidi - 1 >= layout.from &&
        Math.abs(x - leftBoundary) <= halfBlack
      ) {
        return whiteMidi - 1;
      }
    }
    return whiteMidi;
  }
  static labelFor(
    midi: number,
    mode: KeyboardConfig["keyLabel"],
  ): string | null {
    if (mode === "none") return null;
    if (mode === "note") return midiToNoteName(midi);
    if (mode === "pitchClass") return midiToPitchClass(midi);
    if (mode === "octave") {
      return midi % 12 === 0 ? midiToNoteName(midi) : null;
    }
    return null;
  }
  static rangeFromConfig(config: KeyboardConfig): { from: number; to: number } {
    if (config.range === "custom") {
      return {
        from: noteNameToMidi(config.customFrom || "A0") ?? 60,
        to: noteNameToMidi(config.customTo || "C8") ?? 60,
      };
    }
    const r = KEYBOARD_RANGES[config.range];
    return { from: r.from, to: r.to };
  }
  static rangeForWidth(
    width: number,
    config: KeyboardConfig,
  ): { from: number; to: number } {
    if (config.range === "custom") {
      return KeyboardLayoutCalculator.rangeFromConfig(config);
    }
    if (width < NARROW_BREAKPOINT) {
      return { from: NARROW_RANGE.from, to: NARROW_RANGE.to };
    }
    return KeyboardLayoutCalculator.rangeFromConfig(config);
  }
  static readonly BLACK_KEY_WIDTH_RATIO = BLACK_KEY_WIDTH_RATIO;
  static readonly BLACK_KEY_HEIGHT_RATIO = BLACK_KEY_HEIGHT_RATIO;
}
