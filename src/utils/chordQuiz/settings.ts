import { createPersisted } from "@/helpers/persist";
import { isObject } from "@/helpers/object";
import type {
  DisplayMode,
  KeyboardRange,
  PracticeMode,
  ProgressionStyleChoice,
  QuizDifficulty,
  QuizMode,
  QuizQuestionCount,
  QuizSettings,
} from "@/types";
import { DEFAULT_QUIZ_SETTINGS, QUIZ_QUESTION_COUNTS } from "@/types";
import { isMobilePlatform } from "@/utils/platform";

export const QUIZ_SETTINGS_KEY = "chord-quiz-settings";

/**
 * 键盘音域默认值：桌面用 medium（25 键）。
 * 移动端屏幕放不下，收窄到 narrow（C4–C5，13 键），保证每键可点按。
 * 只作用于「无存档 / 字段非法」的回落；用户显式选择的音域永远优先。
 */
function defaultKeyboardRange(): KeyboardRange {
  return isMobilePlatform() ? "narrow" : DEFAULT_QUIZ_SETTINGS.keyboardRange;
}

const PRACTICE_MODES: PracticeMode[] = [
  "smart",
  "notes",
  "omit",
  "avoid",
  "recognition",
  "progression",
];
const DIFFICULTIES: QuizDifficulty[] = ["easy", "intermediate", "expert"];
const DISPLAYS: DisplayMode[] = ["keyboard", "notation", "both", "auto"];
const RANGES: KeyboardRange[] = ["narrow", "medium", "wide"];
const STYLES: ProgressionStyleChoice[] = [
  "mix",
  "pop",
  "classical",
  "jazz",
  "blues",
];
const MODES: QuizMode[] = ["visual", "scrambled", "aural"];

function oneOf<T extends string>(value: unknown, pool: T[], fallback: T): T {
  return pool.includes(value as T) ? (value as T) : fallback;
}

function isValidCount(n: unknown): n is QuizQuestionCount {
  return QUIZ_QUESTION_COUNTS.includes(n as QuizQuestionCount);
}

/** 旧版 questionType → 新版 mode */
export function migrateQuestionType(value: unknown): PracticeMode | undefined {
  if (typeof value !== "string") return undefined;
  if (value === "construction") return "notes";
  if (value === "recognition" || value === "progression") return value;
  if (PRACTICE_MODES.includes(value as PracticeMode)) return value as PracticeMode;
  return undefined;
}

/** 旧版题量 5 → 10（新版可选 10/20/30/unlimited） */
export function migrateQuestionCount(value: unknown): QuizQuestionCount | undefined {
  if (isValidCount(value)) return value;
  if (value === 5) return 10;
  return undefined;
}

/**
 * 逐字段校验后补默认值。
 * 兼容旧版裸对象（questionType / questionCount=5）与信封 v1 数据：
 * 优先读新字段 mode，缺失时由 questionType 迁移。
 */
export function sanitizeQuizSettings(data: unknown): QuizSettings {
  const d = DEFAULT_QUIZ_SETTINGS;
  const fallbackRange = defaultKeyboardRange();
  if (!isObject(data))
    return { ...d, modes: [...d.modes], keyboardRange: fallbackRange };
  const modes = Array.isArray(data.modes)
    ? (data.modes as unknown[]).filter((m): m is QuizMode =>
        MODES.includes(m as QuizMode),
      )
    : [];
  const modePool: PracticeMode[] = PRACTICE_MODES.includes(
    data.mode as PracticeMode,
  )
    ? [data.mode as PracticeMode]
    : [];
  const legacyMode = migrateQuestionType(data.questionType);
  const mode = modePool[0] ?? legacyMode ?? d.mode;
  const count =
    migrateQuestionCount(data.questionCount) ?? d.questionCount;
  return {
    mode,
    difficulty: oneOf(data.difficulty, DIFFICULTIES, d.difficulty),
    modes: modes.length ? modes : [...d.modes],
    display: oneOf(data.display, DISPLAYS, d.display),
    keyboardRange: oneOf(data.keyboardRange, RANGES, fallbackRange),
    questionCount: count,
    progressionStyle: oneOf(data.progressionStyle, STYLES, d.progressionStyle),
    includeLongProgressions:
      typeof data.includeLongProgressions === "boolean"
        ? data.includeLongProgressions
        : d.includeLongProgressions,
    adaptivePractice:
      typeof data.adaptivePractice === "boolean"
        ? data.adaptivePractice
        : d.adaptivePractice,
  };
}

export const quizSettingsPersisted = createPersisted<QuizSettings>({
  key: QUIZ_SETTINGS_KEY,
  version: 2,
  defaults: () => ({
    ...DEFAULT_QUIZ_SETTINGS,
    modes: [...DEFAULT_QUIZ_SETTINGS.modes],
    keyboardRange: defaultKeyboardRange(),
  }),
  // 旧格式是裸对象，没有 {v,data} 信封；字段校验由 merge 承担
  readLegacy: (raw) => (isObject(raw) ? { data: raw, version: 1 } : null),
  // v1 → v2：questionType → mode，questionCount 5 → 10，新增两个开关由 sanitize 补默认
  migrations: {
    1: (data) => {
      if (!isObject(data)) return data;
      const mode = migrateQuestionType(data.mode) ?? migrateQuestionType(data.questionType);
      const count = migrateQuestionCount(data.questionCount);
      const next: Record<string, unknown> = { ...data };
      if (mode) next.mode = mode;
      if (count !== undefined) next.questionCount = count;
      delete next.questionType;
      return next;
    },
  },
  merge: (_defaults, data) => sanitizeQuizSettings(data),
});
