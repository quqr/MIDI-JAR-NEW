export interface Score3dNote {
  midi: number;
  velocity: number;
  timeOn: number;
  timeOff: number;
  beatOn: number;
  trackIndex: number;
}
export interface TrackInfo {
  trackIndex: number;
  noteCount: number;
  minMidi: number;
  maxMidi: number;
}
export interface TrailPoint {
  x: number;
  y: number;
  z: number;
}
export interface StaffBand {
  trackIndex: number;
  yTop: number;
  yBottom: number;
  x0: number;
  x1: number;
}
export interface TimeXPoint {
  t: number;
  x: number;
  trackIndex: number;
}
export interface VoiceEvent {
  t: number;
  trackIndex: number;
  notes: { x: number; y: number }[];
}
export interface GlowParams {
  radius: number;
  baseIntensity: number;
  peakIntensity: number;
}
export type Score3dPlaybackState = "idle" | "playing" | "paused";
export interface Score3dTimeRange {
  start: number;
  end: number;
}
