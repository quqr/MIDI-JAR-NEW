import {
  chordIdentityInversion,
  primaryHarmonyInterpretation,
} from "../../model/chord";
import { metricPositionAt, type MetricTimeline } from "../../model/metric";
import { pitchClassEquals } from "../../model/pitch";
import type { ChordRegion } from "../../model/session";
import { hasMidpointDominantHold, isProlongingSixFour } from "./sonority";
import { longReleaseBeats, strongMetricLevel } from "./policy";
import {
  hasSoundAcross,
  longestEndingDuration,
  nextAttackAfter,
} from "./projectScan";
import { functionalFamily, measureLengthAt } from "./reading";
import {
  followingRegion,
  measureAt,
  previousRegion,
  terminalRegionAt,
  voicesEndingAt,
  voicesStartingAt,
} from "./timelineEvidence";
import type {
  PhraseAnalysisInput,
  PhraseEvidence,
  PhraseSupport,
} from "./types";

/**
 * 候选点上的节奏/和声事实与支撑等级。
 * 来源：SATB-Master `harmony/phrase/analyze.ts` 的 `boundaryRhythmFacts` /
 * `boundaryHarmonyFacts` / `boundaryFacts`。
 */

export interface BoundaryRhythmFrame {
  readonly startingVoices: number;
  readonly endingVoices: number;
  readonly soundAcross: boolean;
  readonly nextAttack: number | undefined;
  readonly longestRelease: number;
}

export function boundaryRhythmFacts(
  project: PhraseAnalysisInput,
  timeline: MetricTimeline,
  tick: number,
  evidence: PhraseEvidence[],
  indexed?: BoundaryRhythmFrame,
) {
  const trackCount = project.satbTracks?.length ?? 0;
  const endingVoices = indexed?.endingVoices ?? voicesEndingAt(project, tick);
  const startingVoices =
    indexed?.startingVoices ?? voicesStartingAt(project, tick);
  const allVoicesEnd = trackCount > 0 && endingVoices === trackCount;
  const soundAcross = indexed?.soundAcross ?? hasSoundAcross(project, tick);
  const measure = measureAt(timeline, tick);
  const beatLength = measure?.beatLength ?? timeline.ppq;
  const nextAttack = indexed
    ? indexed.nextAttack
    : nextAttackAfter(project, tick);
  const actualSilence =
    allVoicesEnd &&
    !soundAcross &&
    (nextAttack === undefined || nextAttack - tick >= beatLength);
  const longRelease =
    (indexed?.longestRelease ?? longestEndingDuration(project, tick)) >=
    beatLength * longReleaseBeats;

  if (allVoicesEnd)
    evidence.push({
      code: "all-voices-end",
      value: "全部 SATB 声部在此处释放",
    });
  if (actualSilence)
    evidence.push({
      code: "silence-after-target",
      value: "释放后至少一拍实际静音",
    });
  if (longRelease)
    evidence.push({ code: "long-note-release", value: "长时值音符在此处释放" });

  const metric = metricPositionAt(timeline, tick);
  if (
    metric &&
    metric.level >= strongMetricLevel &&
    metric.confidence === "certain"
  )
    evidence.push({
      code: "metric-support",
      value: metric.role === "downbeat" ? "位于小节线" : "位于次强拍",
    });

  const reattack = allVoicesEnd && startingVoices === trackCount;
  return {
    endingVoices,
    startingVoices,
    soundAcross,
    actualSilence,
    longRelease,
    reattack,
    beatLength,
    metric,
  };
}

