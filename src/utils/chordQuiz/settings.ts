import { createPersisted } from "@/helpers/persist";
import { isObject } from "@/helpers/object";
import type {
  DisplayMode,
  KeyboardRange,
  ProgressionStyleChoice,
  QuizDifficulty,
  QuizMode,
  QuizQuestionType,
  QuizSettings,
} from "@/types";
import { DEFAULT_QUIZ_SETTINGS } from "@/types";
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

const QUESTION_TYPES: QuizQuestionType[] = [
  "recognition",
  "construction",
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

function isValidCount(n: unknown): n is 5 | 10 | 20 {
  return n === 5 || n === 10 || n === 20;
}

/**
 * 逐字段校验后补默认值。
 * 旧版本存的是裸对象且没有 questionType / progressionStyle，
 * 这里必须给出默认而不是回落整份设置，否则升级会清掉用户的既有偏好。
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
  return {
    questionType: oneOf(data.questionType, QUESTION_TYPES, d.questionType),
    difficulty: oneOf(data.difficulty, DIFFICULTIES, d.difficulty),
    modes: modes.length ? modes : [...d.modes],
    display: oneOf(data.display, DISPLAYS, d.display),
    keyboardRange: oneOf(data.keyboardRange, RANGES, fallbackRange),
    questionCount: isValidCount(data.questionCount)
      ? data.questionCount
      : d.questionCount,
    progressionStyle: oneOf(data.progressionStyle, STYLES, d.progressionStyle),
  };
}

export const quizSettingsPersisted = createPersisted<QuizSettings>({
  key: QUIZ_SETTINGS_KEY,
  version: 1,
  defaults: () => ({
    ...DEFAULT_QUIZ_SETTINGS,
    modes: [...DEFAULT_QUIZ_SETTINGS.modes],
    keyboardRange: defaultKeyboardRange(),
  }),
  // 旧格式是裸对象，没有 {v,data} 信封；字段校验由 merge 承担
  readLegacy: (raw) => (isObject(raw) ? { data: raw, version: 1 } : null),
  merge: (_defaults, data) => sanitizeQuizSettings(data),
});
