import type { PianoTheme } from "./config/pianoThemes";
export type ColorScheme =
  | "pitch"
  | "hands"
  | "rainbow"
  | "warm"
  | "cool"
  | "neon"
  | "custom";
export type KeyboardRange = "88" | "61" | "49" | "custom";
export type KeyLabel = "none" | "note" | "pitchClass" | "octave";
export type PlaybackState = "idle" | "playing" | "paused";
export type ContentType = "none" | "recording" | "midi";
export type FluidQuality = "low" | "medium" | "high";
export type FluidStyle = "gentle" | "standard" | "turbulent";
export type FluidLayerPosition = "top" | "bottom";
export type AuraStyle = "none" | "glow" | "rainbow" | "dual" | "custom";
export type AuraTarget = "triggered" | "all" | "off";
export interface GradientStop {
  position: number; // 0-1
  color: string; // hex
}
export interface HitLineConfig {
  visible: boolean;
  color: string;
  thickness: number;
}
export interface AuraConfig {
  enabled: boolean; // 是否启用 Aura
  style: AuraStyle; // Aura 样式
  target: AuraTarget; // 应用场景
  padding: number; // 发光范围 (px, 0-30, default: 2)
  innerBlur: number; // 内层模糊 (px, 1-30, default: 4)
  innerOpacity: number; // 内层亮度 (%, 0-100, default: 70)
  outerBlur: number; // 外层模糊 (px, 4-60, default: 16)
  outerOpacity: number; // 外层亮度 (%, 0-100, default: 30)
  duration: number; // 脉冲周期 (s, 1-60, default: 6)
  glowPeakOpacity: number; // glow ::before 峰值透明度 (%, 0-100, default: 100)
  glowPeakBlur: number; // glow ::before 峰值模糊 (px, 4-30, default: 12)
  glowAfterPeakOpacity: number; // glow ::after 峰值透明度 (%, 0-100, default: 60)
  glowAfterPeakBlur: number; // glow ::after 峰值模糊 (px, 10-40, default: 24)
  primaryColor?: string; // 主色（仅 custom 模式）
}
export interface BlockParticleConfig {
  enabled: boolean; // 总开关，default false
  gridSize: number; // 采样步长 px（越小越密），3-14, default 6
  particleSize: number; // 粒子尺寸 px，1-14, default 6（≈gridSize 保证覆盖）
  scatter: number; // 方块出现时的初始散开距离 px，0-160, default 60（0=直接就位）
  stagger: number; // 聚拢延迟系数 ms（delay=seed*stagger），0-1500, default 420
  highlightColor: string; // 高光色（targetX/width 渐变混合目标），default "#ffffff"
  entryGather: boolean; // 方块出现时播放入场聚拢动画（对应 reference trigger 模式），default true
  idleDrift: number; // 待机漂移幅度 px，0-4, default 0.7
  pointerRepelRadius: number; // 指针排斥半径 px，0-200, default 100（0=关闭）
  pointerRepelForce: number; // 指针排斥力度 px，0-80, default 30
  burstStrength: number; // 触发爆发距离 px（触发沿重新散开），0-160, default 60（0=关闭）
  gatherDuration: number; // 聚拢时长 ms，200-2000, default 600
  glow: boolean; // 粒子辉光（AdditiveBlending 模拟），default true
}
export interface ParticleConfig {
  colorScheme: ColorScheme;
  customColors: { low: string; mid: string; high: string };
  speed: number;
  lookAhead: number;
  opacity: number;
  cornerRadius: number;
  hitLine: HitLineConfig;
  hitExplosionRadius: number; // 命中爆炸大小（0-0.1）
  blockParticle: BlockParticleConfig;
}
export type { FluidAdvancedParams, SplatPerturbation } from "@/engine/fluid";
export interface GalaxyConfig {
  enabled: boolean; // 总开关，default false
  density: number; // 粒子密度倍率 0.2–2, default 1
  glowIntensity: number; // 辉光强度 0–1, default 0.18
  saturation: number; // 饱和度 0–1, default 0.3
  hueShift: number; // 色相偏移 0–360, default 265（useThemeColors=false 时生效）
  rotationSpeed: number; // 星系旋转速度 0–1, default 0.1
  starSpeed: number; // 星星闪烁速度 0–1, default 0.5
  speed: number; // 全局速度倍率 0–3, default 1
  useThemeColors: boolean; // true 时从 daisyUI --color-primary 派生色相
}
export interface BackgroundConfig {
  solidColor: string;
  backgroundImage?: string;
  galaxy: GalaxyConfig;
  fluidEnabled: boolean;
  fluidQuality: FluidQuality;
  fluidStyle: FluidStyle;
  fluidParams: import("@/engine/fluid").FluidAdvancedParams;
  fluidLayerPosition: FluidLayerPosition;
}
export interface EffectsConfig {
  advancedBloomEnabled: boolean;
  advancedBloomThreshold: number; // 0-1，亮度阈值
  advancedBloomBloomScale: number; // 0-5，泛光强度
  advancedBloomBlur: number; // 0-20，泛光模糊
  backdropBlurEnabled: boolean;
  backdropBlurStrength: number; // 0-20，模糊强度
}
/** 键盘高亮语义：默认（主色）/ 正确（绿）/ 错误（红）/ 漏选（黄） */
export type HighlightTone = "active" | "correct" | "wrong" | "missing";
export interface HighlightToneStyle {
  fill: string;
  label: string;
}
export type HighlightToneStyles = Record<HighlightTone, HighlightToneStyle>;
export interface KeyboardConfig {
  visible: boolean;
  range: KeyboardRange;
  customFrom: string;
  customTo: string;
  keyLabel: KeyLabel;
  theme?: PianoTheme;
  whiteKeyColor: string;
  blackKeyColor: string;
  pressedKeyColor: string;
  heightRatio: number;
  blackKeyHeightRatio: number;
  keyCornerRadius: number;
  keyBorderWidth: number;
  keyBorderColor: string;
  separatorEnabled: boolean;
  separatorColor: string;
  separatorThickness: number;
  showNoteNames: boolean;
  defaultVelocity: number;
}
export interface MidiFileConfig {
  playbackSpeed: number;
  loop: boolean;
  rightHandTrackIdx: number;
  leftHandTrackIdx: number;
}
export interface WaterfallPianoSettings {
  particles: ParticleConfig;
  background: BackgroundConfig;
  keyboard: KeyboardConfig;
  midiFile: MidiFileConfig;
  aura: AuraConfig;
  effects: EffectsConfig;
}
export interface RecordedNote {
  midi: number;
  velocity: number;
  time: number;
  duration: number;
  hand?: "left" | "right";
}
export interface MidiTrackInfo {
  index: number;
  name: string;
  noteCount: number;
  instrument: string;
}
export interface ScheduledNote {
  midi: number;
  velocity: number;
  time: number;
  duration: number;
  hand: "left" | "right" | "unknown";
  trackIndex: number;
  key?: string;
}
