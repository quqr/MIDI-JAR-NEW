import { metricPositionAt, type MetricTimeline } from "../../model/metric";
import type { ChordRegion } from "../../model/session";
import { boundaryFacts } from "./boundaryFacts";
import {
  REGULAR_PHRASE_POLICY,
  supportRank,
  targetRatioValue,
  type RegularTargetRatio,
} from "./policy";
import { effectiveRange, eventTicks, regionsOf } from "./projectScan";
import { measureLengthAt } from "./reading";
import { reprisedOpeningAfterDominant } from "./reprisedOpening";
import { terminalRegionAt, voicesEndingAt } from "./timelineEvidence";
import type {
  PhraseAnalysisInput,
  PhraseBoundaryCandidate,
  PhraseStructureTemplate,
} from "./types";

/**
 * 「二分 / 三分 / 六四分」比例模板上的候选与模板选择。
 * 来源：SATB-Master `harmony/phrase/analyze.ts` 的 `nearbyRatioCandidates` /
 * `bestSupportedCandidate` / `candidateAtRatio` / `boundariesMeetLength` /
 * `selectTemplate`。
 */

function nearbyRatioCandidates(
  project: PhraseAnalysisInput,
  timeline: MetricTimeline,
  regions: readonly ChordRegion[],
  range: { readonly startTick: number; readonly endTick: number },
  search: {
    targetRatio: RegularTargetRatio;
    targetTick: number;
    window: number;
  },
) {
  const { targetRatio, targetTick, window } = search;
  const hasRoomForTwoPhrases =
    targetRatio === "half" &&
    [
      [range.startTick, targetTick],
      [targetTick, range.endTick],
    ].every(
      ([start, end]) =>
        timeline.measures.filter(
          (measure) =>
            measure.startTick >= start &&
            measure.endTick <= end &&
            measure.endTick - measure.startTick ===
              measure.numerator * measure.beatLength,
        ).length >= 3,
    );
  return eventTicks(project, timeline)
    .filter(
      (tick) =>
        tick >= targetTick - window &&
        tick <= targetTick + window &&
        tick > range.startTick &&
        tick < range.endTick,
    )
    .map((tick) => {
      const facts = boundaryFacts(
        project,
        timeline,
        regions,
        tick,
        targetRatio === "half" && tick === targetTick,
        hasRoomForTwoPhrases,
      );
      const metric = metricPositionAt(timeline, tick);
      const snapPriority =
        metric?.role === "downbeat"
          ? 0
          : metric && metric.level >= 2
            ? 1
            : voicesEndingAt(project, tick) >= 2
              ? 2
              : terminalRegionAt(regions, tick)
                ? 3
                : 4;
      return {
        tick,
        facts,
        distance: Math.abs(tick - targetTick),
        snapPriority,
      };
    });
}

type NearbyCandidate = ReturnType<typeof nearbyRatioCandidates>[number];

function bestSupportedCandidate(
  nearby: readonly NearbyCandidate[],
  timeline: MetricTimeline,
  targetTick: number,
): NearbyCandidate | undefined {
  // 转位属和弦也能定位一个独立成立的划分。
  const hasNearbyDivision = nearby.some(
    (item) =>
      item.facts.support !== "weak" &&
      item.distance > 0 &&
      item.distance <= measureLengthAt(timeline, targetTick) / 2,
  );
  const candidates = nearby
    .map((item) =>
      item.facts.articulatedDominant &&
      hasNearbyDivision &&
      item.facts.support === "weak"
        ? { ...item, facts: { ...item.facts, support: "moderate" as const } }
        : item,
    )
    .filter((item) => item.facts.support !== "weak")
    .sort(
      (left, right) =>
        supportRank[right.facts.support] - supportRank[left.facts.support] ||
        left.snapPriority - right.snapPriority ||
        left.distance - right.distance ||
        left.tick - right.tick,
    );
  return candidates[0];
}

