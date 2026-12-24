import { Chord } from "tonal";
import type { DrillQuestion } from "@/types";
import { findChordTypeByNotes } from "./chordRules";
import {
  generateAvoidQuestion,
  generateNotesQuestion,
  generateOmitQuestion,
} from "./drills";

export interface SingleChordPractice {
  /** 与词典/检测结果一致的规范和弦符号 */
  symbol: string;
  root: string;
  chordType: string;
  chordNotes: string[];
}

/** 解析当前和弦对应的目录类型；目录外的和弦返回 null。 */
export function resolveSingleChordPractice(
  chordName: string,
): SingleChordPractice | null {
  const chord = Chord.get(chordName);
  if (chord.empty || !chord.tonic || chord.notes.length === 0) return null;
  const chordType = findChordTypeByNotes(chord.tonic, chord.notes);
  if (!chordType) return null;
  return {
    symbol: chord.symbol || chordName,
    root: chord.tonic,
    chordType,
    chordNotes: [...chord.notes],
  };
}

export function isSingleChordPracticeSupported(chordName: string): boolean {
  return resolveSingleChordPractice(chordName) !== null;
}

/**
 * 只为当前和弦生成 notes / omit / avoid 各一题，不进入题库抽题。
 * 题面 symbol 统一使用传入和弦的规范符号，保证与查看的和弦一致。
 */
export function createSingleChordQuestions(
  chordName: string,
  firstId = 0,
): DrillQuestion[] | null {
  const practice = resolveSingleChordPractice(chordName);
  if (!practice) return null;
  const base = {
    difficulty: "all" as const,
    root: practice.root,
    chordType: practice.chordType,
  };
  const rng = () => 0;
  const notes = generateNotesQuestion(base, firstId, rng);
  const omit = generateOmitQuestion(
    { ...base, variant: "omit" },
    firstId + 1,
    rng,
  );
  const avoid = generateAvoidQuestion(base, firstId + 2, rng);
  const list = [notes, omit, avoid].filter(
    (q): q is DrillQuestion => q !== null,
  );
  if (list.length !== 3) return null;
  return list.map((q): DrillQuestion => ({ ...q, symbol: practice.symbol }));
}
