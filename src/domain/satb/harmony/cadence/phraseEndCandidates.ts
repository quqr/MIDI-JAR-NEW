import { chordIdentityInversion } from "../../model/chord";
import type { MetricPosition } from "../../model/metric";
import { compareMetricStrength } from "../../model/metric";
import type { PhraseSegment } from "../phrase";
import {
  beginsInsideManualCut,
  dominantApproach,
  fullApproach,
  halfApproach,
  type DominantApproach,
} from "./approach";
import { back, candidate, completionFor, hasBassFormula } from "./candidate";
import {
  connectionIsValid,
  isFifthDegreeDominant,
  isRootPosition,
  predominant,
  writtenBassMatches,
  type CadenceDetectionContext,
} from "./context";
import { structuralCadentialEvidence } from "./authenticEndings";
import { continuesSubmediant, isSubmediant } from "./keyScope";
import { halfLandingTick, writtenEndingRest } from "./detectSupport";
import {
  articulatedEndingEvidence,
  writtenDeceptiveClausula,
} from "./phraseEndings";
import type {
  CadenceCandidate,
  CadenceConfidence,
  CadenceEvidence,
  CadenceSpanFacts,
} from "./model";

/** 一个乐句末端的形态：区段事实、终止与它之前的两个区段。 */
export interface PhraseEnding {
  readonly phrase: PhraseSegment;
  readonly facts: readonly CadenceSpanFacts[];
  readonly terminal: CadenceSpanFacts;
  readonly previous: CadenceSpanFacts | undefined;
  readonly previousPrevious: CadenceSpanFacts | undefined;
  readonly phraseEvidence: CadenceEvidence;
}

/**
 * 乐句内部与句末的候选构造：正格 / 欺骗 / 半终止 / 顿奏稀疏收束。
 * 来源：SATB-Master `harmony/cadence/detect.ts` 第 267–305、391–543、603–661 行。
 */

export function authenticCadence(
  phrase: PhraseSegment,
  approach: DominantApproach,
  tonic: CadenceSpanFacts,
  landingEvidence: CadenceEvidence,
  landingGap?: CadenceEvidence,
  extension?: {
    readonly path: readonly CadenceSpanFacts[];
    readonly evidence: CadenceEvidence;
  },
) {
  const dominant = back(approach.path, 1)!;
  const completion = completionFor(dominant, tonic);
  const path = [...approach.path, tonic, ...(extension?.path ?? [])];
  const bassFormula = hasBassFormula(dominant, tonic, 5, 1);
  const structural = [dominant, tonic].flatMap(
    (facts) => structuralCadentialEvidence(facts) ?? [],
  );
  const evidence: CadenceEvidence[] = [
    landingEvidence,
    ...approach.evidence,
    ...structural,
    ...(landingGap ? [landingGap] : []),
    ...(extension ? [extension.evidence] : []),
    { code: "dominant-to-tonic", value: "当前调性 D -> T" },
  ];
  if (approach.path[0].isCadential64)
    evidence.push({ code: "cadential64-chain", value: "K46 -> D -> T" });
  if (approach.path[0].isSubdominant)
    evidence.push({
      code: "predominant-to-dominant",
      value: "强拍下属功能准备随后属、主的完全终止",
    });
  if (bassFormula)
    evidence.push({ code: "bass-formula", value: "低音 5 -> 1" });
  evidence.push({ code: "stable-ending", value: "末端主功能稳定" });
  return candidate(phrase, "full", path, evidence, {
    form: "authentic",
    completion,
    landingTick: tonic.span.fromTick,
    observedLandingTick:
      extension ||
      landingGap?.code === "detached-dominant-to-tonic" ||
      landingGap?.code === "staged-tonic-arrival"
        ? tonic.span.fromTick
        : undefined,
    confidenceCap:
      completion &&
      bassFormula &&
      tonic.span.toTick === phrase.toTick &&
      !landingGap &&
      !extension
        ? undefined
        : "probable",
  });
}

