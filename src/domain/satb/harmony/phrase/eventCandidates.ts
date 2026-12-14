import {
  chordIdentityEquals,
  chordIdentityInversion,
  primaryHarmonyInterpretation,
} from "../../model/chord";
import type { MetricTimeline } from "../../model/metric";
import { pitchClassEquals } from "../../model/pitch";
import type { ChordRegion } from "../../model/session";
import { boundaryHarmonyFacts, boundaryRhythmFacts } from "./boundaryFacts";
import {
  cadentialRestart,
  releasesRevoicedSubmediant,
} from "./cadentialRestart";
import { buildEventScan } from "./eventScan";
import {
  eventThresholds,
  eventWeights,
  harmonyEndingScore,
} from "./eventTheory";
import { rejectionReason, scoreTick, tickEvidence } from "./eventScore";
import {
  coordinatedVoices,
  longReleaseBeats,
  strongMetricLevel,
} from "./policy";
import type { EffectiveRange } from "./projectScan";
import { functionalFamily, measureLengthAt } from "./reading";
import { reprisedOpeningAfterDominant } from "./reprisedOpening";
import { hasMinimumEventPhraseLength, measurePosition } from "./segmentation";
import { isProlongingSixFour } from "./sonority";
import {
  confirmedFullCadences,
  followingRegion,
  measureAt,
  previousRegion,
} from "./timelineEvidence";
import type {
  PhraseAnalysisInput,
  PhraseBoundaryCandidate,
  PhraseEventRejection,
  PhraseEvidence,
} from "./types";

/**
 * 事件级边界候选：把「换气、齐收重起、属保持、开头再现」等实写证据折算成分数。
 * 来源：SATB-Master `harmony/phrase/analyze.ts` 的 `eventCandidates`；
 * 权重表与扫描前置分别拆到 `eventTheory` / `eventScan`。
 */

