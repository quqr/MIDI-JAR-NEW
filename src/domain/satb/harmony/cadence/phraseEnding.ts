import { chordIdentityInversion, type KeyReference } from "../../model/chord";
import { pitchClassEquals } from "../../model/pitch";
import { compareMetricStrength } from "../../model/metric";
import { spanEndpointSlice } from "../facts/span";
import {
  back,
  candidate,
  completionFor,
  hasBassFormula,
  isDominantHalfEnding,
} from "./candidate";
import {
  connectionIsValid,
  isFifthDegreeDominant,
  isRootPosition,
  writtenBassMatches,
  type CadenceDetectionContext,
} from "./context";
import { dominantApproach, fullApproach, halfApproach } from "./approach";
import { halfLandingTick } from "./detectSupport";
import {
  allowsPhraseEndingInKey,
  hasAuthenticTailAnchor,
  halfEndingContinuesThroughPivot,
  isAuthenticTailDominant,
  continuesSubmediant,
  isImperfectPlagalClosing,
  tonicLandingGapEvidence,
} from "./keyScope";
import { dorianPlagalEnding, isWrittenAuxiliaryReturn } from "./phraseEndings";
import { authenticCadence, deceptiveCadence } from "./phraseEndCandidates";
import {
  deceptiveRepriseCandidate,
  precedingDetachedDeception,
} from "./deceptiveReprise";
import type { CadenceCandidates } from "./candidate";
import type { PhraseEnding } from "./phraseEndCandidates";
import type {
  CadenceCandidate,
  CadenceEvidence,
  CadenceSpanFacts,
} from "./model";

/**
 * 句末终止类型的判定：正格、变格、欺骗、半终止。
 * 来源：SATB-Master `harmony/cadence/detect.ts` 第 848–1024 行。
 */

export function detectAuthenticPhraseEnd(
  context: CadenceDetectionContext,
  {
    phrase,
    facts,
    terminal,
    previous,
    previousPrevious,
    phraseEvidence,
  }: PhraseEnding,
  landingGap: CadenceEvidence | undefined,
  connectsToTerminal: boolean | CadenceEvidence | undefined,
  ordinary: CadenceCandidate[],
) {
  const { analysis, measureFor, gapEvidence } = context;
  if (
    !previous ||
    !connectsToTerminal ||
    !previous.isDominant ||
    !terminal.isTonic
  )
    return;
  const dominantIndex = facts.length - 2;
  const approach = fullApproach(
    facts,
    dominantIndex,
    terminal,
    context,
    phrase,
    dominantApproach(facts, dominantIndex, gapEvidence),
  );
  if (
    landingGap?.code === "detached-dominant-to-tonic" &&
    previousPrevious &&
    terminal.boundarySlice
  ) {
    const earlier = precedingDetachedDeception(
      analysis,
      phrase.fromTick,
      facts.slice(0, -3),
      {
        preparation: previousPrevious,
        dominant: previous,
        arrival: terminal.boundarySlice,
        tonic: terminal,
        proof: landingGap,
      },
      measureFor,
    );
    if (earlier) ordinary.push(deceptiveRepriseCandidate(phrase, earlier));
  }
  ordinary.push(
    authenticCadence(phrase, approach, terminal, phraseEvidence, landingGap),
  );
}

function authenticCadenceBeforePlagalTail(
  context: CadenceDetectionContext,
  { phrase, facts, terminal, previousPrevious: firstTonic }: PhraseEnding,
  previous: CadenceSpanFacts,
  localPlagalKey: KeyReference | undefined,
) {
  const { analysis, measureFor, gapEvidence } = context;
  const dominant = back(facts, 4);
  const plagalSource = localPlagalKey
    ? { ...previous, key: localPlagalKey }
    : previous;
  if (
    !firstTonic?.isTonic ||
    !dominant ||
    !isAuthenticTailDominant(dominant, analysis.slices, localPlagalKey) ||
    !(
      previous.degree === 4 ||
      (previous.degree === 2 && hasBassFormula(previous, terminal, 4, 1))
    ) ||
    !writtenBassMatches(previous) ||
    !writtenBassMatches(terminal) ||
    !connectionIsValid(dominant, firstTonic) ||
    !connectionIsValid(firstTonic, plagalSource) ||
    completionFor(dominant, firstTonic) !== "perfect"
  )
    return;

  const onset = firstTonic.span.fromTick;
  const measure = measureFor(onset);
  const soprano = firstTonic.boundarySlice?.notes.soprano;
  const dominantIndex = facts.length - 4;
  const dominantPath = dominantApproach(facts, dominantIndex, gapEvidence);
  const preparation = dominantPath.path[0];
  const preparedPedal =
    preparation.isCadential64 &&
    previous.span.semantics?.cadenceRole === "pedal64" &&
    previous.chord &&
    pitchClassEquals(previous.chord.identity.bass, firstTonic.key.tonic);
  if (
    measure?.startTick !== onset ||
    soprano?.startTick !== onset ||
    !(
      firstTonic.span.toTick >= measure.endTick ||
      preparedPedal ||
      analysis.slices
        .filter(
          (slice) => onset <= slice.tick && slice.tick < terminal.span.toTick,
        )
        .every(
          (slice) =>
            slice.notes.soprano?.pitch.octave === soprano.pitch.octave &&
            pitchClassEquals(slice.notes.soprano.pitch, soprano.pitch),
        )
    )
  )
    return;

  const approach = fullApproach(
    facts,
    dominantIndex,
    firstTonic,
    context,
    phrase,
    dominantPath,
  );
  return authenticCadence(phrase, approach, firstTonic, {
    code: "metric-support",
    value: "小节强拍落主，正格收束后紧接句末补充变格",
    refs: [firstTonic.span.id, previous.span.id, terminal.span.id],
  });
}

