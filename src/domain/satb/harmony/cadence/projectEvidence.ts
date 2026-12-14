import { analyzePhrases } from "../phrase/analyze";
import { phraseInputOf } from "../phrase/input";
import { buildHarmonySpans, buildSlices } from "../analysis/slices";
import type {
  AnalysisChord,
  AnalysisSlice,
  HarmonySpan,
  ProjectSnapshot,
} from "../analysis/types";
import { detectCadences } from "./detect";
import type { CadenceAnalysis } from "./context";
import type { SatbSession } from "../../model/session";
import type { CadenceCandidate } from "./model";

/**
 * 由会话快照直接推出终止式候选。
 * 来源：SATB-Master `harmony/cadence/projectEvidence.ts`（逐条对照）。
 *
 * 乐句分析走 `phraseInputOf(session)` 的适配：目标会话把 `phraseBoundaries`
 * 放在根上，而移植的乐句算法按源项目的 `structure.phraseBoundaries` 读取。
 *
 * 源实现把 `notesByVoice` / `sliceSpanIds` / `chordSpanIds` 一并返回；
 * 终止式检测只用到 project / slices / harmonySpans / chordById，
 * 目标侧按「最小可用」返回，未使用的中介结果不再外泄（见计划 §4 的收敛原则）。
 */
export function cadenceInputs(project: ProjectSnapshot): CadenceAnalysis {
  // 快照是深度只读；乐句输入只读取这几个字段，适配层不改写会话。
  const phraseAnalysis = analyzePhrases(
    phraseInputOf(project as unknown as SatbSession),
    { generateCandidates: false },
  );
  const { slices } = buildSlices(project);
  const { harmonySpans } = buildHarmonySpans(slices);
  const chordById: ReadonlyMap<string, AnalysisChord> = new Map(
    project.chordTrack.regions.map((chord) => [chord.id, chord] as const),
  );
  return {
    project,
    phraseSegments: phraseAnalysis.segments,
    slices,
    harmonySpans,
    chordById,
  };
}

/** 读实时终止证据：不克隆、不推断、不评估规则。 */
export function detectProjectCadences(
  project: ProjectSnapshot,
): readonly CadenceCandidate[] {
  return detectCadences(cadenceInputs(project));
}

export type { AnalysisSlice, HarmonySpan };
