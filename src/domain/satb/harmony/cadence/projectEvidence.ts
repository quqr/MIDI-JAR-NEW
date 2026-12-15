import { analyzePhrases } from "../phrase/analyze";
import { phraseInputOf } from "../phrase/input";
import { buildHarmonySpans, buildSlices } from "../analysis/slices";
import type {
  AnalysisChord,
  AnalysisSlice,
  HarmonySpan,
  ProjectSnapshot,
} from "../analysis/types";
import type { SatbSession } from "../../model/session";
import { detectCadences } from "./detect";
import type { CadenceCandidate } from "./model";

/**
 * 由会话快照直接推出终止式候选及其分析输入。
 * 来源：SATB-Master `harmony/cadence/projectEvidence.ts`（逐条对照）。
 *
 * 乐句分析走 `phraseInputOf(session)` 的适配：目标会话把 `phraseBoundaries`
 * 放在根上，而移植的乐句算法按源项目的 `structure.phraseBoundaries` 读取。
 *
 * 返回与源实现相同的字段集：`buildHarmonyAnalysis` 还需要乐句分析、按声部音符、
 * 切片/和弦到区段的映射；终止式检测本身只用到其中一部分。
 *
 * `detectCadences` 只读取 `project / phraseSegments / slices / harmonySpans /
 * chordById`，多出来的字段在结构上兼容 `CadenceAnalysis`。
 */
export function cadenceInputs(project: ProjectSnapshot) {
  // 快照是深度只读；乐句输入只读取这几个字段，适配层不改写会话。
  const phraseAnalysis = analyzePhrases(
    phraseInputOf(project as unknown as SatbSession),
    { generateCandidates: false },
  );
  const { slices, notesByVoice } = buildSlices(project);
  const { harmonySpans, sliceSpanIds, chordSpanIds } =
    buildHarmonySpans(slices);
  const chordById: ReadonlyMap<string, AnalysisChord> = new Map(
    project.chordTrack.regions.map((chord) => [chord.id, chord] as const),
  );
  return {
    project,
    phraseSegments: phraseAnalysis.segments,
    phraseAnalysis,
    slices,
    notesByVoice,
    harmonySpans,
    sliceSpanIds,
    chordSpanIds,
    chordById,
  };
}

export type CadenceInputs = ReturnType<typeof cadenceInputs>;

/** 读实时终止证据：不克隆、不推断、不评估规则。 */
export function detectProjectCadences(
  project: ProjectSnapshot,
): readonly CadenceCandidate[] {
  return detectCadences(cadenceInputs(project));
}

export type { AnalysisSlice, HarmonySpan };
