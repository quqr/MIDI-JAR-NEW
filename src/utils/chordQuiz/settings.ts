import { createPersisted } from "@/helpers/persist";
import { isObject } from "@/helpers/object";
import type {
  KeyboardRange,
  NotesDisplay,
  PracticeMode,
  ProgressionStyleChoice,
  QuizDifficulty,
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
  "mixed",
  "notes",
  "omit",
  "avoid",
  "progression",
];
const DIFFICULTIES: QuizDifficulty[] = ["easy", "intermediate", "expert"];
const NOTES_DISPLAYS: NotesDisplay[] = ["name", "aural"];
const RANGES: KeyboardRange[] = ["narrow", "medium", "wide"];
const STYLES: ProgressionStyleChoice[] = [
  "mix",
  "pop",
  "classical",
  "jazz",
  "blues",
];

function oneOf<T extends string>(value: unknown, pool: T[], fallback: T): T {
  return pool.includes(value as T) ? (value as T) : fallback;
}

function isValidCount(n: unknown): n is QuizQuestionCount {
  return QUIZ_QUESTION_COUNTS.includes(n as QuizQuestionCount);
}

/** 旧版题量 5 → 10（新版可选 10/20/30/unlimited） */
export function migrateQuestionCount(
  value: unknown,
): QuizQuestionCount | undefined {
  if (isValidCount(value)) return value;
  if (value === 5) return 10;
  return undefined;
}

/**
 * 旧版 questionType / 已移除的 recognition 模式 → 新版 mode。
 * recognition 落为 notes 且题面给「仅听辨」，保留原有听辨习惯。
 */
export function migrateLegacyMode(
  value: unknown,
): { mode: PracticeMode; aural?: true } | undefined {
  if (typeof value !== "string") return undefined;
  if (value === "smart") return { mode: "mixed" };
  if (value === "construction") return { mode: "notes" };
  if (value === "recognition") return { mode: "notes", aural: true };
  if (PRACTICE_MODES.includes(value as PracticeMode)) {
    return { mode: value as PracticeMode };
  }
  return undefined;
}

/**
 * 逐字段校验后补默认值。
 * 兼容旧版裸对象（questionType / recognition / questionCount=5）与信封数据：
 * 优先读新字段 mode，缺失时由旧字段迁移。
 */
export function sanitizeQuizSettings(data: unknown): QuizSettings {
  const d = DEFAULT_QUIZ_SETTINGS;
  const fallbackRange = defaultKeyboardRange();
  if (!isObject(data)) return { ...d, keyboardRange: fallbackRange };
  const legacy =
    migrateLegacyMode(data.mode) ?? migrateLegacyMode(data.questionType);
  const mode = legacy?.mode ?? d.mode;
  const count = migrateQuestionCount(data.questionCount) ?? d.questionCount;
  const notesDisplay = legacy?.aural
    ? "aural"
    : oneOf(data.notesDisplay, NOTES_DISPLAYS, d.notesDisplay);
  return {
    mode,
    difficulty: oneOf(data.difficulty, DIFFICULTIES, d.difficulty),
    notesDisplay,
    keyboardRange: oneOf(data.keyboardRange, RANGES, fallbackRange),
    showPiano:
      typeof data.showPiano === "boolean" ? data.showPiano : d.showPiano,
    showIntervals:
      typeof data.showIntervals === "boolean"
        ? data.showIntervals
        : d.showIntervals,
    questionCount: count,
    progressionStyle: oneOf(data.progressionStyle, STYLES, d.progressionStyle),
    includeLongProgressions:
      typeof data.includeLongProgressions === "boolean"
        ? data.includeLongProgressions
        : d.includeLongProgressions,
  };
}

/** 当前平台下的默认练习设置（供持久化默认值与统一设置服务重置共用） */
export function createDefaultQuizSettings(): QuizSettings {
  return {
    ...DEFAULT_QUIZ_SETTINGS,
    keyboardRange: defaultKeyboardRange(),
  };
}

export const quizSettingsPersisted = createPersisted<QuizSettings>({
  key: QUIZ_SETTINGS_KEY,
  version: 3,
  defaults: () => createDefaultQuizSettings(),
  // 旧格式是裸对象，没有 {v,data} 信封；字段校验由 merge 承担
  readLegacy: (raw) => (isObject(raw) ? { data: raw, version: 1 } : null),
  migrations: {
    // v1 → v2：questionType → mode，questionCount 5 → 10
    1: (data) => {
      if (!isObject(data)) return data;
      const next: Record<string, unknown> = { ...data };
      const legacy = migrateLegacyMode(data.questionType);
      if (legacy) next.mode = legacy.aural ? "recognition" : legacy.mode;
      const count = migrateQuestionCount(data.questionCount);
      if (count !== undefined) next.questionCount = count;
      delete next.questionType;
      return next;
    },
    // v2 → v3：移除识别题，recognition → notes + 仅听辨；删掉仅识别题使用的字段
    2: (data) => {
      if (!isObject(data)) return data;
      const next: Record<string, unknown> = { ...data };
      const legacy =
        typeof data.mode === "string"
          ? migrateLegacyMode(data.mode)
          : undefined;
      if (legacy?.aural) {
        next.mode = "notes";
        next.notesDisplay = "aural";
      }
      delete next.modes;
      delete next.display;
      return next;
    },
  },
  merge: (_defaults, data) => sanitizeQuizSettings(data),
});
