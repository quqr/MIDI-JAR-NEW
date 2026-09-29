export type ScoreBackgroundStyle = "theme" | "paper" | "custom";
export interface ScoreDisplaySettings {
  scanlinePosition: number;
  showScanline: boolean;
  flyInDistance: number;
  flyInScatter: number;
  flyInDelay: number;
  flyInDuration: number;
  showFlyOut: boolean;
  flyOutDistance: number;
  flyOutScatter: number;
  flyOutDelay: number;
  flyOutDuration: number;
  glowRange: number;
  glowIntensity: number;
  showFlyIn: boolean;
  showGlow: boolean;
  glowFullBand: boolean;
  tintColor: string;
}
export interface ScoreAppearanceSettings {
  background: ScoreBackgroundStyle;
  customColor: string;
}
export interface ScoreScrollSettings {
  display: ScoreDisplaySettings;
  appearance: ScoreAppearanceSettings;
}
export interface ScoreNoteInfo {
  midi: number;
  beat: number;
  durationBeats: number;
  staffIndex?: number;
  measureIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface ScoreMetaInfo {
  title: string;
  barlines: number;
  measures: number;
  timeSignature: string;
  keySignature: string;
}
export interface ScoreMeasureInfo {
  index: number;
  startBeat: number;
  endBeat: number;
  x?: number;
}
export interface ScoreSystemInfo {
  index: number;
  startBeat: number;
  endBeat: number;
  topY: number;
  bottomY: number;
}
export type ScorePlaybackState = "idle" | "playing" | "paused";
