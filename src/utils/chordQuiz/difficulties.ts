import { getChord } from "@tonaljs/chord";
import type { QuizDifficulty } from "@/types";

/** 只有这两种题型按「和弦类型」分难度；进行题的难度由调性与长度决定 */
export type ChordTypeQuestionType = "recognition" | "construction";

export interface DifficultyPreset {
  labelKey: string;
  chordTypes: string[];
}

export type PresetTable = Record<QuizDifficulty, DifficultyPreset>;

/**
 * 难度预设按题型分组。
 *
 * 识别题按「类型复杂度」分档（历史行为，保持不变）；
 * 构成题按「音数」分档——构成题的难点是要点几个键，而不是认不认识这个类型。
 * 共用一张表会让入门档出现 4 音的 `7`，与「入门」的实际手感不符。
 */
export const DIFFICULTY_PRESETS: Record<ChordTypeQuestionType, PresetTable> = {
  recognition: {
    easy: {
      labelKey: "quiz.difficulty.easy",
      chordTypes: ["M", "m", "aug", "dim", "7"],
    },
    intermediate: {
      labelKey: "quiz.difficulty.intermediate",
      chordTypes: ["M7", "m7", "m7b5", "sus4", "6", "7sus4"],
    },
    expert: {
      labelKey: "quiz.difficulty.expert",
      chordTypes: ["9", "m9", "7b5", "dim7", "mMaj7", "9#11"],
    },
  },
  construction: {
    easy: {
      labelKey: "quiz.difficulty.easy",
      // 全部三音，适合第一次「数音」
      chordTypes: ["M", "m", "dim", "aug", "sus2", "sus4"],
    },
    intermediate: {
      labelKey: "quiz.difficulty.intermediate",
      // 四音：七和弦与六和弦
      chordTypes: ["7", "M7", "m7", "m7b5", "mMaj7", "6"],
    },
    expert: {
      labelKey: "quiz.difficulty.expert",
      // 五到六音，含变化音（7b5 只有 4 音，归进阶）
      chordTypes: ["9", "m9", "7#9", "9#11", "13", "m11"],
    },
  },
};

export function getAllTypes(type: ChordTypeQuestionType): string[] {
  return Array.from(
    new Set(
      Object.values(DIFFICULTY_PRESETS[type]).flatMap(
        (preset) => preset.chordTypes,
      ),
    ),
  );
}

export function getDifficultyTypes(
  type: ChordTypeQuestionType,
  difficulty: QuizDifficulty,
): string[] {
  return DIFFICULTY_PRESETS[type][difficulty].chordTypes;
}

export interface ValidatedPresets {
  byDifficulty: Record<QuizDifficulty, string[]>;
  all: string[];
}

/** 过滤掉 tonal 无法解析的类型，避免出题时抛异常 */
export function validatePresets(type: ChordTypeQuestionType): ValidatedPresets {
  const byDifficulty = {} as Record<QuizDifficulty, string[]>;
  const all: string[] = [];
  for (const difficulty of Object.keys(
    DIFFICULTY_PRESETS[type],
  ) as QuizDifficulty[]) {
    const valid: string[] = [];
    for (const chordType of DIFFICULTY_PRESETS[type][difficulty].chordTypes) {
      try {
        getChord(chordType, "C");
        valid.push(chordType);
        if (!all.includes(chordType)) all.push(chordType);
      } catch {
        console.warn(`[ChordQuiz] 忽略无法解析的和弦类型: ${chordType}`);
      }
    }
    byDifficulty[difficulty] = valid;
  }
  return { byDifficulty, all };
}
