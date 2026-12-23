import type {
  KeyboardRange,
  PracticeMode,
  ProgressionStyleChoice,
  QuizQuestionCount,
} from "@/types";

export const PRACTICE_MODE_OPTIONS: readonly PracticeMode[] = [
  "mixed",
  "notes",
  "omit",
  "avoid",
  "progression",
] as const;

export const DIFFICULTY_OPTIONS = ["easy", "intermediate", "expert"] as const;

export const NOTES_DISPLAY_OPTIONS = ["name", "aural"] as const;

export const QUESTION_COUNT_OPTIONS: readonly QuizQuestionCount[] = [
  10,
  20,
  30,
  "unlimited",
] as const;

export const RANGE_OPTIONS: readonly KeyboardRange[] = [
  "narrow",
  "medium",
  "wide",
] as const;

export const PROGRESSION_STYLE_OPTIONS: readonly ProgressionStyleChoice[] = [
  "mix",
  "pop",
  "classical",
  "jazz",
  "blues",
] as const;
