import type { KeySignatureConfig } from "@/helpers";
export type QuizMode = "visual" | "scrambled" | "aural";
export type QuizDifficulty = "easy" | "intermediate" | "expert";
export type KeyboardRange = "narrow" | "medium" | "wide";
export type DisplayMode = "keyboard" | "notation" | "both" | "auto";
export interface QuizSettings {
  difficulty: QuizDifficulty;
  modes: QuizMode[];
  display: DisplayMode;
  keyboardRange: KeyboardRange;
  questionCount: 5 | 10 | 20;
}
export interface QuizQuestion {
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
export interface QuizStats {
  total: number;
  correct: number;
  streak: number;
  bestStreak: number;
  timings: number[];
  correctSequence: boolean[];
}
export const DEFAULT_QUIZ_SETTINGS: QuizSettings = {
  difficulty: "easy",
  modes: ["visual"],
  display: "auto",
  keyboardRange: "medium",
  questionCount: 10,
};
