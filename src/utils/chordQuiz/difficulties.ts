import { getChord } from "@tonaljs/chord";
import type { QuizDifficulty } from "@/types";
export interface DifficultyPreset {
  labelKey: string;
  chordTypes: string[];
}
export const DIFFICULTY_PRESETS: Record<QuizDifficulty, DifficultyPreset> = {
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
};
export function getAllTypes(): string[] {
  return Array.from(
    new Set(
      Object.values(DIFFICULTY_PRESETS).flatMap((preset) => preset.chordTypes),
    ),
  );
}
export function getDifficultyTypes(difficulty: QuizDifficulty): string[] {
  return DIFFICULTY_PRESETS[difficulty].chordTypes;
}
export interface ValidatedPresets {
  byDifficulty: Record<QuizDifficulty, string[]>;
  all: string[];
}
export function validatePresets(): ValidatedPresets {
  const byDifficulty = {} as Record<QuizDifficulty, string[]>;
  const all: string[] = [];
  for (const difficulty of Object.keys(
    DIFFICULTY_PRESETS,
  ) as QuizDifficulty[]) {
    const valid: string[] = [];
    for (const type of DIFFICULTY_PRESETS[difficulty].chordTypes) {
      try {
        getChord(type, "C");
        valid.push(type);
        if (!all.includes(type)) all.push(type);
      } catch {
        console.warn(`[ChordQuiz] 忽略无法解析的和弦类型: ${type}`);
      }
    }
    byDifficulty[difficulty] = valid;
  }
  return { byDifficulty, all };
}
