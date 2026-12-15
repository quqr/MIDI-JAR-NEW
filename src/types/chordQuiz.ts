import type { KeySignatureConfig } from "@/helpers";

/** 练习模式：测验的一级分类 */
export type PracticeMode =
  | "smart"
  | "notes"
  | "omit"
  | "avoid"
  | "recognition"
  | "progression";

/** 需要速度门槛的核心练习题型 */
export type DrillKind = "notes" | "omit" | "avoid";

/** 出题模式：仅属于识别题 */
export type QuizMode = "visual" | "scrambled" | "aural";

export type QuizDifficulty = "easy" | "intermediate" | "expert";

export type KeyboardRange = "narrow" | "medium" | "wide";

export type DisplayMode = "keyboard" | "notation" | "both" | "auto";

/** 进行练习的风格 */
export type ProgressionStyle = "pop" | "classical" | "jazz" | "blues";

export type ProgressionStyleChoice = ProgressionStyle | "mix";

export type QuizQuestionCount = 10 | 20 | 30 | "unlimited";

export interface QuizSettings {
  mode: PracticeMode;
  difficulty: QuizDifficulty;
  modes: QuizMode[];
  display: DisplayMode;
  keyboardRange: KeyboardRange;
  questionCount: QuizQuestionCount;
  progressionStyle: ProgressionStyleChoice;
  /** 是否把 12 小节长进行放进抽题池 */
  includeLongProgressions: boolean;
  /** 自适应加权抽题；关闭后退化为均匀随机 */
  adaptivePractice: boolean;
}

/** 识别题：四选一 */
export interface RecognitionQuestion {
  kind: "recognition";
  id: number;
  mode: QuizMode;
  symbol: string;
  options: string[];
  correctIndex: number;
  chordNotes: string[];
  visualMidi: number[];
  playMidi: number[];
  keySignature: KeySignatureConfig;
}

/** 构成音速答：给名称，点出全部构成音 */
export interface NotesQuestion {
  kind: "notes";
  id: number;
  symbol: string;
  root: string;
  chordType: string;
  chordNotes: string[];
  /** 目标音级（0–11，升序去重） */
  targetPitchClasses: number[];
  playMidi: number[];
  /** 流畅度阈值（毫秒） */
  fastMs: number;
}

/** 省略题的选项按钮（非根音构成音） */
export interface PitchOption {
  pc: number;
  name: string;
  degree?: string;
}

/** 省略/必留题：有贝斯弹根音时，哪些音可省 / 最少必留哪些音 */
export interface OmitQuestion {
  kind: "omit";
  id: number;
  symbol: string;
  root: string;
  chordType: string;
  chordNotes: string[];
  targetPitchClasses: number[];
  playMidi: number[];
  fastMs: number;
  variant: "omit" | "keep";
  /** 全部非根音构成音（作答选项） */
  options: PitchOption[];
  answerPitchClasses: number[];
}

/** 避免音题：哪些音必须避免（可为空集） */
export interface AvoidQuestion {
  kind: "avoid";
  id: number;
  symbol: string;
  root: string;
  chordType: string;
  chordNotes: string[];
  targetPitchClasses: number[];
  playMidi: number[];
  fastMs: number;
  answerPitchClasses: number[];
}

export type DrillQuestion = NotesQuestion | OmitQuestion | AvoidQuestion;

/** 进行中的单个和弦 */
export interface ProgressionChord {
  symbol: string;
  roman: string;
  chordNotes: string[];
  targetPitchClasses: number[];
  playMidi: number[];
}

/** 和弦进行：按顺序逐个构造 */
export interface ProgressionQuestion {
  kind: "progression";
  id: number;
  style: ProgressionStyle;
  entryId: string;
  /** i18n 键后缀：quiz.progression.names.<nameKey> */
  nameKey: string;
  tonic: string;
  chords: ProgressionChord[];
}

export type QuizQuestion =
  | RecognitionQuestion
  | DrillQuestion
  | ProgressionQuestion;

/** 单题作答结果 */
export interface AnswerResult {
  /** 部分分 0–1 */
  points: number;
  /** 集合完全相等（进行题要求每个和弦都精确） */
  exact: boolean;
  /** 点到目标之外的次数 */
  wrongClicks: number;
  /** 整和弦播放次数（提示） */
  hintPlays: number;
  /** 需要作答的单位数：识别/构成/省略/避免=1，进行=和弦数 */
  chordsTotal: number;
  /** 其中精确的个数 */
  chordsExact: number;
  /** 作答时选中的音级（用于回看） */
  selectedPitchClasses?: number[];
  /** 作答时选中的选项序号（仅识别题，用于回看） */
  selectedOptionIndex?: number;
  /** 实际用时（由会话结算写入） */
  elapsedMs?: number;
  /** 是否在流畅度阈值内答对（仅核心练习题型） */
  fast?: boolean;
}

export interface QuizStats {
  total: number;
  /** 全对题数（二元指标） */
  correct: number;
  /** 部分分累计（0–1/题） */
  points: number;
  streak: number;
  bestStreak: number;
  timings: number[];
  correctSequence: boolean[];
  hintPlays: number;
}

/** Leitner 盒子：0 错题回炉 / 1 对过 1 次 / 2 快速对 1 次 / 3 自动化 */
export type ConceptBox = 0 | 1 | 2 | 3;

export interface DrillStat {
  attempts: number;
  exacts: number;
  /** 累计用时（毫秒） */
  timeMs: number;
  /** 连续快速答对次数 */
  streak: number;
  box: ConceptBox;
  lastAt: number;
  lastWrongAt: number;
}

export interface MistakeRecord {
  drill: DrillKind;
  conceptKey: string;
  label: string;
  at: number;
  elapsedMs: number;
  wrongPitchClasses: number[];
  resolvedAt: number | null;
}

export interface GraduationResult {
  at: number;
  /** 各类题型 20 题中「答对且 ≤ fastMs」的题数 */
  notes: number;
  omit: number;
  avoid: number;
}

export interface QuizProgress {
  /** notes 专用：key = `${root}:${type}` */
  byChord: Record<string, DrillStat>;
  /** omit / avoid 专用：key = `${drill}:${type}` */
  byType: Record<string, DrillStat>;
  mistakes: MistakeRecord[];
  graduation: GraduationResult | null;
  updatedAt: number;
}

export const QUIZ_QUESTION_COUNTS: readonly QuizQuestionCount[] = [
  10,
  20,
  30,
  "unlimited",
];

export const GRADUATION_PER_DRILL = 20;
export const GRADUATION_PASS = 18;

export const DEFAULT_QUIZ_SETTINGS: QuizSettings = {
  mode: "smart",
  difficulty: "easy",
  modes: ["visual"],
  display: "auto",
  keyboardRange: "medium",
  questionCount: 20,
  progressionStyle: "mix",
  includeLongProgressions: false,
  adaptivePractice: true,
};
