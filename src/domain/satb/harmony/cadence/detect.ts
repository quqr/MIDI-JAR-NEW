import { createSliceStructuralVoicingReader } from "../facts/writtenVoicing";
import {
  createDetectionContext,
  factsFor,
  type CadenceAnalysis,
} from "./context";
import {
  evidenceForPhrase,
  mergeCadenceCandidates,
  type CadenceCandidates,
} from "./candidate";
import { hasHarmonizedPhraseEnd, spansForPhrase } from "./detectSupport";
import {
  articulatedInteriorCadences,
  type PhraseEnding,
} from "./phraseEndCandidates";
import { detectDetachedTonicEnding } from "./detachedTonicEnding";
import {
  detectClosingTonicDecoration,
  detectClosingTonicPedal,
  detectClosingTonicRevoicing,
  detectTonicRearticulation,
} from "./closingTails";
import { detectStandardPhraseEnding } from "./phraseEnding";
import type { CadenceCandidate } from "./model";

/**
 * 终止式检测入口。
 * 来源：SATB-Master `harmony/cadence/detect.ts`（1065 行，已按职责拆分）。
 *
 * 本文件只保留「遍历乐句 → 收集候选 → 归并」的主流程；
 * 候选构造在 `phraseEndCandidates`，句末判定在 `phraseEnding`，
 * 收束尾巴在 `closingTails`，公共判定在 `detectSupport` 与 `keyScope`。
 */
export function detectCadences(
  analysis: CadenceAnalysis,
): readonly CadenceCandidate[] {
  const context = createDetectionContext(analysis);
  let structuralReader:
    | ReturnType<typeof createSliceStructuralVoicingReader>
    | undefined;
  const readStructural: ReturnType<
    typeof createSliceStructuralVoicingReader
  > = (index, identity) =>
    (structuralReader ??= createSliceStructuralVoicingReader(
      analysis.slices,
      analysis.project,
      context.metricAt,
    ))(index, identity);
  const candidates: CadenceCandidates = {
    ordinary: [],
    interior: [],
    tonicTails: [],
  };
  for (const phrase of analysis.phraseSegments) {
    if (phrase.confidence === "ambiguous") continue;
    const facts = spansForPhrase(analysis, phrase).map((span) =>
      factsFor(analysis, span, readStructural),
    );
    candidates.interior.push(
      ...articulatedInteriorCadences(phrase, facts, context),
    );

    const terminal = facts[facts.length - 1];
    if (!terminal || terminal.interpretationStatus !== "resolved") continue;
    if (detectDetachedTonicEnding(context, phrase, facts, terminal, candidates))
      continue;
    if (!hasHarmonizedPhraseEnd(context, phrase, terminal)) continue;

    const ending: PhraseEnding = {
      phrase,
      facts,
      terminal,
      previous: facts[facts.length - 2],
      previousPrevious: facts[facts.length - 3],
      phraseEvidence: evidenceForPhrase(phrase),
    };
    detectClosingTonicPedal(context, ending, candidates.tonicTails);
    detectClosingTonicRevoicing(context, ending, candidates.tonicTails);
    detectClosingTonicDecoration(context, ending, candidates.tonicTails);
    detectTonicRearticulation(context, ending, candidates.tonicTails);
    detectStandardPhraseEnding(context, ending, candidates);
  }
  return mergeCadenceCandidates(candidates);
}
