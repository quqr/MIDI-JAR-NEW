import type { MetricMeasure, MetricTimeline } from "../../model/metric";
import type { ChordRegion } from "../../model/session";
import { articulatedReleases } from "./articulatedRelease";
import type { BoundaryRhythmFrame } from "./boundaryFacts";
import { alignedPickupTicks, phraseRhythmEvents } from "./eventTheory";
import { coordinatedVoices } from "./policy";
import { nextAttackAfter, type EffectiveRange } from "./projectScan";
import { melodicFigureMatcher } from "./reprisedOpening";
import { measurePosition } from "./segmentation";
import { measureAt } from "./timelineEvidence";
import type {
  PhraseAnalysisInput,
  PhraseBoundaryCandidate,
  PhraseEvidence,
} from "./types";

/**
 * 事件扫描的前置状态：拍点表、每点的发声帧、弱起对齐与旋律图形匹配器。
 * 来源：SATB-Master `harmony/phrase/analyze.ts` 中 `eventCandidates` 的准备工作。
 */

export interface EventScan {
  readonly openingTick: number;
  readonly opening: MetricMeasure | undefined;
  readonly openingPosition: number;
  readonly pickup: ReadonlySet<number>;
  readonly articulated: ReadonlyMap<number, PhraseEvidence>;
  readonly releases: ReadonlyMap<number, number[]>;
  readonly attacks: ReadonlyMap<number, number[]>;
  readonly averageDuration: number;
  readonly establishedByTick: ReadonlyMap<number, PhraseBoundaryCandidate>;
  readonly barlines: ReadonlySet<number>;
  readonly rhythms: ReadonlyMap<number, BoundaryRhythmFrame>;
  readonly previousRelease: ReadonlyMap<number, number>;
  readonly nextAttack: ReadonlyMap<number, number>;
  readonly sopranoFigure: ReturnType<typeof melodicFigureMatcher>;
  readonly bassFigure: ReturnType<typeof melodicFigureMatcher>;
  readonly hasFixedBoundary: boolean;
  readonly ticks: number[];
}

export function buildEventScan(
  project: PhraseAnalysisInput,
  timeline: MetricTimeline,
  regions: readonly ChordRegion[],
  range: EffectiveRange,
  established: readonly PhraseBoundaryCandidate[],
): EventScan {
  const pickup = alignedPickupTicks(project, timeline, range);
  const articulated = articulatedReleases(project, regions, timeline);
  const { averageDuration, releases, attacks } = phraseRhythmEvents(project);
  const establishedByTick = new Map(
    established.map((candidate) => [candidate.tick, candidate]),
  );
  const openingTick =
    nextAttackAfter(project, range.startTick) ?? range.startTick;
  const ticks = new Set([
    ...timeline.measures.map((measure) => measure.startTick),
    openingTick,
    ...pickup,
    ...articulated.keys(),
    ...establishedByTick.keys(),
  ]);
  const barlines = new Set(
    timeline.measures.map((measure) => measure.startTick),
  );
  const rhythms = new Map<number, BoundaryRhythmFrame>();
  const previousRelease = new Map<number, number>();
  const nextAttack = new Map<number, number>();
  const eventTimes = [
    ...new Set([...ticks, ...attacks.keys(), ...releases.keys()]),
  ].sort((a, b) => a - b);
  let upcoming: number | undefined;
  for (let index = eventTimes.length - 1; index >= 0; index--) {
    const tick = eventTimes[index];
    if (attacks.has(tick)) upcoming = tick;
    if (upcoming !== undefined) nextAttack.set(tick, upcoming);
  }
  let lastRelease: number | undefined;
  let sounding = 0;
  for (const tick of eventTimes) {
    const attacked = attacks.get(tick) ?? [];
    const released = releases.get(tick) ?? [];
    sounding -= released.length;
    rhythms.set(tick, {
      startingVoices: attacked.length,
      endingVoices: released.length,
      soundAcross: sounding > 0,
      nextAttack: nextAttack.get(tick),
      longestRelease: Math.max(0, ...released),
    });
    sounding += attacked.length;
    // 还要枚举「换气后的重起」与「不在小节线上的齐收」。
    if (
      released.length >= coordinatedVoices ||
      (attacked.length >= coordinatedVoices && lastRelease !== undefined)
    )
      ticks.add(tick);
    if (lastRelease !== undefined) previousRelease.set(tick, lastRelease);
    if (released.length) lastRelease = tick;
  }
  return {
    openingTick,
    opening: measureAt(timeline, openingTick),
    openingPosition: measurePosition(timeline, openingTick),
    pickup,
    articulated,
    releases,
    attacks,
    averageDuration,
    establishedByTick,
    barlines,
    rhythms,
    previousRelease,
    nextAttack,
    sopranoFigure: melodicFigureMatcher(
      project.satbTracks?.find((track) => track.id === "soprano"),
    ),
    bassFigure: melodicFigureMatcher(
      project.satbTracks?.find((track) => track.id === "bass"),
    ),
    hasFixedBoundary:
      project.structure?.phraseBoundaries?.some(
        (boundary) => boundary.source === "manual" || boundary.locked,
      ) ?? false,
    ticks: [...ticks].sort((left, right) => left - right),
  };
}