export function deceptiveCadence(
  phrase: PhraseSegment,
  approach: DominantApproach,
  ending: readonly CadenceSpanFacts[],
  landingEvidence: CadenceEvidence,
  confidenceCap?: CadenceConfidence,
) {
  const evidence: CadenceEvidence[] = [
    landingEvidence,
    ...approach.evidence,
    { code: "dominant-to-alternative", value: "当前调性 D -> 非 I 级主功能" },
  ];
  if (approach.path[0].isCadential64) {
    evidence.push({ code: "cadential64-chain", value: "K46 -> D -> VI" });
  }
  return candidate(
    phrase,
    "deceptive",
    [...approach.path, ...ending],
    evidence,
    {
      form: isFifthDegreeDominant(back(approach.path, 1)!)
        ? "authentic"
        : undefined,
      confidenceCap,
      landingTick: ending[0].span.fromTick,
      observedLandingTick:
        ending.length > 1 ? ending[0].span.fromTick : undefined,
    },
  );
}

export function interiorDeceptiveEvidence(
  phrase: PhraseSegment,
  approach: DominantApproach,
  dominant: CadenceSpanFacts,
  ending: CadenceSpanFacts,
  metricAt: (tick: number) => MetricPosition | undefined,
  writtenBeatAt: (tick: number) => number | undefined,
): CadenceEvidence | undefined {
  const onset = ending.span.fromTick;
  const metric = metricAt(onset);
  const beat = writtenBeatAt(onset);
  if (
    !beat ||
    !metric ||
    metric.confidence !== "certain" ||
    metric.level < 2 ||
    ending.span.toTick - onset < beat * 2
  )
    return;
  const preparation = approach.path[0];
  if (preparation.isCadential64) {
    return {
      code: "metric-support",
      value: "终止四六准备后，六级在强拍或次强拍持续至少两拍",
      refs: [preparation.span.id, ending.span.id],
    };
  }

  const dominantOnset = dominant.span.fromTick;
  const dominantBeat = writtenBeatAt(dominantOnset);
  if (
    metric.role === "downbeat" &&
    onset >= phrase.fromTick + (phrase.toTick - phrase.fromTick) * 0.4 &&
    (metricAt(dominantOnset)?.measureNumber ?? 0) >= 2 &&
    dominantBeat &&
    dominant.span.toTick - dominantOnset >= dominantBeat * 2 &&
    isRootPosition(dominant) &&
    writtenBassMatches(dominant)
  ) {
    return {
      code: "metric-support",
      value: "乐句中后段原位属与原位六级各持续至少两拍，六级落在小节强拍",
      refs: [dominant.span.id, ending.span.id],
    };
  }
}

