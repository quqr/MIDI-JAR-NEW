export type PianoTheme = "coral" | "indigo" | "midnight";
export interface PianoThemeColors {
  whiteKeyColor: string;
  blackKeyColor: string;
  pressedKeyColor: string;
  pressedLabelColor: string;
  keyBorderColor: string;
  separatorColor: string;
  labelColor: string;
  blackLabelColor: string;
  tonicDotColor: string;
  pressedOverlayAlpha: number;
  whiteGradientLight: number;
  whiteGradientDark: number;
  blackGradientLight: number;
  blackGradientDark: number;
}
export const PIANO_THEMES: Record<PianoTheme, PianoThemeColors> = {
  coral: {
    whiteKeyColor: "#FBF8F3",
    blackKeyColor: "#2B2020",
    pressedKeyColor: "#FF5C5C",
    pressedLabelColor: "#FFFFFF",
    keyBorderColor: "#EBE0D6",
    separatorColor: "#FFC4B0",
    labelColor: "#6A5A52",
    blackLabelColor: "rgba(255, 232, 225, 0.88)",
    tonicDotColor: "#E8A598",
    pressedOverlayAlpha: 1,
    whiteGradientLight: 0.018,
    whiteGradientDark: 0.035,
    blackGradientLight: 0.07,
    blackGradientDark: 0.025,
  },
  indigo: {
    whiteKeyColor: "#F6F8FB",
    blackKeyColor: "#131428",
    pressedKeyColor: "#5B5EF5",
    pressedLabelColor: "#FFFFFF",
    keyBorderColor: "#CFD5E4",
    separatorColor: "#A8B5FD",
    labelColor: "#46506A",
    blackLabelColor: "rgba(225, 232, 255, 0.9)",
    tonicDotColor: "#7C87F6",
    pressedOverlayAlpha: 1,
    whiteGradientLight: 0.018,
    whiteGradientDark: 0.03,
    blackGradientLight: 0.08,
    blackGradientDark: 0.022,
  },
  midnight: {
    whiteKeyColor: "#E9EBF4",
    blackKeyColor: "#08080F",
    pressedKeyColor: "#8B4FE8",
    pressedLabelColor: "#FFFFFF",
    keyBorderColor: "#383A52",
    separatorColor: "#C6C8E4",
    labelColor: "#8A8AAA",
    blackLabelColor: "rgba(218, 224, 255, 0.85)",
    tonicDotColor: "#A88BFA",
    pressedOverlayAlpha: 1,
    whiteGradientLight: 0.022,
    whiteGradientDark: 0.045,
    blackGradientLight: 0.09,
    blackGradientDark: 0.03,
  },
};
export function getThemeColors(
  theme: PianoTheme | undefined,
): PianoThemeColors | null {
  if (!theme) return null;
  return PIANO_THEMES[theme] ?? null;
}
export const THEME_IDS: readonly PianoTheme[] = ["coral", "indigo", "midnight"];
