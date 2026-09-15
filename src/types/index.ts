import type {
  NotationDisplayConfig,
  NotationLayoutConfig,
  NotationStyleConfig,
} from "@/components/Notation/types";
import { getCurrentLocale } from "@/utils/utils";
export type { MidiRoute } from "./midi";
export * from "./chordQuiz";
export interface MessageEventData {
  type: string;
  data?: any;
}
export interface CustomMessageEvent extends MessageEvent {
  data: MessageEventData;
}
export interface RouteConfig {
  path: string;
  name: string;
  component: () => Promise<any>;
}
export interface CounterState {
  count: number;
  doubleCount: number;
}
export type MidiMessage = [number, number, number];
export type MidiMessageHandler = (
  message: MidiMessage,
  timestamp: number,
  device: string,
) => void;
export type ApiMidiInput = {
  name: string;
  opened: boolean;
  connected: boolean;
  error: boolean;
};
export type ApiMidiOutput = {
  name: string;
  type: "physical" | "internal" | "websocket";
  opened: boolean;
  connected: boolean;
  error: boolean;
};
export type ApiMidiRoute = {
  input: string;
  output: string;
  type: "physical" | "internal";
  enabled: boolean;
};
export type ApiMidiWire = {
  route: ApiMidiRoute;
  connected: boolean;
};
export type WindowState = {
  x: number | null;
  y: number | null;
  width: number | null;
  height: number | null;
  maximized: boolean;
  alwaysOnTop: boolean;
  changelogDismissed: string | null;
  updateDismissed: string | null;
  path: string;
};
import type { KeyboardSettings } from "./settings";
export type ChordDisplaySettings = {
  id: string;
  chordNotation: "long" | "short" | "symbol" | "preferred";
  useSustain: boolean;
  detectOnRelease: boolean;
  highlightAlterations: boolean;
  displayKeyboard: boolean;
  displayChord: boolean;
  displayName: boolean;
  displayNotation: boolean;
  displayAltChords: boolean;
  displayIntervals: boolean;
  keyboard: KeyboardSettings;
};
export type ChordDictionarySettings = {
  interactive: "detect" | "play";
  hideDisabled: boolean;
  filterInKey: boolean;
  groupBy: "none" | "quality" | "intervals";
  defaultNotation: "long" | "short" | "symbol";
  disabled: string[];
  aliases: Array<[key: string, value: string]>;
};
export type NotationSettings = {
  key: string;
  accidentals: "flat" | "sharp";
  staffClef: "both" | "bass" | "treble";
  staffTranspose: number;
  display: Partial<NotationDisplayConfig>;
  layout: Partial<NotationLayoutConfig>;
  style: Partial<NotationStyleConfig>;
};
export type CursorSettings = {
  enabled: boolean;
  innerSize: number;
  outerSize: number;
  innerColorSource: "custom" | "theme";
  innerColor: string;
  outerColorSource: "custom" | "theme";
  outerColor: string;
  hoverRingColorSource: "custom" | "theme";
  hoverRingColor: string;
  blendMode: "normal" | "exclusion" | "difference" | "multiply" | "screen";
  followDuration: number;
  hoverDuration: number;
  pulseScale: number;
  hoverMode: "cover" | "border" | "none";
};
export type GeneralSettings = {
  language: "en" | "zh";
  showFps: boolean;
};
export type MagicSettings = {
  enabled: boolean;
  borderGlow: boolean;
  spotlight: boolean;
  tilt: boolean;
  magnetism: boolean;
  clickEffect: boolean;
  glowColor: string;
  spotlightRadius: number;
  spotlightOpacity: number;
  glowIntensity: number;
  glowWidth: number;
  tiltMaxAngle: number;
  magnetismStrength: number;
  rippleSize: number;
  rippleDuration: number;
};
export type PianoSettings = {
  from: string;
  to: string;
  label: "none" | "pitchClass" | "note" | "chordNote" | "interval";
  keyName: "none" | "octave" | "pitchClass" | "note";
  whiteKeyColor: string;
  blackKeyColor: string;
  pressedKeyColor: string;
  keyCornerRadius: number;
  showNoteNames: boolean;
  useThemeColors: boolean; // 是否使用主题颜色（替代硬编码颜色）
};
export type Settings = {
  general: GeneralSettings;
  cursor: CursorSettings;
  chordDisplay: ChordDisplaySettings[];
  chordDictionary: ChordDictionarySettings;
  notation: NotationSettings;
  piano: PianoSettings;
  magic: MagicSettings;
};
export const defaultChordDisplaySettings: ChordDisplaySettings = {
  id: "default",
  chordNotation: "preferred",
  useSustain: true,
  detectOnRelease: true,
  highlightAlterations: false,
  displayKeyboard: true,
  displayChord: true,
  displayName: true,
  displayNotation: true,
  displayAltChords: true,
  displayIntervals: true,
  keyboard: {
    skin: "coral",
    from: "C3",
    to: "C5",
    label: "pitchClass",
    keyName: "note",
    sizes: {
      radius: 0.4,
    },
    colors: {
      white: "#FBF8F3",
      black: "#2B2020",
      played: "#FF5C5C",
    },
  },
};
export const defaultChordDictionarySettings: ChordDictionarySettings = {
  interactive: "play",
  hideDisabled: false,
  filterInKey: true,
  groupBy: "quality",
  defaultNotation: "short",
  disabled: [],
  aliases: [["maj", ""]],
};
export const defaultNotationSettings: NotationSettings = {
  key: "C",
  accidentals: "flat",
  staffClef: "both",
  staffTranspose: 0,
  display: {},
  layout: {},
  style: {},
};
export const defaultCursorSettings: CursorSettings = {
  enabled: true,
  innerSize: 12,
  outerSize: 42,
  innerColorSource: "theme",
  innerColor: "primary",
  outerColorSource: "theme",
  outerColor: "primary",
  hoverRingColorSource: "theme",
  hoverRingColor: "primary",
  blendMode: "exclusion",
  followDuration: 120,
  hoverDuration: 300,
  pulseScale: 0.6,
  hoverMode: "border",
};
export const defaultGeneralSettings: GeneralSettings = {
  language: getCurrentLocale() as "en" | "zh",
  showFps: false,
};
export const defaultPianoSettings: PianoSettings = {
  from: "C3",
  to: "C5",
  label: "pitchClass",
  keyName: "note",
  whiteKeyColor: "#ffffff",
  blackKeyColor: "#000000",
  pressedKeyColor: "#315bce",
  keyCornerRadius: 0.4,
  showNoteNames: false,
  useThemeColors: true, // 默认使用主题颜色
};
export const defaultMagicSettings: MagicSettings = {
  enabled: true, // 默认开启；≤768px / 无 hover 设备自动禁用悬停类特效
  borderGlow: true,
  spotlight: true,
  tilt: true, // 默认启用 3D 倾斜
  magnetism: true,
  clickEffect: true,
  glowColor: "#8400FF", // 对应参考实现 "132, 0, 255"
  spotlightRadius: 300, // 对应 useMagicSpotlight SPOTLIGHT_RADIUS
  spotlightOpacity: 0.8, // 对应 SPOTLIGHT_MAX_OPACITY
  glowIntensity: 0.8, // 对应 magic.css 边框辉光环 alpha 系数
  glowWidth: 2, // 对应 magic.css ::after 辉光环宽度（px）
  tiltMaxAngle: 10, // 对应 magic.ts tilt 公式 ±10°
  magnetismStrength: 0.05, // 对应 magic.ts 磁吸偏移 ×0.05
  rippleSize: 2, // 对应 magic.ts 涟漪直径 2×max corner distance
  rippleDuration: 800, // 对应 magic.ts onClick 涟漪 anime duration
};
export const defaultSettings: Settings = {
  general: defaultGeneralSettings,
  cursor: defaultCursorSettings,
  chordDisplay: [defaultChordDisplaySettings],
  chordDictionary: defaultChordDictionarySettings,
  notation: defaultNotationSettings,
  piano: defaultPianoSettings,
  magic: defaultMagicSettings,
};
export const defaultWindowState: WindowState = {
  x: null,
  y: null,
  width: null,
  height: null,
  maximized: false,
  alwaysOnTop: false,
  changelogDismissed: "100.0.0",
  updateDismissed: null,
  path: "/",
};