export function articulatedInteriorCadences(
  phrase: PhraseSegment,
  facts: readonly CadenceSpanFacts[],
  context: CadenceDetectionContext,
) {
  const {
    analysis: { slices },
    measureFor,
    metricAt,
    writtenBeatAt,
    gapEvidence,
  } = context;
  const candidates: CadenceCandidate[] = [];
  for (let index = 1; index < facts.length; index++) {
    const previous = facts[index - 1],
      ending = facts[index],
      following = facts[index + 1];
    const clausula =
      !beginsInsideManualCut(phrase, previous) &&
      writtenDeceptiveClausula(
        facts[index - 2],
        previous,
        ending,
        slices,
        metricAt(ending.span.fromTick),
        writtenBeatAt(ending.span.fromTick),
      );
    if (clausula) {
      const approach = dominantApproach(
        facts,
        index - 1,
        gapEvidence,
        (item) => !beginsInsideManualCut(phrase, item),
      );
      candidates.push(
        candidate(
          phrase,
          "deceptive",
          [...approach.path, ending],
          [clausula, ...approach.evidence],
          { form: "authentic", confidenceCap: "probable" },
        ),
      );
    }
    if (!following) continue;
    const breath = writtenEndingRest(
      slices,
      ending,
      following.span.fromTick,
      writtenBeatAt,
    );
    if (
      breath &&
      isFifthDegreeDominant(ending) &&
      isRootPosition(ending) &&
      writtenBassMatches(ending) &&
      !isFifthDegreeDominant(following) &&
      !following.isTonic &&
      !isSubmediant(following) &&
      connectionIsValid(previous, ending)
    ) {
      const approach = halfApproach(facts, index, context, phrase);
      if (approach.path[0] !== ending)
        candidates.push(
          candidate(
            phrase,
            "half",
            approach.path,
            [
              breath,
              ...approach.evidence,
              { code: "ends-on-dominant", value: "属和声在实际齐休前收束" },
            ],
            {
              form: "authentic",
              landingTick: halfLandingTick(approach),
              confidenceCap: "probable",
            },
          ),
        );
    }
    const deceptive = isSubmediant(ending);
    if (
      !(deceptive || ending.isTonic) ||
      !isFifthDegreeDominant(previous) ||
      !connectionIsValid(previous, ending) ||
      beginsInsideManualCut(phrase, previous)
    )
      continue;
    const evidence = connectionIsValid(ending, following)
      ? articulatedEndingEvidence(
          phrase,
          previous,
          ending,
          following,
          slices,
          measureFor,
        )
      : undefined;
    const approach = dominantApproach(
      facts,
      index - 1,
      gapEvidence,
      (item) => !beginsInsideManualCut(phrase, item),
    );
    if (!deceptive) {
      // 普通的主音运动需要节奏上的分句收束；实写 K46 也能确立，
      // 但必须配一个持续的结构主音。
      const metric = metricAt(ending.span.fromTick);
      const beat = writtenBeatAt(ending.span.fromTick);
      const completion = completionFor(previous, ending);
      const prepared =
        approach.path[0].isCadential64 &&
        completion === "perfect" &&
        beat &&
        metric?.confidence === "certain" &&
        metric.level >= 2 &&
        ending.span.toTick - ending.span.fromTick >= beat &&
        !isFifthDegreeDominant(following) &&
        ending.boundarySlice?.attackVoiceIds.length === 4;
      const detachedImperfect =
        completion === "imperfect" &&
        approach.path[0].isCadential64 &&
        metric?.role === "downbeat" &&
        writtenBassMatches(ending);
      const support =
        evidence ??
        (completion === "perfect" || detachedImperfect ? breath : undefined) ??
        (prepared
          ? {
              code: "metric-support" as const,
              value: "终止四六准备后，四声在强位明确落主并持续",
            }
          : undefined);
      if (!support || !completion) continue;
      const path = evidence
        ? approach
        : fullApproach(facts, index - 1, ending, context, phrase, approach);
      const afterRevoicing = facts[index + 2];
      const revoicing =
        prepared &&
        following.isTonic &&
        !isRootPosition(following) &&
        following.chord &&
        chordIdentityInversion(following.chord.identity) === 1 &&
        writtenBassMatches(following) &&
        !following.span.semantics?.cadenceRole &&
        connectionIsValid(ending, following) &&
        compareMetricStrength(metricAt(following.span.fromTick), metric) ===
          "weaker" &&
        afterRevoicing &&
        predominant(afterRevoicing) &&
        connectionIsValid(following, afterRevoicing);
      candidates.push(
        authenticCadence(
          phrase,
          path,
          ending,
          support,
          undefined,
          revoicing
            ? {
                path: [following],
                evidence: {
                  code: "closing-tonic-revoicing",
                  value: "主功能转位后才进入后续下属材料",
                },
              }
            : undefined,
        ),
      );
      continue;
    }

    if (
      !isRootPosition(ending) ||
      !writtenBassMatches(ending) ||
      continuesSubmediant(ending, following)
    )
      continue;
    const supportedRest =
      approach.path[0].isCadential64 &&
      isRootPosition(previous) &&
      hasBassFormula(previous, ending, 5, 6)
        ? breath
        : undefined;
    const support =
      evidence ??
      supportedRest ??
      interiorDeceptiveEvidence(
        phrase,
        approach,
        previous,
        ending,
        metricAt,
        writtenBeatAt,
      );
    if (support) {
      candidates.push(
        deceptiveCadence(phrase, approach, [ending], support, "probable"),
      );
    }
  }
  return candidates;
}
