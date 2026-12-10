import type { KeySignatureConfig } from "@/helpers";

/** 题型：测验的一级分类 */
export type QuizQuestionType = "recognition" | "construction" | "progression";

/** 出题模式：仅属于识别题 */
export type QuizMode = "visual" | "scrambled" | "aural";

export type QuizDifficulty = "easy" | "intermediate" | "expert";

export type KeyboardRange = "narrow" | "medium" | "wide";

export type DisplayMode = "keyboard" | "notation" | "both" | "auto";

/** 进行练习的风格 */
export type ProgressionStyle = "pop" | "classical" | "jazz" | "blues";

export type ProgressionStyleChoice = ProgressionStyle | "mix";

export interface QuizSettings {
  questionType: QuizQuestionType;
  difficulty: QuizDifficulty;
  modes: QuizMode[];
  display: DisplayMode;
  keyboardRange: KeyboardRange;
  questionCount: 5 | 10 | 20;
  progressionStyle: ProgressionStyleChoice;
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

/** 构成题：给名称，点选构成音 */
export interface ConstructionQuestion {
  kind: "construction";
  id: number;
  symbol: string;
  root: string;
  chordType: string;
  chordNotes: string[];
  /** 目标音级（0–11，升序去重） */
  targetPitchClasses: number[];
  /** 播放用的具体 midi */
  playMidi: number[];
}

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
  | ConstructionQuestion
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
  /** 需要作答的单位数：识别/构成=1，进行=和弦数 */
  chordsTotal: number;
  /** 其中精确的个数 */
  chordsExact: number;
  /** 作答时选中的音级（仅构成题，用于回看） */
  selectedPitchClasses?: number[];
  /** 作答时选中的选项序号（仅识别题，用于回看） */
  selectedOptionIndex?: number;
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

export const DEFAULT_QUIZ_SETTINGS: QuizSettings = {
  questionType: "recognition",
  difficulty: "easy",
  modes: ["visual"],
  display: "auto",
  keyboardRange: "medium",
  questionCount: 10,
  progressionStyle: "mix",
};
