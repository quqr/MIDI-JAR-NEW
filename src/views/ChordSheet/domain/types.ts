/**
 * ChordSheet 领域模型，对应 iReal Pro 图表的存储格式。
 */

export type TimeSignature =
  | "T22"
  | "T24"
  | "T32"
  | "T34"
  | "T38"
  | "T44"
  | "T54"
  | "T58"
  | "T64"
  | "T68"
  | "T74"
  | "T78"
  | "T98"
  | "T12";

export const TIME_SIGNATURES: readonly TimeSignature[] = [
  "T22",
  "T24",
  "T32",
  "T34",
  "T38",
  "T44",
  "T54",
  "T58",
  "T64",
  "T68",
  "T74",
  "T78",
  "T98",
  "T12",
];

/** 单个和弦格：标准和弦记号（+ 斜线低音），beats 为占拍数，缺省 1。 */
export interface ChordUnit {
  /** 标准记号字符串，根音开头 + tonal 质量（如 "Dm7"、"Cmaj7#11"、"G7b9"、"Ab6"），
   *  大三和弦为裸根音 "C"；自定义质量 *…* 存原文（不做 tonal 校验）；N.C. 时为 ""。 */
  symbol: string;
  /** 斜线低音（不含 "/"，如 "Eb"）。 */
  bass?: string;
  beats?: number;
  /** N.C.（无和弦），源串中写作 "n"。 */
  isNC?: boolean;
  /** 括号和弦（同拍备选），源串中写作 "(...)"。 */
  parenthesized?: boolean;
  /** 反拍推进记号 "p"。 */
  push?: boolean;
}

export type MeasureMarkType =
  | "section"
  | "segno"
  | "coda"
  | "fermata"
  | "stop"
  | "text";

/** 小节记号。trailing 表示记号写在小节和弦之后（如段尾 to-Coda）。 */
export interface MeasureMark {
  type: MeasureMarkType;
  /** section 段落字母（"i"、"v"、"A"…）。 */
  letter?: string;
  /** text 谱上文本的原始内容，保留位置码。 */
  text?: string;
  trailing?: boolean;
}

export interface Measure {
  units: ChordUnit[];
  /** 该小节显式声明的拍号；未声明时沿用上文。 */
  timeSignature?: TimeSignature;
  /** 小节前的小节线："[" 双线开头 / "{" 反复开头。缺省为单线。 */
  openBar?: "[" | "{";
  /** 小节后的小节线。缺省为单线 "|"。 */
  closeBar?: "|" | "]" | "}" | "Z";
  /** 尾括号编号 N1/N2/N3。 */
  ending?: "1" | "2" | "3";
  marks: MeasureMark[];
}

export interface ChordSheetSong {
  id: string;
  title: string;
  composer: string;
  /** 调号，如 "C" 或小调 "F#-"。 */
  key: string;
  /** 移调，保留源串原文（数字 0-11 或调名）。 */
  transpose?: string;
  style: string;
  bpm: number;
  repeats: number;
  progression: Measure[];
}
