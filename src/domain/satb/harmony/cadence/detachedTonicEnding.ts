import type { PhraseSegment } from "../phrase";
import { dominantApproach } from "./approach";
import {
  back,
  candidate,
  evidenceForPhrase,
  type CadenceCandidates,
} from "./candidate";
import {
  factsFor,
  isFifthDegreeDominant,
  type CadenceDetectionContext,
} from "./context";
import {
  detachedSparseTonicEvidence,
  octaveTonicEndingEvidence,
} from "./authenticEndings";
import {
  deceptiveRepriseCandidate,
  precedingDetachedDeception,
} from "./deceptiveReprise";
import type { AnalysisSlice } from "../analysis/types";
import type { CadenceEvidence, CadenceSpanFacts } from "./model";

/**
 * 乐句末尾落在「无和弦标记的顿奏音」上的收束。
 * 来源：SATB-Master `harmony/cadence/detect.ts` 第 603–661 行。
 */

export function sparseRepriseCandidate(
  { analysis, measureFor }: CadenceDetectionContext,
  preparation: CadenceSpanFacts,
  dominant: CadenceSpanFacts,
  arrival: AnalysisSlice,
  proof: CadenceEvidence,
) {
  const phrases = analysis.phraseSegments;
  const cuts = phrases.slice(1);
  if (
    phrases[0]?.fromTick !== 0 ||
    phrases.some((segment) => segment.confidence === "ambiguous") ||
    cuts.some(
      ({ startBoundary }) =>
        startBoundary?.source !== "inferred" || startBoundary.stale,
    )
  )
    return;
  const prior = analysis.harmonySpans
    .filter((span) => span.toTick <= preparation.span.fromTick)
    .map((span) => factsFor(analysis, span));
  const earlier = precedingDetachedDeception(
    analysis,
    0,
    prior,
    { preparation, dominant, arrival, proof },
    measureFor,
    cuts.map((segment) => segment.fromTick),
  );
  if (!earlier) return;
  const owner = phrases.find(
    (segment) =>
      segment.fromTick <= earlier.dominant.span.fromTick &&
      earlier.vi.span.toTick <= segment.toTick,
  );
  return owner && deceptiveRepriseCandidate(owner, earlier);
}

/** 句末之后的顿奏主音收束：稀疏三音或八度齐奏，落在无和弦标记的音符上。
 * 返回真正加入候选则为 true，调用方据此跳过常规句末判定。 */
export function detectDetachedTonicEnding(
  context: CadenceDetectionContext,
  phrase: PhraseSegment,
  facts: readonly CadenceSpanFacts[],
  terminal: CadenceSpanFacts,
  candidates: CadenceCandidates,
) {
  const { analysis, measureFor, metricAt, writtenBeatAt, gapEvidence } =
    context;
  if (
    phrase.toTick !== analysis.project.lengthTicks ||
    !(terminal.span.toTick < phrase.toTick) ||
    !isFifthDegreeDominant(terminal)
  )
    return false;

  const preparation = back(facts, 2);
  const lastIndex =
    terminal.span.sliceIndices[terminal.span.sliceIndices.length - 1]!;
  const next = analysis.slices[lastIndex + 1];
  const detached = next && Object.keys(next.notes).length === 0;
  const landing = detached ? analysis.slices[lastIndex + 2] : next;
  const metric = landing && metricAt(landing.tick);
  if (!landing || metric?.confidence !== "certain") return false;

  let evidence: CadenceEvidence | undefined;
  if (detached && preparation) {
    evidence = detachedSparseTonicEvidence(
      preparation,
      terminal,
      landing,
      analysis.slices,
      writtenBeatAt(terminal.span.fromTick),
      measureFor(landing.tick)?.startTick,
    );
  } else if (
    !detached &&
    phrase.confidence === "certain" &&
    metric.role === "downbeat" &&
    landing.tick === terminal.span.toTick &&
    landing.endTick - landing.tick >= (writtenBeatAt(landing.tick) ?? Infinity)
  ) {
    const octave = octaveTonicEndingEvidence(
      terminal,
      analysis.slices[lastIndex],
      landing,
    );
    if (
      octave &&
      !analysis.slices
        .slice(landing.index + 1)
        .some((slice) => Object.keys(slice.notes).length)
    )
      evidence = octave;
  }
  if (!evidence) return false;

  const { ordinary, interior, tonicTails } = candidates;
  if (
    detached &&
    preparation &&
    !ordinary.length &&
    !interior.length &&
    !tonicTails.length
  ) {
    const earlier = sparseRepriseCandidate(
      context,
      preparation,
      terminal,
      landing,
      evidence,
    );
    if (earlier) ordinary.push(earlier);
  }
  const approach = detached
    ? undefined
    : dominantApproach(facts, facts.length - 1, gapEvidence);
  const support: CadenceEvidence[] = [
    evidenceForPhrase(phrase),
    ...(approach?.evidence ?? []),
    evidence,
    { code: "bass-formula", value: "低音 5 -> 1" },
  ];
  if (!detached)
    support.push({
      code: "metric-support",
      value: "小节强拍齐起，区间止于所见音符释放",
    });
  ordinary.push(
    candidate(phrase, "full", approach?.path ?? [terminal], support, {
      form: "authentic",
      completion: "perfect",
      confidenceCap: "probable",
      unharmonizedLanding: landing,
    }),
  );
  return true;
}