export function boundaryHarmonyFacts(
  project: PhraseAnalysisInput,
  timeline: MetricTimeline,
  regions: readonly ChordRegion[],
  tick: number,
  allowSustainedTerminal: boolean,
  evidence: PhraseEvidence[],
) {
  const terminal =
    terminalRegionAt(regions, tick) ??
    (allowSustainedTerminal
      ? regions.find(
          (region) =>
            region.startTick < tick &&
            tick < region.startTick + region.durationTicks,
        )
      : undefined);
  const previous = previousRegion(regions, terminal);
  const following = followingRegion(regions, tick);
  const afterFollowing =
    following &&
    followingRegion(regions, following.startTick + following.durationTicks);
  const leavesSixFour = isProlongingSixFour(
    project,
    previous,
    terminal,
    following,
  );
  const entersSixFour = isProlongingSixFour(
    project,
    terminal,
    following,
    afterFollowing,
  );
  const insideProlongation = leavesSixFour || entersSixFour;

  const terminalFamily = functionalFamily(terminal);
  const previousFamily = functionalFamily(previous);
  const followingFamily = functionalFamily(following);
  const terminalDegree =
    terminal?.semantics &&
    primaryHarmonyInterpretation(terminal.semantics).degree;
  const endsOnDominant =
    !insideProlongation &&
    terminalFamily === "dominant" &&
    terminalDegree === 5;
  const endsOnSubdominant =
    terminalFamily === "subdominant" &&
    terminalDegree === 4 &&
    previousFamily === "tonic" &&
    terminal &&
    chordIdentityInversion(terminal.identity) === 0 &&
    tick - terminal.startTick >= measureLengthAt(timeline, tick - 1);
  if (terminalFamily && !leavesSixFour)
    evidence.push({ code: "stable-harmony", value: "末端具有确定功能和声" });
  if (
    !leavesSixFour &&
    (endsOnDominant ||
      endsOnSubdominant ||
      (terminalFamily === "tonic" &&
        terminalDegree === 1 &&
        (previousFamily === "dominant" || previousFamily === "subdominant")))
  )
    evidence.push({ code: "cadential-connection", value: "末端具有和声收束" });

  // 进入或离开经过四六本身不投实质票；时值、释放与节拍仍各自计分。
  if (!insideProlongation && following) {
    if (followingFamily && terminalFamily && followingFamily !== terminalFamily)
      evidence.push({ code: "new-material", value: "边界后进入不同功能材料" });
    else
      evidence.push({
        code: "continuous-following-harmony",
        value: "边界后和声材料连续",
      });
  }

  return {
    terminal,
    previous,
    following,
    previousFamily,
    endsOnDominant,
    insideProlongation,
  };
}

export function boundaryFacts(
  project: PhraseAnalysisInput,
  timeline: MetricTimeline,
  regions: readonly ChordRegion[],
  tick: number,
  atTemplateTarget: boolean,
  hasRoomForTwoPhrases: boolean,
) {
  const evidence: PhraseEvidence[] = [];
  const {
    endingVoices,
    startingVoices,
    soundAcross,
    actualSilence,
    longRelease,
    reattack,
    beatLength,
    metric,
  } = boundaryRhythmFacts(project, timeline, tick, evidence);
  const { terminal, previous, following, previousFamily, endsOnDominant } =
    boundaryHarmonyFacts(
      project,
      timeline,
      regions,
      tick,
      atTemplateTarget && reattack,
      evidence,
    );

  const strongBreak = actualSilence;
  const moderate = new Set<string>();
  if (
    metric &&
    metric.level >= strongMetricLevel &&
    metric.confidence === "certain"
  )
    moderate.add("metric");
  if (evidence.some((item) => item.code === "cadential-connection"))
    moderate.add("harmony");
  if (longRelease) moderate.add("duration");
  if (evidence.some((item) => item.code === "new-material"))
    moderate.add("material");
  if (endingVoices >= 2 && startingVoices < 2 && !soundAcross)
    moderate.add("release");
  const hasStructuralCategory = ["duration", "material", "release"].some(
    (category) => moderate.has(category),
  );
  const sameMaterial = evidence.some(
    (item) => item.code === "continuous-following-harmony",
  );
  // 众赞歌可以在小节线上换气、四声全部重新起音；在节拍中点，
  // 一个被延长的收束和声即使下一句立刻开始，也足以承担结构重量。
  const prolongsDominant =
    endsOnDominant &&
    terminal &&
    following?.semantics &&
    functionalFamily(following) === "dominant" &&
    primaryHarmonyInterpretation(following.semantics).degree === 5 &&
    pitchClassEquals(terminal.identity.root, following.identity.root);
  const articulatedCadence =
    !prolongsDominant &&
    reattack &&
    atTemplateTarget &&
    metric?.role === "downbeat" &&
    longRelease &&
    evidence.some((item) => item.code === "cadential-connection");
  const rootPositionArrival =
    terminal && chordIdentityInversion(terminal.identity) === 0;
  const midpointDominantHold =
    atTemplateTarget &&
    hasRoomForTwoPhrases &&
    metric?.role === "downbeat" &&
    endsOnDominant &&
    terminal &&
    following &&
    (reattack || (!rootPositionArrival && longRelease)) &&
    hasMidpointDominantHold(
      project,
      regions,
      terminal,
      previous,
      following,
      beatLength,
      longRelease,
    );
  const support: PhraseSupport = strongBreak
    ? "strong"
    : midpointDominantHold ||
        (articulatedCadence && rootPositionArrival) ||
        (moderate.size >= 2 &&
          hasStructuralCategory &&
          !sameMaterial &&
          !reattack)
      ? "moderate"
      : "weak";
  return {
    evidence,
    support,
    articulatedDominant:
      articulatedCadence && endsOnDominant && previousFamily === "dominant",
  };
}
