import type { KeySignatureConfig } from "@/helpers";
export type StaffClef = "both" | "bass" | "treble";
export type NotationDisplayConfig = {
  clef: boolean;
  keySignature: boolean;
  keySignatureText: boolean;
  barlines: boolean;
  filterClef: boolean;
};
export type NotationLayoutConfig = {
  paddingTop: number;
  staveHeight: number;
  staveGap: number;
  textHeight: number;
  bottomPadding: number;
  sidePadding: number;
  clefWidth: number;
  noteWidth: number;
  keySignatureWidthPerAlteration: number;
  maxScale: number;
  noteStartXOffset: number;
  minScaleRatio: number;
};
export type NotationStyleConfig = {
  backgroundColor: string;
  staffLineColor: string;
  noteColor: string;
  fontSize: number;
  noteDuration: string;
};
export type NotationProps = {
  id?: string;
  className?: string;
  midiNotes?: number[];
  keySignature: KeySignatureConfig;
  staffClef?: StaffClef;
  staffTranspose?: number;
  // 音符逐个横向排开（音阶等序列场景）；默认 false = 和弦式纵向叠放
  sequential?: boolean;
  // 直接指定音符拼写（带八度，如 "C4"/"F#4"）；提供时跳过按调号重拼，
  // 谱线位置由字母固定（MuseScore 行为），调号只影响临时记号
  notes?: string[];
  display?: Partial<NotationDisplayConfig>;
  layout?: Partial<NotationLayoutConfig>;
  style?: Partial<NotationStyleConfig>;
};
export type LayoutDimensions = {
  totalWidth: number;
  totalHeight: number;
  staveWidth: number;
  staveHeight: number;
  scale: number;
  trebleY: number;
  bassY: number;
  singleY: number;
  keySignatureWidth: number;
  clefWidth: number;
  noteStartX: number;
};
export const defaultDisplayConfig: NotationDisplayConfig = {
  clef: true,
  keySignature: true,
  keySignatureText: true,
  barlines: false,
  filterClef: false,
};
export const defaultLayoutConfig: NotationLayoutConfig = {
  paddingTop: 40,
  staveHeight: 140,
  staveGap: 0,
  textHeight: 30,
  bottomPadding: 30,
  sidePadding: 40,
  clefWidth: 50,
  noteWidth: 120,
  // 每个调号记号占宽 ~14px（真实 glyph 尺寸）；120px 会吃光容器导致谱面压缩+音符大幅右移
  keySignatureWidthPerAlteration: 14,
  maxScale: 1.5,
  noteStartXOffset: 10,
  minScaleRatio: 0.8,
};
export const defaultStyleConfig: NotationStyleConfig = {
  backgroundColor: "transparent",
  staffLineColor: "#000000",
  noteColor: "#000000",
  fontSize: 10,
  noteDuration: "1",
};
