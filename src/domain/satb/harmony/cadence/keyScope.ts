import {
  chordIdentityInversion,
  chordIdentityToneSpellings,
  type KeyReference,
} from "../../model/chord";
import {
  leadingTonePitchClass,
  pitchClassEquals,
  scaleDegreePitchClass,
} from "../../model/pitch";
import type { MetricPosition } from "../../model/metric";
import type { MeasureInfo } from "../../model/time";
import { SATB_PPQ } from "../../model/constants";
import type {
  AnalysisChord,
  AnalysisSlice,
  HarmonySpan,
} from "../analysis/types";
import { crossesTonalBoundary } from "../facts/localTonality";
import { spanEndpointSlice } from "../facts/span";
import {
  connectionIsValid,
  type CadenceAnalysis,
  factsFor,
  isFifthDegreeDominant,
  isRootPosition,
  predominant,
  resolvesLeadingTone,
  sameKey,
  writtenBassMatches,
} from "./context";
import { completionFor, hasBassFormula } from "./candidate";
import { hasWrittenAuthenticAnchor } from "./authenticEndings";
import {
  continuesThroughParallelTonic,
  isWrittenAuxiliaryReturn,
} from "./phraseEndings";
import {
  dominantLandingGapEvidence,
  detachedAuthenticEvidence,
  stagedTonicArrivalEvidence,
  tonicBassSuspensionEvidence,
} from "./authenticEndings";
import type { CadenceEvidence, CadenceSpanFacts } from "./model";

/**
 * 局部调性下的收束许可、正格尾巴锚点与主落点空隙证据。
 * 来源：SATB-Master `harmony/cadence/detect.ts` 第 307–389、567–586、759–821 行。
 */

export function isImperfectPlagalClosing(
  source: CadenceSpanFacts,
  target: CadenceSpanFacts,
  lastSourceSlice: AnalysisSlice | undefined,
) {
  const sourceChord = source.chord;
  const targetChord = target.chord;
  const isTriad = ({ identity: { structure } }: AnalysisChord) =>
    structure.kind === "tertian" &&
    (structure.quality === "major" || structure.quality === "minor") &&
    structure.extensions.length === 0 &&
    structure.alterations.length === 0;
  if (
    !sourceChord ||
    !targetChord ||
    !isTriad(sourceChord) ||
    !isTriad(targetChord) ||
    source.degree !== 4 ||
    !pitchClassEquals(
      sourceChord.identity.root,
      scaleDegreePitchClass(source.key, 4),
    ) ||
    !pitchClassEquals(targetChord.identity.root, target.key.tonic) ||
    !writtenBassMatches(source) ||
    !writtenBassMatches(target) ||
    !isRootPosition(target)
  )
    return false;

  const inversion = chordIdentityInversion(sourceChord.identity);
  if (inversion !== 0 && inversion !== 1) return false;
  const arrival = target.boundarySlice;
  const soprano = arrival?.notes.soprano;
  const precedingSoprano = lastSourceSlice?.notes.soprano;
  const precedingBass = lastSourceSlice?.notes.bass;
  if (
    !soprano ||
    !precedingSoprano ||
    !precedingBass ||
    !pitchClassEquals(precedingBass.pitch, sourceChord.identity.bass) ||
    soprano.startTick !== target.span.fromTick ||
    arrival?.notes.bass?.startTick !== target.span.fromTick ||
    pitchClassEquals(soprano.pitch, precedingSoprano.pitch)
  )
    return false;

  const [root, third, fifth] = chordIdentityToneSpellings(targetChord.identity);
  return (
    pitchClassEquals(soprano.pitch, third) ||
    pitchClassEquals(soprano.pitch, fifth) ||
    (inversion === 1 && pitchClassEquals(soprano.pitch, root))
  );
}

export function isAuthenticTailDominant(
  dominant: CadenceSpanFacts,
  slices: readonly AnalysisSlice[],
  localPlagalKey?: KeyReference,
) {
  if (!isFifthDegreeDominant(dominant)) return false;
  if (!localPlagalKey) return true;
  const frame = spanEndpointSlice(slices, dominant.span, "last")!;
  const leading = leadingTonePitchClass(localPlagalKey);
  return (
    frame &&
    Object.values(frame.notes).some(
      (note) => !note.nonChordToneRole && pitchClassEquals(note.pitch, leading),
    )
  );
}

