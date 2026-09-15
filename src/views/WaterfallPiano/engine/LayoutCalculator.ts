import type { WaterfallPianoSettings } from "../types";
const DEFAULT_KEYBOARD_HEIGHT_RATIO = 0.3;
const MIN_KEYBOARD_HEIGHT = 80;
const MAX_DPR = 2;
export interface WaterfallLayout {
  width: number;
  height: number;
  keyboardHeight: number;
  waterfallHeight: number;
  dpr: number;
}
export function calculateLayout(
  settings: WaterfallPianoSettings | null,
  width: number,
  height: number,
): WaterfallLayout {
  const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  const kbRatio =
    settings?.keyboard.heightRatio ?? DEFAULT_KEYBOARD_HEIGHT_RATIO;
  const keyboardHeight = Math.max(
    MIN_KEYBOARD_HEIGHT,
    Math.floor(height * kbRatio),
  );
  const waterfallHeight = height - keyboardHeight;
  return {
    width,
    height,
    keyboardHeight,
    waterfallHeight,
    dpr,
  };
}