export function detectPlagalPhraseEnd(
  context: CadenceDetectionContext,
  ending: PhraseEnding,
  dorianPlagal: ReturnType<typeof dorianPlagalEnding>,
  { ordinary, interior, tonicTails }: CadenceCandidates,
) {
  const { analysis, measureFor, metricAt } = context;
  const {
    phrase,
    terminal,
    previous,
    previousPrevious: firstTonic,
    phraseEvidence,
  } = ending;
  if (
    !previous ||
    !(
      dorianPlagal ||
      (connectionIsValid(previous, terminal) &&
        previous.isSubdominant &&
        terminal.isTonic)
    )
  )
    return false;

  // 借用的 IV 可以保留平行大调的标记，却在为小调主音服务。
  const localPlagalKey =
    dorianPlagal?.center === "local" ? terminal.key : undefined;
  const authentic = authenticCadenceBeforePlagalTail(
    context,
    ending,
    previous,
    localPlagalKey,
  );
  if (authentic) ordinary.push(authentic);

  const lastSourceSlice = spanEndpointSlice(
    analysis.slices,
    previous.span,
    "last",
  )!;
  const independent =
    dorianPlagal ||
    isImperfectPlagalClosing(previous, terminal, lastSourceSlice);
  if (
    independent &&
    !hasAuthenticTailAnchor(analysis, previous, measureFor, localPlagalKey)
  ) {
    const evidence: CadenceEvidence[] = [
      phraseEvidence,
      { code: "predominant-to-tonic", value: "句末独立变格收束 S -> T" },
      { code: "stable-ending", value: "末端主功能稳定" },
    ];
    if (dorianPlagal)
      evidence.push(
        {
          code: "dorian-plagal-ending",
          value:
            dorianPlagal.center === "local"
              ? "已确立的小调中心内，大下属原位落实小主"
              : "独立的小属至小主实奏确立多利亚中心，末端原位 IV–i",
        },
        { code: "bass-formula", value: "低音 4 -> 1" },
      );
    ordinary.push(
      candidate(phrase, "full", [previous, terminal], evidence, {
        form: "plagal",
        completion: dorianPlagal ? dorianPlagal.completion : "imperfect",
        confidenceCap: "probable",
      }),
    );
    return true;
  }
  if (
    firstTonic?.isTonic &&
    previous.degree === 4 &&
    phrase.endBoundary?.source !== "manual" &&
    connectionIsValid(firstTonic, previous) &&
    compareMetricStrength(
      metricAt(previous.span.fromTick),
      metricAt(firstTonic.span.fromTick),
    ) === "weaker" &&
    isWrittenAuxiliaryReturn(firstTonic, previous, terminal, analysis.slices) &&
    !hasAuthenticTailAnchor(analysis, previous, measureFor) &&
    ![ordinary, interior, tonicTails].some((candidates) =>
      candidates.some(
        (item) =>
          item.kind === "full" &&
          item.form === "authentic" &&
          item.confidence !== "ambiguous" &&
          item.toTick <= firstTonic.span.fromTick,
      ),
    )
  )
    return true;
  ordinary.push(
    candidate(
      phrase,
      "supplementary",
      [previous, terminal],
      [
        phraseEvidence,
        { code: "predominant-to-tonic", value: "当前调性 S -> T" },
        { code: "stable-ending", value: "末端主功能稳定" },
      ],
      { form: "plagal" },
    ),
  );
  return false;
}

