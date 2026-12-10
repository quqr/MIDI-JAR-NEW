import type {
  KeyboardRange,
  ProgressionStyleChoice,
  QuizMode,
  QuizQuestionType,
} from "@/types";

export const QUESTION_TYPE_OPTIONS: readonly QuizQuestionType[] = [
  "recognition",
  "construction",
  "progression",
] as const;

export const DIFFICULTY_OPTIONS = ["easy", "intermediate", "expert"] as const;
export const MODE_OPTIONS = ["visual", "scrambled", "aural", "mix"] as const;
export const DISPLAY_OPTIONS = [
  "auto",
  "keyboard",
  "notation",
  "both",
] as const;
export const QUESTION_COUNT_OPTIONS = [5, 10, 20] as const;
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

export type QuizModeChoice = QuizMode | "mix";

export function resolveModes(selected: QuizModeChoice): QuizMode[] {
  if (selected === "mix") return ["visual", "scrambled", "aural"];
  return [selected];
}

export function modeOf(settingsModes: QuizMode[]): QuizModeChoice {
  return settingsModes.length > 1 ? "mix" : (settingsModes[0] ?? "visual");
}