export function hasAuthenticTailAnchor(
  analysis: CadenceAnalysis,
  subdominant: CadenceSpanFacts,
  measureFor: (tick: number) => MeasureInfo | undefined,
  localPlagalKey?: KeyReference,
) {
  const spans = analysis.harmonySpans;
  const sourceIndex = spans.findIndex(
    (span) => span.id === subdominant.span.id,
  );
  const sourceSpan = spans[sourceIndex];
  const hasSilence = (span: HarmonySpan) =>
    span.sliceIndices.some(
      (sliceIndex) =>
        Object.keys(analysis.slices[sliceIndex].notes).length === 0,
    );
  if (!sourceSpan || hasSilence(sourceSpan)) return false;

  let following = localPlagalKey
    ? { ...subdominant, key: localPlagalKey }
    : factsFor(analysis, sourceSpan);
  for (let index = sourceIndex - 1; index >= 0; index--) {
    const span = spans[index];
    if (span.toTick !== following.span.fromTick || hasSilence(span))
      return false;
    const preceding = factsFor(analysis, span);
    if (
      !connectionIsValid(preceding, following) ||
      (!sameKey(subdominant.key, subdominant.writtenKey) &&
        crossesTonalBoundary(
          analysis.project,
          preceding.span.fromTick,
          following.span.fromTick,
        ))
    )
      return false;

    if (
      isAuthenticTailDominant(preceding, analysis.slices, localPlagalKey) &&
      following.isTonic
    ) {
      if (following.span.toTick === sourceSpan.fromTick) return true;
      const onset = following.span.fromTick;
      const end = following.span.toTick;
      const measure = measureFor(onset);
      const sustainedTonic =
        measure?.startTick === onset && end >= measure.endTick;
      const closesPhrase = analysis.phraseSegments.some(
        (phrase) =>
          phrase.confidence !== "ambiguous" &&
          onset < phrase.toTick &&
          phrase.toTick <= end,
      );
      return (
        (sustainedTonic || closesPhrase) &&
        isRootPosition(following) &&
        Boolean(writtenBassMatches(preceding) && writtenBassMatches(following))
      );
    }
    if (
      !preceding.isTonic &&
      !(preceding.isSubdominant && preceding.degree === 4)
    )
      return false;
    following = preceding;
  }
  return false;
}

export function isSubmediant(fact: CadenceSpanFacts) {
  return fact.family === "tonic" && fact.degree === 6;
}

export function continuesSubmediant(
  left: CadenceSpanFacts,
  right: CadenceSpanFacts,
) {
  return (
    isSubmediant(left) &&
    isSubmediant(right) &&
    connectionIsValid(left, right) &&
    left.chord &&
    right.chord &&
    pitchClassEquals(left.chord.identity.root, right.chord.identity.root)
  );
}

export function halfEndingContinuesThroughPivot(
  analysis: CadenceAnalysis,
  previous: CadenceSpanFacts | undefined,
  terminal: CadenceSpanFacts,
  writtenBeatAt: (tick: number) => number | undefined,
) {
  if (
    !previous ||
    !isFifthDegreeDominant(previous) ||
    !isFifthDegreeDominant(terminal) ||
    !connectionIsValid(previous, terminal)
  )
    return false;
  const index = analysis.harmonySpans.findIndex(
    (span) =>
      span.id === terminal.span.id && span.toTick === terminal.span.toTick,
  );
  if (index < 0) return false;
  const next = analysis.harmonySpans[index + 1],
    after = analysis.harmonySpans[index + 2];
  if (
    !next ||
    !after ||
    analysis.project.phraseBoundaries.some(
      (boundary) =>
        boundary.source === "manual" &&
        terminal.span.toTick < boundary.tick &&
        boundary.tick <= after.fromTick,
    )
  )
    return false;
  const pivot = factsFor(analysis, next),
    onward = factsFor(analysis, after);
  return (
    pivot.isTonic &&
    isFifthDegreeDominant(onward) &&
    continuesThroughParallelTonic(
      previous,
      terminal,
      pivot,
      onward,
      analysis.slices,
      writtenBeatAt,
    )
  );
}