export function eventCandidates(
  project: PhraseAnalysisInput,
  timeline: MetricTimeline,
  regions: readonly ChordRegion[],
  range: EffectiveRange,
  established: readonly PhraseBoundaryCandidate[],
  rejections?: PhraseEventRejection[],
) {
  function reject(
    tick: number,
    reason: PhraseEventRejection["reason"],
    score?: number,
  ): PhraseBoundaryCandidate[] {
    rejections?.push({ tick, reason, ...(score !== undefined && { score }) });
    return [];
  }

  const scan = buildEventScan(project, timeline, regions, range, established);
  const confirmed = confirmedFullCadences(project);

  return scan.ticks.flatMap((tick): PhraseBoundaryCandidate[] => {
    if (scan.openingTick > 0 && tick === scan.openingTick)
      return reject(tick, "effective-opening");
    if (tick <= range.startTick || tick >= range.endTick)
      return reject(tick, "outside-effective-range");
    const evidence: PhraseEvidence[] = [];
    const {
      startingVoices,
      endingVoices,
      soundAcross,
      actualSilence,
      beatLength,
      metric,
    } = boundaryRhythmFacts(
      project,
      timeline,
      tick,
      evidence,
      scan.rhythms.get(tick),
    );
    const onPickup =
      scan.pickup.has(tick) && startingVoices > 0 && !soundAcross;
    const restart = scan.nextAttack.get(tick);
    const release =
      !soundAcross && endingVoices === 0
        ? scan.previousRelease.get(tick)
        : undefined;
    const closingTick =
      release !== undefined &&
      tick - release <= beatLength * eventThresholds.releaseLookbackBeats
        ? release
        : tick;
    const establishedRelease = scan.establishedByTick.get(closingTick);
    // 短周期里可听的释放本身可能就是一个已确立的短句；
    // 不要为了让长度达标而把它替换成更晚的起音。
    if (
      closingTick < tick &&
      establishedRelease?.support === "strong" &&
      !hasMinimumEventPhraseLength(timeline, range.startTick, closingTick)
    )
      return reject(tick, "established-short-release");
    const releaseFacts =
      closingTick === tick
        ? undefined
        : boundaryRhythmFacts(
            project,
            timeline,
            closingTick,
            evidence,
            scan.rhythms.get(closingTick),
          );
    const releaseNotes = scan.releases.get(closingTick) ?? [];
    const gap = restart === undefined ? 0 : restart - closingTick;
    const pause = Boolean(
      actualSilence ||
      releaseFacts?.actualSilence ||
      (releaseNotes.length >= coordinatedVoices &&
        !scan.rhythms.get(closingTick)?.soundAcross &&
        gap >= beatLength),
    );
    const minimumVoices = Math.max(
      coordinatedVoices,
      Math.min(
        eventThresholds.maxRequiredReleaseVoices,
        releaseFacts?.endingVoices ?? endingVoices,
      ),
    );
    const sustainedRelease = (duration: number) =>
      releaseNotes.filter((releaseDuration) => releaseDuration >= duration)
        .length >= minimumVoices;
    const longRelease = sustainedRelease(
      Math.max(
        beatLength * longReleaseBeats,
        scan.averageDuration * eventThresholds.longReleaseAverageRatio,
      ),
    );
    const wholeBarRelease = sustainedRelease(
      measureLengthAt(timeline, closingTick - 1),
    );
    const { terminal, previous, endsOnDominant, insideProlongation } =
      boundaryHarmonyFacts(
        project,
        timeline,
        regions,
        closingTick,
        false,
        evidence,
      );
    const following = followingRegion(regions, tick);
    const beforePrevious = previousRegion(regions, previous);
    const followsProlongation =
      isProlongingSixFour(project, beforePrevious, previous, terminal) ||
      isProlongingSixFour(
        project,
        previousRegion(regions, beforePrevious),
        beforePrevious,
        previous,
      );
    const ensembleRestart =
      endingVoices >= coordinatedVoices && startingVoices >= coordinatedVoices;
    const coordinated =
      ensembleRestart &&
      releaseNotes.filter((duration) => duration >= beatLength).length >=
        coordinatedVoices;
    const slowdown =
      coordinated &&
      releaseNotes.filter(
        (duration) => duration >= beatLength * longReleaseBeats,
      ).length >= coordinatedVoices &&
      (scan.attacks
        .get(tick)
        ?.filter((duration) => duration < Math.max(...releaseNotes)).length ??
        0) >= coordinatedVoices;
    const shortBreath =
      gap >= beatLength * eventThresholds.shortBreathBeats &&
      releaseNotes.length >= coordinatedVoices &&
      !scan.rhythms.get(closingTick)?.soundAcross &&
      (closingTick === tick ||
        startingVoices >= coordinatedVoices ||
        scan.barlines.has(tick));
    const dominantArrival = Boolean(
      endsOnDominant &&
      terminal &&
      previous &&
      functionalFamily(previous) === "dominant" &&
      chordIdentityInversion(previous.identity) === 0 &&
      pitchClassEquals(terminal.identity.root, previous.identity.root) &&
      previous.durationTicks + terminal.durationTicks >=
        eventThresholds.dominantArrivalBeats * beatLength,
    );
    const { closure, unstable } = harmonyEndingScore(
      terminal,
      previous,
      endsOnDominant,
      pause || longRelease || wholeBarRelease || slowdown || shortBreath,
    );
    const tonicRestart = Boolean(
      following?.semantics &&
      functionalFamily(following) === "tonic" &&
      primaryHarmonyInterpretation(following.semantics).degree === 1 &&
      chordIdentityInversion(following.identity) <= 1,
    );
    const sameHarmony =
      terminal &&
      following &&
      (chordIdentityEquals(terminal.identity, {
        ...following.identity,
        bass: terminal.identity.bass,
      }) ||
        (endsOnDominant &&
          functionalFamily(following) === "dominant" &&
          pitchClassEquals(terminal.identity.root, following.identity.root)));
    const continuousHarmony =
      !(pause || shortBreath) &&
      (insideProlongation ||
        followsProlongation ||
        sameHarmony ||
        regions.some(
          (region) =>
            region.startTick < tick &&
            tick < region.startTick + region.durationTicks,
        ));
    const reprise = scan.hasFixedBoundary
      ? undefined
      : reprisedOpeningAfterDominant(
          { project, timeline, regions, scoreStart: range.startTick },
          tick,
        );
    const barsFromOpening =
      (measureAt(timeline, tick)?.number ?? 0) - (scan.opening?.number ?? 0);
    const onFourBarGrid =
      barsFromOpening > 0 &&
      barsFromOpening % eventThresholds.phraseGridMeasures === 0;
    const detachedDeception = Boolean(
      shortBreath &&
      endsOnDominant &&
      following?.semantics &&
      primaryHarmonyInterpretation(following.semantics).degree === 6,
    );
    const detachedClosure =
      shortBreath &&
      !detachedDeception &&
      (gap >= beatLength * eventThresholds.detachedClosureBeats ||
        longRelease ||
        wholeBarRelease ||
        Boolean(
          endsOnDominant &&
          terminal &&
          chordIdentityInversion(terminal.identity) === 0,
        ));
    const preparedDominant =
      previous?.semantics?.cadenceRole === "cadential64" ||
      beforePrevious?.semantics?.cadenceRole === "pedal64" ||
      beforePrevious?.semantics?.cadenceRole === "cadential64";
    const rhythmicRestart =
      coordinated &&
      !soundAcross &&
      (slowdown || longRelease || wholeBarRelease);
    // 和声本身可以放慢，即使声部在其内部重新起音：要求一个原位 V 的完整小节、
    // 前置一个更短的对比和弦，且终止落在主和弦上的齐收重起。
    const heldDominant = Boolean(
      endsOnDominant &&
      terminal &&
      previous &&
      tonicRestart &&
      chordIdentityInversion(terminal.identity) === 0 &&
      functionalFamily(previous) !== "dominant" &&
      terminal.durationTicks >= measureLengthAt(timeline, tick - 1) &&
      terminal.durationTicks >=
        previous.durationTicks * eventThresholds.heldDominantDurationRatio &&
      scan.barlines.has(tick) &&
      endingVoices === eventThresholds.fullEnsembleVoices &&
      startingVoices === eventThresholds.fullEnsembleVoices,
    );
    const renewedAfterCadence = Boolean(
      continuousHarmony &&
      !insideProlongation &&
      !followsProlongation &&
      sameHarmony &&
      onFourBarGrid &&
      endsOnDominant &&
      previous?.semantics?.cadenceRole === "cadential64" &&
      rhythmicRestart &&
      slowdown,
    );
    const periodicDistance =
      measurePosition(timeline, tick) - scan.openingPosition;
    const recurrentPulse =
      periodicDistance >= eventThresholds.earliestRecurrentMeasureDistance &&
      Number.isInteger(
        periodicDistance / eventThresholds.recurrencePeriodMeasures,
      ) &&
      (scan.barlines.has(tick) || scan.pickup.has(tick));
    const barLength = measureLengthAt(timeline, tick - 1);
    const sequential =
      scan.sopranoFigure(tick, tick - barLength) &&
      scan.bassFigure(tick, tick - barLength);
    if (sequential && !pause && !shortBreath && !reprise)
      return reject(tick, "uninterrupted-sequence");
    const heldAcross =
      !terminal &&
      recurrentPulse &&
      regions.find(
        (region) =>
          region.startTick < tick &&
          tick < region.startTick + region.durationTicks,
      );
    const dominantAtReturn = terminal ?? (heldAcross || undefined);
    const returnsAfterDominant = Boolean(
      recurrentPulse &&
      !scan.hasFixedBoundary &&
      !insideProlongation &&
      ensembleRestart &&
      dominantAtReturn?.semantics &&
      functionalFamily(dominantAtReturn) === "dominant" &&
      primaryHarmonyInterpretation(dominantAtReturn.semantics).degree === 5 &&
      (chordIdentityInversion(dominantAtReturn.identity) === 0 ||
        (previous &&
          functionalFamily(previous) === "dominant" &&
          chordIdentityInversion(previous.identity) === 0 &&
          pitchClassEquals(
            previous.identity.root,
            dominantAtReturn.identity.root,
          ))) &&
      (tonicRestart ||
        (endsOnDominant &&
          onPickup &&
          previous?.semantics?.cadenceRole === "cadential64") ||
        (heldAcross &&
          chordIdentityInversion(heldAcross.identity) === 0 &&
          wholeBarRelease)) &&
      !confirmed.some((mark) => mark.fromTick < tick && tick < mark.toTick) &&
      scan.sopranoFigure(tick),
    );
    const reset =
      scan.articulated.get(tick) ||
      (!insideProlongation &&
        !followsProlongation &&
        closingTick === tick &&
        terminal &&
        previous &&
        cadentialRestart({
          project,
          terminal,
          previous,
          following,
          tick,
          beatLength,
          barLength,
          periodicDistance,
          tonicRestart,
          endsOnDominant,
          fromDominant: functionalFamily(previous) === "dominant",
          stableEnding: functionalFamily(terminal) !== undefined,
          pickup: scan.pickup.has(tick),
          onBarline: scan.barlines.has(tick),
        }));
    const submediantRelease =
      (recurrentPulse || (scan.barlines.has(tick) && onFourBarGrid)) &&
      ensembleRestart &&
      functionalFamily(beforePrevious) === "dominant" &&
      beforePrevious?.semantics &&
      primaryHarmonyInterpretation(beforePrevious.semantics).degree === 5 &&
      functionalFamily(terminal) &&
      functionalFamily(previous) &&
      !insideProlongation &&
      releasesRevoicedSubmediant(
        project,
        beforePrevious,
        previous,
        terminal,
        following,
        tick,
        beatLength,
      );
    const structuralBreath =
      detachedClosure ||
      renewedAfterCadence ||
      (!continuousHarmony &&
        !soundAcross &&
        (heldDominant ||
          (coordinated &&
            endsOnDominant &&
            tonicRestart &&
            dominantArrival &&
            preparedDominant) ||
          (rhythmicRestart &&
            (closure >= eventWeights.cadence ||
              Boolean(
                terminal &&
                functionalFamily(terminal) === "tonic" &&
                functionalFamily(following) === "subdominant" &&
                metric &&
                metric.level >= strongMetricLevel &&
                slowdown,
              )))));
    evidence.push(
      ...tickEvidence({
        structuralBreath,
        onPickup,
        onFourBarGrid,
        tonicRestart,
        soundAcross,
        unstable,
        reprise,
        reset,
        submediantRelease,
        returnsAfterDominant,
      }),
    );

    const { score, regular } = scoreTick(timeline, scan, {
      tick,
      pause,
      longRelease,
      wholeBarRelease,
      closure,
      structuralBreath,
      heldDominant,
      restart,
      closingTick,
      onPickup,
      onFourBarGrid,
      tonicRestart,
      soundAcross,
      continuousHarmony,
      unstable,
      dominantArrival,
      reset,
      reprise,
      returnsAfterDominant,
      submediantRelease,
      articulatedHit: scan.articulated.has(tick),
      periodicDistance,
    });
    // 已确立的切分保留原有证据，与新候选在同一路径里竞争：
    // 这样释放与延长保护的判定不会被绕过。
    if (regular)
      return [
        {
          ...regular,
          score: Math.max(score, eventWeights.establishedMinimum),
          evidence: [
            ...regular.evidence,
            ...evidence.filter(
              (item) =>
                (item.code === "soprano-opening-reprise" ||
                  item.code === "coordinated-breath" ||
                  item.code === "cadential-restart" ||
                  item.code === "articulated-release" ||
                  item.code === "periodic-opening-return") &&
                !regular.evidence.some(
                  (existing) => existing.code === item.code,
                ),
            ),
          ],
        },
      ];
    // 不在网格上的和弦变化，没有可听的发声就不能成为切分点。
    const reason = rejectionReason({
      detachedDeception,
      pause,
      detachedClosure,
      reprise: Boolean(reprise),
      onBarline: scan.barlines.has(tick),
      closingTick,
      tick,
      onPickup,
      structuralBreath,
      reset: Boolean(reset),
      continuousHarmony,
      renewedAfterCadence,
      returnsAfterDominant,
      score,
    });
    if (reason) return reject(tick, reason, score);
    return [
      {
        tick,
        targetRatio: "event",
        distanceToTarget: 0,
        support: pause ? "strong" : "moderate",
        score,
        confidence: "probable",
        evidence,
      },
    ];
  });
}