export function candidateAtRatio(
  project: PhraseAnalysisInput,
  timeline: MetricTimeline,
  targetRatio: RegularTargetRatio,
): PhraseBoundaryCandidate | undefined {
  const range = effectiveRange(project);
  const length = range.endTick - range.startTick;
  if (length <= 0) return undefined;
  const targetTick = range.startTick + length * targetRatioValue[targetRatio];
  const window = Math.max(
    timeline.ppq / 4,
    Math.min(
      measureLengthAt(timeline, targetTick),
      length * REGULAR_PHRASE_POLICY.searchWindowRatio,
    ),
  );
  const regions = regionsOf(project);
  const nearby = nearbyRatioCandidates(project, timeline, regions, range, {
    targetRatio,
    targetTick,
    window,
  });
  let best = bestSupportedCandidate(nearby, timeline, targetTick);
  if (
    !best &&
    targetRatio === "half" &&
    !project.structure?.phraseBoundaries?.some(
      (boundary) => boundary.source === "manual" || boundary.locked,
    )
  ) {
    for (const item of nearby.sort(
      (left, right) => left.distance - right.distance || left.tick - right.tick,
    )) {
      const reprise = reprisedOpeningAfterDominant(
        { project, timeline, regions, scoreStart: range.startTick },
        item.tick,
      );
      if (!reprise) continue;
      best = {
        ...item,
        facts: {
          ...item.facts,
          support: "moderate",
          evidence: [...item.facts.evidence, reprise],
        },
      };
      break;
    }
  }
  if (!best) return undefined;
  const ratioLabel =
    targetRatio === "half" ? "1/2" : targetRatio === "third" ? "1/3" : "2/3";
  return {
    tick: best.tick,
    targetRatio,
    distanceToTarget: best.distance,
    support: best.facts.support,
    score: best.facts.support === "strong" ? 2 : 1,
    confidence: "probable",
    evidence: [
      {
        code: "regular-template-target",
        value: "接近有效时长的 " + ratioLabel + " 位置",
      },
      ...best.facts.evidence,
    ],
  };
}

function boundariesMeetLength(
  timeline: MetricTimeline,
  range: { startTick: number; endTick: number },
  candidates: readonly PhraseBoundaryCandidate[],
) {
  const points = [
    range.startTick,
    ...candidates.map((item) => item.tick),
    range.endTick,
  ];
  return points.slice(0, -1).every((point, index) => {
    const length = points[index + 1] - point;
    const measureLength = measureLengthAt(timeline, point);
    if (
      length <
      measureLength * REGULAR_PHRASE_POLICY.minimumAutomaticPhraseMeasures
    )
      return false;
    if (
      length >=
      measureLength * REGULAR_PHRASE_POLICY.shortPhraseStrongBreakMeasures
    )
      return true;
    const adjacentBoundary = candidates[index] ?? candidates[index - 1];
    return adjacentBoundary?.support === "strong";
  });
}

export function selectTemplate(
  project: PhraseAnalysisInput,
  timeline: MetricTimeline,
  candidates: readonly PhraseBoundaryCandidate[],
): PhraseStructureTemplate {
  const range = effectiveRange(project);
  const byRatio = new Map(
    candidates.map((candidate) => [candidate.targetRatio, candidate]),
  );
  const half = byRatio.get("half");
  const firstThird = byRatio.get("third");
  const secondThird = byRatio.get("two-thirds");
  const dupleValid = Boolean(
    half && boundariesMeetLength(timeline, range, [half]),
  );
  const tripleValid = Boolean(
    firstThird &&
    secondThird &&
    boundariesMeetLength(timeline, range, [firstThird, secondThird]) &&
    (firstThird.support === "strong" || secondThird.support === "strong"),
  );
  if (tripleValid && firstThird && secondThird) {
    const tripleStrength =
      supportRank[firstThird.support] + supportRank[secondThird.support];
    const dupleStrength = half ? supportRank[half.support] : -1;
    if (!dupleValid || tripleStrength >= dupleStrength + 2)
      return { kind: "triple", boundaries: [firstThird, secondThird] };
  }
  if (dupleValid && half) return { kind: "duple", boundaries: [half] };
  return { kind: "single", boundaries: [] };
}