export function allowsPhraseEndingInKey(
  {
    facts,
    terminal,
    previous,
    previousPrevious,
  }: {
    facts: readonly CadenceSpanFacts[];
    terminal: CadenceSpanFacts;
    previous?: CadenceSpanFacts;
    previousPrevious?: CadenceSpanFacts;
  },
  connectsToTerminal: boolean | CadenceEvidence | undefined,
  slices: readonly AnalysisSlice[],
) {
  if (sameKey(terminal.key, terminal.writtenKey)) return true;
  const localLink = (left: CadenceSpanFacts, right: CadenceSpanFacts) =>
    connectionIsValid(left, right) && !right.hardBoundaryBefore;

  // 单个应用标记可以是主音化；局部 V–I 需要低音公式，或已独立建立同调准备。
  if (isFifthDegreeDominant(terminal)) {
    const established = facts
      .slice(0, -1)
      .reduceRight<{
        next: CadenceSpanFacts;
        found: boolean;
        stopped: boolean;
      }>(
        (state, fact) =>
          state.found || state.stopped
            ? state
            : !localLink(fact, state.next)
              ? { ...state, stopped: true }
              : {
                  next: fact,
                  found:
                    fact.isTonic === true ||
                    predominant(fact) ||
                    fact.isCadential64,
                  stopped: false,
                },
        { next: terminal, found: false, stopped: false },
      );
    return established.found && Boolean(writtenBassMatches(terminal));
  }
  if (
    !previous ||
    !terminal.isTonic ||
    terminal.hardBoundaryBefore ||
    !connectsToTerminal
  )
    return false;
  if (previous.isSubdominant && previousPrevious?.isTonic) {
    // S–I 尾巴可以在已证明的正格锚点之后结束局部乐句；
    // 借用的下属或单纯的应用标记不能建立它。
    const dominant = facts[facts.length - 4];
    if (
      !dominant ||
      !isFifthDegreeDominant(dominant) ||
      !localLink(dominant, previousPrevious) ||
      !localLink(previousPrevious, previous) ||
      !hasBassFormula(dominant, previousPrevious, 5, 1) ||
      !writtenBassMatches(previous) ||
      !writtenBassMatches(terminal)
    )
      return false;
    return (
      (!previous.span.semantics?.cadenceRole &&
        hasBassFormula(previous, terminal, 4, 1)) ||
      (hasWrittenAuthenticAnchor(dominant, previousPrevious, slices) &&
        isWrittenAuxiliaryReturn(previousPrevious, previous, terminal, slices))
    );
  }
  if (!isFifthDegreeDominant(previous)) return false;
  // 原位局部属可以通过转位保持其功能；实写导音在主/主六上的解决确认局部中心。
  if (
    previousPrevious &&
    isFifthDegreeDominant(previousPrevious) &&
    isRootPosition(previousPrevious) &&
    localLink(previousPrevious, previous) &&
    writtenBassMatches(previousPrevious) &&
    completionFor(previous, terminal) === "imperfect" &&
    terminal.boundarySlice &&
    resolvesLeadingTone(
      spanEndpointSlice(slices, previous.span, "last")!,
      terminal.boundarySlice,
      terminal.key.tonic,
    )
  )
    return true;
  const rootPositionClosure =
    isRootPosition(previous) &&
    isRootPosition(terminal) &&
    hasBassFormula(previous, terminal, 5, 1);
  const fourth = facts[facts.length - 4];
  const establishedInvertedClosure =
    previousPrevious &&
    localLink(previousPrevious, previous) &&
    (previousPrevious.isSubdominant ||
      (previousPrevious.isTonic &&
        fourth?.isDominant &&
        localLink(fourth, previousPrevious))) &&
    completionFor(previous, terminal) === "imperfect" &&
    (!isRootPosition(previous) || !isRootPosition(terminal));
  return rootPositionClosure || establishedInvertedClosure;
}

/** 主落点前的空隙证据链：属七空隙 → 三声部延留 → 主低音先到 → 顿奏正格。 */
export function tonicLandingGapEvidence(
  {
    analysis,
    metricAt,
    measureFor,
    writtenBeatAt,
  }: {
    analysis: CadenceAnalysis;
    metricAt: (tick: number) => MetricPosition | undefined;
    measureFor: (tick: number) => MeasureInfo | undefined;
    writtenBeatAt: (tick: number) => number | undefined;
  },
  {
    previousPrevious,
    previous,
    terminal,
  }: {
    previousPrevious?: CadenceSpanFacts;
    previous?: CadenceSpanFacts;
    terminal: CadenceSpanFacts;
  },
) {
  if (
    !previous ||
    !terminal.isTonic ||
    !isFifthDegreeDominant(previous) ||
    previous.interpretationStatus !== "resolved" ||
    !sameKey(previous.key, terminal.key) ||
    !(previous.span.toTick < terminal.span.fromTick) ||
    crossesTonalBoundary(
      analysis.project,
      previous.span.fromTick,
      terminal.span.fromTick,
    )
  )
    return;

  return (
    dominantLandingGapEvidence(
      previous,
      terminal,
      analysis.slices,
      metricAt,
      SATB_PPQ,
    ) ??
    tonicBassSuspensionEvidence(
      previous,
      terminal,
      analysis.slices,
      metricAt,
      writtenBeatAt(previous.span.toTick),
    ) ??
    stagedTonicArrivalEvidence(
      previous,
      terminal,
      analysis.slices,
      metricAt,
      writtenBeatAt(previous.span.toTick),
    ) ??
    detachedAuthenticEvidence(
      previousPrevious,
      previous,
      terminal,
      analysis.slices,
      writtenBeatAt(previous.span.fromTick),
      measureFor(terminal.span.fromTick)?.startTick,
    )
  );
}
