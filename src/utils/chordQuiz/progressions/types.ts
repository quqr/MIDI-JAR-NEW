import type { ProgressionStyle } from "@/types";

export interface ProgressionEntry {
  id: string;
  style: ProgressionStyle;
  /** 1 入门 / 2 进阶 / 3 专家；抽题时取 level <= 档位 */
  level: 1 | 2 | 3;
  /** 12 小节长题：默认不进抽题池，需设置 includeLongProgressions */
  long?: true;
  /** i18n 键：quiz.progression.names.<nameKey> */
  nameKey: string;
  /** 罗马数字，与 chords 一一对应 */
  roman: string[];
  /** C 调原型，完整和弦符号 */
  chords: string[];
}

export const PROGRESSION_STYLES: readonly ProgressionStyle[] = [
  "pop",
  "classical",
  "jazz",
  "blues",
] as const;
