import { SATB_PPQ } from "../../model/constants";
import { compareMetricStrength } from "../../model/metric";
import { ticksPerBeat } from "../../model/time";
import { beginsInsideManualCut, dominantApproach } from "./approach";
import { back } from "./candidate";
import {
  connectionIsValid,
  isFifthDegreeDominant,
  isRootPosition,
  sameKey,
  writtenBassMatches,
  type CadenceDetectionContext,
} from "./context";
import {
  closingTonicDecorationEvidence,
  closingTonicPedalEvidence,
  closingTonicRevoicingEvidence,
} from "./authenticEndings";
import { writtenKeyAtTick } from "../facts/span";
import { followsTonicRevoicingRelease } from "./detectSupport";
import { authenticCadence, type PhraseEnding } from "./phraseEndCandidates";
import { completionFor } from "./candidate";
import type { CadenceCandidate, CadenceSpanFacts } from "./model";

/**
 * 收束主音的尾巴候选：踏板、重配、装饰、重起。
 * 来源：SATB-Master `harmony/cadence/detect.ts` 第 677–757、823–846 行。
 */

export function detectClosingTonicPedal(
  { analysis, measureFor, gapEvidence }: CadenceDetectionContext,
  {
    phrase,
    facts,
    terminal,
    previous,
    previousPrevious,
    phraseEvidence,
  }: PhraseEnding,
  tonicTails: CadenceCandidate[],
) {
  const dominant = back(facts, 5);
  const arrival = back(facts, 4);
  if (
    !dominant ||
    !arrival ||
    !previousPrevious ||
    !previous ||
    !isFifthDegreeDominant(dominant) ||
    !connectionIsValid(dominant, arrival)
  )
    return;

  const bar = measureFor(arrival.span.fromTick);
  if (
    bar?.startTick !== arrival.span.fromTick ||
    !(terminal.span.toTick <= bar.endTick)
  )
    return;
  const evidence = closingTonicPedalEvidence(
    dominant,
    arrival,
    previousPrevious,
    previous,
    terminal,
    analysis.slices,
    ticksPerBeat(SATB_PPQ, bar.denominator),
  );
  if (!evidence) return;

  const approach = dominantApproach(facts, facts.length - 5, gapEvidence);
  tonicTails.push(
    authenticCadence(phrase, approach, arrival, phraseEvidence, undefined, {
      path: [previousPrevious, previous, terminal],
      evidence,
    }),
  );
}

export function detectClosingTonicRevoicing(
  {
    analysis,
    measureFor,
    metricAt,
    writtenBeatAt,
    gapEvidence,
  }: CadenceDetectionContext,
  {
    phrase,
    facts,
    terminal,
    previous,
    previousPrevious: arrival,
    phraseEvidence,
  }: PhraseEnding,
  tonicTails: CadenceCandidate[],
) {
  const dominant = back(facts, 4);
  if (
    !dominant ||
    !arrival ||
    !previous ||
    !isFifthDegreeDominant(dominant) ||
    !connectionIsValid(dominant, arrival)
  )
    return;

  const beat = writtenBeatAt(previous.span.fromTick);
  const bar = measureFor(arrival.span.fromTick);
  const sourceKeyEvent = dominant.boundarySlice?.key.id;
  const withinKeyEvent = (item: CadenceSpanFacts) =>
    item.span.sliceIndices.every(
      (index) => analysis.slices[index].key.id === sourceKeyEvent,
    );
  if (
    !beat ||
    bar?.startTick !== arrival.span.fromTick ||
    compareMetricStrength(
      metricAt(previous.span.fromTick),
      metricAt(arrival.span.fromTick),
    ) !== "weaker" ||
    !withinKeyEvent(dominant) ||
    beginsInsideManualCut(phrase, dominant) ||
    !followsTonicRevoicingRelease(
      analysis.slices,
      terminal,
      phrase.endBoundary,
      writtenBeatAt(terminal.span.toTick - 1),
    )
  )
    return;

  const evidence = closingTonicRevoicingEvidence(
    dominant,
    arrival,
    previous,
    terminal,
    analysis.slices,
    beat,
  );
  if (!evidence) return;

  const approach = dominantApproach(
    facts,
    facts.length - 4,
    gapEvidence,
    (item) => withinKeyEvent(item) && !beginsInsideManualCut(phrase, item),
  );
  tonicTails.push(
    authenticCadence(phrase, approach, arrival, phraseEvidence, undefined, {
      path: [previous, terminal],
      evidence,
    }),
  );
}