export function detectDeceptivePhraseEnd(
  { gapEvidence }: CadenceDetectionContext,
  { phrase, facts, terminal, phraseEvidence }: PhraseEnding,
  ordinary: CadenceCandidate[],
) {
  if (terminal.family !== "tonic" || terminal.degree === 1) return;

  let landingIndex = facts.length - 1;
  while (
    landingIndex > 0 &&
    continuesSubmediant(facts[landingIndex - 1], facts[landingIndex])
  )
    landingIndex--;
  const ending = facts[landingIndex];
  const dominantIndex = landingIndex - 1;
  const dominant = facts[dominantIndex];
  if (
    dominant?.isDominant &&
    connectionIsValid(dominant, ending) &&
    (ending === terminal ||
      (isRootPosition(ending) && writtenBassMatches(ending)))
  ) {
    const approach = dominantApproach(facts, dominantIndex, gapEvidence);
    ordinary.push(
      deceptiveCadence(
        phrase,
        approach,
        facts.slice(landingIndex),
        phraseEvidence,
      ),
    );
  }
}

export function detectHalfPhraseEndings(
  context: CadenceDetectionContext,
  { phrase, facts, terminal, previous, phraseEvidence }: PhraseEnding,
  ordinary: CadenceCandidate[],
) {
  const { analysis, writtenBeatAt } = context;
  if (
    terminal.isSubdominant &&
    terminal.degree === 4 &&
    previous?.isTonic &&
    connectionIsValid(previous, terminal) &&
    terminal.chord &&
    chordIdentityInversion(terminal.chord.identity) === 0 &&
    writtenBassMatches(terminal) &&
    phrase.toTick < analysis.project.lengthTicks
  ) {
    ordinary.push(
      candidate(
        phrase,
        "half",
        [previous, terminal],
        [
          phraseEvidence,
          { code: "stable-ending", value: "中间乐句停于本调四级下属和弦" },
        ],
        { form: "plagal", confidenceCap: "probable" },
      ),
    );
  }

  if (
    isDominantHalfEnding(terminal) &&
    terminal.isStable &&
    (!previous ||
      previous.span.toTick === terminal.span.fromTick ||
      (isFifthDegreeDominant(terminal) &&
        writtenBassMatches(terminal) &&
        (isRootPosition(terminal) || phrase.endBoundary?.source === "manual")))
  ) {
    if (
      phrase.endBoundary?.source === "inferred" &&
      terminal.span.toTick < analysis.project.lengthTicks &&
      halfEndingContinuesThroughPivot(
        analysis,
        previous,
        terminal,
        writtenBeatAt,
      )
    )
      return;
    const approach = halfApproach(facts, facts.length - 1, context, phrase);
    const preparation: CadenceEvidence[] = approach.path[0].isSubdominant
      ? [
          {
            code: "predominant-to-dominant",
            value: "下属功能准备进入终止属和声",
          },
        ]
      : [];
    ordinary.push(
      candidate(
        phrase,
        "half",
        approach.path,
        [
          phraseEvidence,
          ...approach.evidence,
          ...preparation,
          { code: "ends-on-dominant", value: "乐句末端为属功能" },
        ],
        {
          form: isFifthDegreeDominant(terminal) ? "authentic" : undefined,
          landingTick: halfLandingTick(approach),
        },
      ),
    );
  }
}

export function detectStandardPhraseEnding(
  context: CadenceDetectionContext,
  ending: PhraseEnding,
  candidates: CadenceCandidates,
) {
  const { analysis, metricAt, writtenBeatAt } = context;
  const { facts, previous, terminal } = ending;
  const landingGap = tonicLandingGapEvidence(context, ending);
  const connectsToTerminal =
    previous && (connectionIsValid(previous, terminal) || landingGap);
  const dorianPlagal = dorianPlagalEnding(
    facts,
    analysis.slices,
    metricAt,
    writtenBeatAt,
  );
  if (
    !dorianPlagal &&
    !allowsPhraseEndingInKey(ending, connectsToTerminal, analysis.slices)
  )
    return;

  detectAuthenticPhraseEnd(
    context,
    ending,
    landingGap,
    connectsToTerminal,
    candidates.ordinary,
  );
  // 独立的变格收束或实写辅助音折回即完成乐句。
  if (detectPlagalPhraseEnd(context, ending, dorianPlagal, candidates)) return;
  detectDeceptivePhraseEnd(context, ending, candidates.ordinary);
  detectHalfPhraseEndings(context, ending, candidates.ordinary);
}
