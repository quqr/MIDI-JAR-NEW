import type { QuizDifficulty } from "@/types";
import { catalogTypesFor } from "./catalog";

/** 识别/构成题按和弦类型难度分档；进行题的难度由 entry.level 决定 */
export type ChordTypeQuestionType = "recognition" | "construction";

export interface ValidatedPresets {
  byDifficulty: Record<QuizDifficulty, string[]>;
  all: string[];
}

export function getDifficultyTypes(
  type: ChordTypeQuestionType,
  difficulty: QuizDifficulty,
): string[] {
  return catalogTypesFor(type, difficulty);
}

export function getAllTypes(type: ChordTypeQuestionType): string[] {
  return (["easy", "intermediate", "expert"] as const).flatMap((difficulty) =>
    getDifficultyTypes(type, difficulty),
  );
}

/**
 * 难度与类型池统一来自 chordCatalog（单一事实来源）。
 * 保留该函数名以兼容抽题器调用：返回结构与旧版一致。
 */
export function validatePresets(
  type: ChordTypeQuestionType,
): ValidatedPresets {
  const byDifficulty = {
    easy: getDifficultyTypes(type, "easy"),
    intermediate: getDifficultyTypes(type, "intermediate"),
    expert: getDifficultyTypes(type, "expert"),
  };
  const all: string[] = [];
  for (const list of Object.values(byDifficulty)) {
    for (const chordType of list) {
      if (!all.includes(chordType)) all.push(chordType);
    }
  }
  return { byDifficulty, all };
}