export function detectClosingTonicDecoration(
  { analysis, measureFor, metricAt, gapEvidence }: CadenceDetectionContext,
  {
    phrase,
    facts,
    terminal,
    previous: arrival,
    previousPrevious: dominant,
    phraseEvidence,
  }: PhraseEnding,
  tonicTails: CadenceCandidate[],
) {
  if (
    !dominant ||
    !arrival ||
    !isFifthDegreeDominant(dominant) ||
    !connectionIsValid(dominant, arrival) ||
    !(arrival.span.toTick < terminal.span.fromTick) ||
    beginsInsideManualCut(phrase, dominant) ||
    !sameKey(arrival.key, writtenKeyAtTick(analysis, arrival.span.fromTick))
  )
    return;

  const bar = measureFor(arrival.span.fromTick);
  if (
    bar?.startTick !== arrival.span.fromTick ||
    !(terminal.span.toTick <= bar.endTick) ||
    !followsTonicRevoicingRelease(
      analysis.slices,
      terminal,
      phrase.endBoundary,
      ticksPerBeat(SATB_PPQ, bar.denominator),
    )
  )
    return;

  const evidence = closingTonicDecorationEvidence(
    dominant,
    arrival,
    terminal,
    analysis.slices,
    metricAt,
    ticksPerBeat(SATB_PPQ, bar.denominator),
  );
  if (!evidence) return;

  const approach = dominantApproach(
    facts,
    facts.length - 3,
    gapEvidence,
    (item) =>
      !beginsInsideManualCut(phrase, item) &&
      item.span.sliceIndices.every((index) =>
        sameKey(analysis.slices[index].key, arrival.boundarySlice?.key),
      ),
  );
  tonicTails.push(
    authenticCadence(phrase, approach, arrival, phraseEvidence, undefined, {
      path: [terminal],
      evidence,
    }),
  );
}

/** 较弱拍上的主和弦重起：保留首次结构落主，把重配接到实际释放。 */
export function detectTonicRearticulation(
  { measureFor, metricAt, gapEvidence }: CadenceDetectionContext,
  { phrase, facts, terminal, phraseEvidence }: PhraseEnding,
  tails: CadenceCandidate[],
) {
  if (
    !terminal.isTonic ||
    !isRootPosition(terminal) ||
    !writtenBassMatches(terminal)
  )
    return;
  let index = facts.length - 1;
  while (
    index > 0 &&
    facts[index - 1].isTonic &&
    connectionIsValid(facts[index - 1], facts[index]) &&
    writtenBassMatches(facts[index - 1]) &&
    !facts[index - 1].span.semantics?.cadenceRole &&
    compareMetricStrength(
      metricAt(facts[index].span.fromTick),
      metricAt(facts[index - 1].span.fromTick),
    ) === "weaker"
  )
    index--;
  if (index >= facts.length - 1 || index === 0) return;
  const dominant = facts[index - 1],
    arrival = facts[index];
  if (
    isRootPosition(arrival) ||
    !completionFor(dominant, arrival) ||
    !connectionIsValid(dominant, arrival) ||
    beginsInsideManualCut(phrase, dominant) ||
    measureFor(arrival.span.fromTick)?.startTick !== arrival.span.fromTick ||
    !arrival.boundarySlice?.attackVoiceIds.includes("bass") ||
    !arrival.boundarySlice.attackVoiceIds.includes("soprano")
  )
    return;
  const approach = dominantApproach(
    facts,
    index - 1,
    gapEvidence,
    (item) => !beginsInsideManualCut(phrase, item),
  );
  tails.push(
    authenticCadence(phrase, approach, arrival, phraseEvidence, undefined, {
      path: facts.slice(index + 1),
      evidence: {
        code: "closing-tonic-revoicing",
        value: "保留首次结构落主，较弱拍主和弦重配至实际释放",
      },
    }),
  );
}
