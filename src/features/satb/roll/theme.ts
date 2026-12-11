import { readDaisyUiColor, readCssVar } from "@/helpers/color";

/**
 * 卷帘配色来自主题变量，不写死源项目配色。
 * `readDaisyUiColor` 会把 daisyUI 的 `--color-*` 解析成具体颜色，主题切换后重读即可。
 */

export interface VoiceColors {
  soprano: string;
  alto: string;
  tenor: string;
  bass: string;
}

export interface RollPalette {
  background: string;
  header: string;
  rowWhite: string;
  rowBlack: string;
  gridBeat: string;
  gridMeasure: string;
  text: string;
  mutedText: string;
  accent: string;
  locked: string;
  selection: string;
  voices: VoiceColors;
}

const FALLBACK = {
  base100: "#ffffff",
  base200: "#f4f4f5",
  base300: "#e4e4e7",
  baseContent: "#18181b",
  primary: "#2563eb",
  secondary: "#0f766e",
  accent: "#b45309",
  neutral: "#3f3f46",
  info: "#0369a1",
  warning: "#b45309",
};

function color(name: string, fallback: string) {
  return (
    readDaisyUiColor(`--color-${name}`) ??
    readCssVar(`--color-${name}`, fallback)
  );
}

export function readRollPalette(): RollPalette {
  return {
    background: color("base-100", FALLBACK.base100),
    header: color("base-200", FALLBACK.base200),
    rowWhite: color("base-100", FALLBACK.base100),
    rowBlack: color("base-200", FALLBACK.base200),
    gridBeat: color("base-300", FALLBACK.base300),
    gridMeasure: color("base-content", FALLBACK.baseContent),
    text: color("base-content", FALLBACK.baseContent),
    mutedText: color("base-content", FALLBACK.baseContent),
    accent: color("primary", FALLBACK.primary),
    locked: color("neutral", FALLBACK.neutral),
    selection: color("info", FALLBACK.info),
    voices: {
      soprano: color("primary", FALLBACK.primary),
      alto: color("secondary", FALLBACK.secondary),
      tenor: color("accent", FALLBACK.accent),
      bass: color("neutral", FALLBACK.neutral),
    },
  };
}
