import type { GlowParams } from "./types";
export const DEFAULT_VELOCITY = 0.8;
export const TRACK_COLORS: string[] = [
  "#38bdf8",
  "#fb923c",
  "#a78bfa",
  "#34d399",
  "#f472b6",
  "#facc15",
  "#60a5fa",
  "#f87171",
  "#2dd4bf",
  "#c084fc",
];
export function trackColor(trackIndex: number): string {
  const len = TRACK_COLORS.length;
  if (len === 0) return "#38bdf8";
  return TRACK_COLORS[((trackIndex % len) + len) % len];
}
export const GLYPH_WORLD_SCALE = 0.1;
export const GLYPH_EXTRUDE_DEPTH = 1.2;
export const GLYPH_CHUNK_PX = 600;
export function isStaffLinePrim(w: number, h: number): boolean {
  return w >= 60 && h <= 4;
}
export const GLOW_Z = 1.2;
export const STROKE_THICKNESS_BOOST = 3.5;
export const BALL_RADIUS = 0.5;
export const BALL_HOP_HEIGHT = 1.2;
export const BALL_HOP_SECONDS = 1.1;
export const BALL_MAX_HOPS = 6;
export const BALL_IDLE_BOUNCE = 0.3;
export const BALL_EMISSIVE_INTENSITY = 3;
export const BLOOM_STRENGTH = 0.8;
export const BLOOM_RADIUS = 0.4;
export const BLOOM_THRESHOLD = 1.0;
export const SCORE3D_STORAGE_KEY = "score3d-settings";
export const DEFAULT_BACKGROUND = "#ffffff";
export const BALL_MERGE_FADE = 0.25;
export const BALL_TRAIL_POINTS = 24;
export const BALL_TRAIL_OPACITY = 0.35;
export const DEFAULT_GLOW_PARAMS: GlowParams = {
  radius: 0.9,
  baseIntensity: 0.35,
  peakIntensity: 3.2,
};
export const DEFAULT_CAMERA_OFFSET = { x: -6, y: 14, z: 7 };
export const FOLLOW_TARGET_LERP = 0.12;
export const TEXT_PLANE_MAX = 200;
