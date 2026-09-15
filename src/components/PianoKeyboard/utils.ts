import type { KeyboardConfig, KeyLabel } from "@/views/WaterfallPiano/types";
import type { KeyboardSettings } from "@/types/settings";
import { getThemeColors } from "@/views/WaterfallPiano/config/pianoThemes";
const PITCH_CLASS_NAMES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
];
export function midiToPitchClass(midi: number): string {
  return PITCH_CLASS_NAMES[((midi % 12) + 12) % 12];
}
const BASE_PITCH_CLASS: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};
export function pitchClassOf(name: string): number | null {
  const m = /^([A-G])([#b]*)$/.exec(name);
  if (!m) return null;
  const base = BASE_PITCH_CLASS[m[1]];
  if (base === undefined) return null;
  let pc = base;
  for (const c of m[2]) {
    pc += c === "#" ? 1 : -1;
  }
  return ((pc % 12) + 12) % 12;
}
export function chordNotesToMidi(
  notes: string[],
  from: number,
  to: number,
  hintMidi?: number[],
): number[] {
  if (!notes.length) return [];
  const result: number[] = [];
  for (const note of notes) {
    const pc = pitchClassOf(note);
    if (pc === null) continue;
    const hinted = hintMidi?.find(
      (m) => ((m % 12) + 12) % 12 === pc && m >= from && m <= to,
    );
    if (hinted !== undefined) {
      result.push(hinted);
      continue;
    }
    for (let m = from; m <= to; m++) {
      if (((m % 12) + 12) % 12 === pc) {
        result.push(m);
        break;
      }
    }
  }
  return result;
}
export function getCanvasDpr(): number {
  return Math.min(window.devicePixelRatio || 1, 2);
}
export function toKeyboardConfig(kb: KeyboardSettings): KeyboardConfig {
  const theme = kb.skin;
  const themeColors = getThemeColors(theme);
  const whiteKeyColor =
    kb.colors.white ?? themeColors?.whiteKeyColor ?? "#FBF8F3";
  const blackKeyColor =
    kb.colors.black ?? themeColors?.blackKeyColor ?? "#2B2020";
  const pressedKeyColor =
    kb.colors.played ?? themeColors?.pressedKeyColor ?? "#FF5C5C";
  const keyBorderColor = themeColors?.keyBorderColor ?? "#EBE0D6";
  const separatorColor = themeColors?.separatorColor ?? "#FFC4B0";
  return {
    visible: true,
    range: "custom",
    customFrom: kb.from,
    customTo: kb.to,
    keyLabel: kb.keyName as KeyLabel,
    theme,
    showNoteNames: kb.label !== "none",
    whiteKeyColor,
    blackKeyColor,
    pressedKeyColor,
    keyCornerRadius: Math.max(0, kb.sizes.radius),
    blackKeyHeightRatio: 0.62,
    heightRatio: 0.3,
    keyBorderWidth: 1,
    keyBorderColor,
    separatorEnabled: true,
    separatorColor,
    separatorThickness: 2,
    defaultVelocity: 90,
  };
}
