export type RangeSliderColor =
  | "primary"
  | "secondary"
  | "accent"
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "error";
export type RangeSliderSize = "xs" | "sm" | "md" | "lg" | "xl";
export type RangeSliderValue = number | [number, number];
export interface RangeSliderOption {
  value: string | number;
  label: string;
}
export const RANGE_THUMB_SIZE_MULT: Record<RangeSliderSize, number> = {
  xs: 4,
  sm: 5,
  md: 6,
  lg: 7,
  xl: 8,
};
export function trackPosCalc(p: number, size: RangeSliderSize): string {
  const mult = RANGE_THUMB_SIZE_MULT[size];
  const sel = "var(--size-selector, .25rem)";
  return `calc(${sel} * ${mult / 2} + ${p} * (100% - ${sel} * ${mult}))`;
}
export function clampSnap(
  value: number,
  min: number,
  max: number,
  step: number,
): number {
  const safeStep = step > 0 ? step : 1;
  const snapped = min + Math.round((value - min) / safeStep) * safeStep;
  const clamped = Math.min(max, Math.max(min, snapped));
  const decimals =
    safeStep >= 1
      ? 0
      : Math.min(6, Math.max(0, Math.ceil(-Math.log10(safeStep))));
  return Number(clamped.toFixed(decimals));
}
export function optionsToRange(options: readonly RangeSliderOption[]): {
  min: number;
  max: number;
  step: number;
  tickLabels: string[];
} {
  return {
    min: 0,
    max: Math.max(0, options.length - 1),
    step: 1,
    tickLabels: options.map((o) => o.label),
  };
}
export function optionIndexOf(
  options: readonly RangeSliderOption[],
  value: string | number,
): number {
  return options.findIndex((o) => o.value === value);
}
export function labelWidthEm(text: string): number {
  let units = 0;
  for (const ch of text) {
    units += /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFF60\u3000-\u303F]/.test(ch)
      ? 1
      : 0.55;
  }
  return units;
}
