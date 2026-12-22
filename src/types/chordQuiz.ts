/** 练习模式：测验的一级分类 */
export type PracticeMode = "smart" | "notes" | "omit" | "avoid" | "progression";

/** 需要速度门槛的核心练习题型 */
export type DrillKind = "notes" | "omit" | "avoid";

export type QuizDifficulty = "easy" | "intermediate" | "expert";

export type KeyboardRange = "narrow" | "medium" | "wide";

/** notes 题的题面：显示和弦名 / 仅听辨（隐藏名称） */
export type NotesDisplay = "name" | "aural";

/** 进行练习的风格 */
export type ProgressionStyle = "pop" | "classical" | "jazz" | "blues";

export type ProgressionStyleChoice = ProgressionStyle | "mix";

export type QuizQuestionCount = 10 | 20 | 30 | "unlimited";

export interface QuizSettings {
  mode: PracticeMode;
  difficulty: QuizDifficulty;
  /** notes 题的题面（显示名称 / 仅听辨） */
  notesDisplay: NotesDisplay;
  keyboardRange: KeyboardRange;
  /** 是否显示钢琴键盘；关闭后改用 12 音级按钮作答 */
  showPiano: boolean;
  /** 是否在答题区实时显示相对根音的音程 */
  showIntervals: boolean;
  questionCount: QuizQuestionCount;
  progressionStyle: ProgressionStyleChoice;
  /** 是否把 12 小节长进行放进抽题池 */
  includeLongProgressions: boolean;
  /** 自适应加权抽题；关闭后退化为均匀随机 */
  adaptivePractice: boolean;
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
  /** 根音音名（由和弦符号解析） */
  root: string;
  /** 对应 CHORD_CATALOG 的类型键；无法匹配时为空串 */
  chordType: string;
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

export type QuizQuestion = DrillQuestion | ProgressionQuestion;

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
  /** 需要作答的单位数：notes/omit/avoid=1，进行=和弦数 */
  chordsTotal: number;
  /** 其中精确的个数 */
  chordsExact: number;
  /** 作答时选中的音级（用于回看） */
  selectedPitchClasses?: number[];
  /** 进行题每个和弦的选中音级（按和弦顺序，用于回看） */
  selectedChordPitchClasses?: number[][];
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
  notesDisplay: "name",
  keyboardRange: "medium",
  showPiano: true,
  showIntervals: false,
  questionCount: 20,
  progressionStyle: "mix",
  includeLongProgressions: false,
  adaptivePractice: true,
};
