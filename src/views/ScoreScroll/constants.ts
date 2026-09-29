import type { ScoreScrollSettings } from "./types";
export const STORAGE_KEY = "midi-jar-score-scroll-settings";
export const SETTINGS_VERSION = 1;
export const DISPLAY_PARAM_RANGE = { min: 0, max: 100, step: 1 } as const;
export const EFFECT_PARAM_RANGE = { min: 0, max: 500, step: 1 } as const;
export const BACKGROUND_STYLES = [
  { value: "theme", label: "scoreScroll.appearance.backgroundTheme" },
  { value: "paper", label: "scoreScroll.appearance.backgroundPaper" },
  { value: "custom", label: "scoreScroll.appearance.backgroundCustom" },
] as const;
export const DEFAULT_CUSTOM_BACKGROUND = "#000000";
export const PLAYBACK_TAIL_SEC = 2;
export const DEFAULT_GLOW_COLOR = "#3b82f6";
export const defaultScoreScrollSettings: ScoreScrollSettings = {
  display: {
    scanlinePosition: 50,
    showScanline: true,
    flyInDistance: 50,
    flyInScatter: 50,
    flyInDelay: 50,
    flyInDuration: 50,
    showFlyOut: true,
    flyOutDistance: 50,
    flyOutScatter: 50,
    flyOutDelay: 50,
    flyOutDuration: 50,
    glowRange: 50,
    glowIntensity: 50,
    showFlyIn: true,
    showGlow: true,
    glowFullBand: false,
    tintColor: DEFAULT_GLOW_COLOR,
  },
  appearance: {
    background: "theme",
    customColor: DEFAULT_CUSTOM_BACKGROUND,
  },
};
