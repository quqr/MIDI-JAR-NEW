import {
  chordIdentityInversion,
  isSeventhStructure,
  primaryHarmonyInterpretation,
} from "../../model/chord";
import { metricPositionAt, type MetricTimeline } from "../../model/metric";
import type { ChordRegion } from "../../model/session";
import { nextAttackAfter, type EffectiveRange } from "./projectScan";
import { functionalFamily } from "./reading";
import { shortOpeningMeasure } from "./segmentation";
import { measureAt, sameKey } from "./timelineEvidence";
import type { PhraseAnalysisInput } from "./types";

/**
 * 事件级评分的权重表与三个纯计算辅助。
 * 来源：SATB-Master `harmony/phrase/analyze.ts` 的 `eventThresholds` /
 * `eventWeights` / `alignedPickupTicks` / `phraseRhythmEvents` / `harmonyEndingScore`。
 */

export const eventThresholds = {
  maxRequiredReleaseVoices: 3,
  fullEnsembleVoices: 4,
  releaseLookbackBeats: 2,
  longReleaseAverageRatio: 1.4,
  shortBreathBeats: 0.5,
  dominantArrivalBeats: 2,
  detachedClosureBeats: 2,
  heldDominantDurationRatio: 2,
  phraseGridMeasures: 4,
  earliestRecurrentMeasureDistance: 4,
  recurrencePeriodMeasures: 2,
  minimumScoreExclusive: 0,
} as const;

export const eventWeights = {
  structuralBreath: 3,
  heldDominant: 1,
  restart: 2,
  pauseBarline: 1,
  resetAlignment: 2,
  pause: 6,
  longRelease: 3,
  wholeBarRelease: 1,
  dominant: 2,
  cadence: 4,
  reprise: 7,
  tonicRestart: 1,
  fourBarGrid: 1,
  pickup: 1,
  sustainedVoice: -2,
  continuousHarmony: -3,
  unstable: -5,
  divisionCost: 4,
  establishedMinimum: 4,
} as const;

export function alignedPickupTicks(
  project: PhraseAnalysisInput,
  timeline: MetricTimeline,
  range: EffectiveRange,
) {
  const firstAttack = nextAttackAfter(project, range.startTick);
  if (firstAttack === undefined) return new Set<number>();
  const first = measureAt(timeline, firstAttack);
  if (!first) return new Set<number>();
  const position = metricPositionAt(timeline, firstAttack);
  const shortOpening = first === shortOpeningMeasure(timeline);
  if (!shortOpening && (!position || position.role === "downbeat"))
    return new Set<number>();
  const pickupBeats = (first.endTick - firstAttack) / first.beatLength;
  return new Set(
    timeline.measures.flatMap((measure) => {
      const tick =
        measure.startTick +
        (measure.numerator - pickupBeats) * measure.beatLength;
      return Number.isInteger(tick) &&
        tick > measure.startTick &&
        tick < measure.endTick &&
        tick > firstAttack
        ? [tick]
        : [];
    }),
  );
}

export function phraseRhythmEvents(project: PhraseAnalysisInput) {
  const notes = project.satbTracks?.flatMap((track) => track.notes) ?? [];
  const averageDuration = notes.length
    ? notes.reduce((total, note) => total + note.durationTicks, 0) /
      notes.length
    : 0;
  const releases = new Map<number, number[]>();
  const attacks = new Map<number, number[]>();
  const add = (
    events: Map<number, number[]>,
    tick: number,
    duration: number,
  ) => {
    const durations = events.get(tick) ?? [];
    durations.push(duration);
    events.set(tick, durations);
  };
  for (const note of notes) {
    add(releases, note.startTick + note.durationTicks, note.durationTicks);
    add(attacks, note.startTick, note.durationTicks);
  }
  return { averageDuration, releases, attacks };
}

export function harmonyEndingScore(
  terminal: ChordRegion | undefined,
  previous: ChordRegion | undefined,
  endsOnDominant: boolean,
  hasRelease: boolean,
) {
  if (!terminal?.semantics) return { closure: 0, unstable: false };
  const reading = primaryHarmonyInterpretation(terminal.semantics);
  const inversion = chordIdentityInversion(terminal.identity);
  const previousReading =
    previous?.semantics && primaryHarmonyInterpretation(previous.semantics);
  const coherent =
    !reading.localKey ||
    !previousReading?.localKey ||
    sameKey(reading.localKey, previousReading.localKey);
  const fromDominant =
    coherent &&
    previousReading?.degree === 5 &&
    functionalFamily(previous) === "dominant" &&
    previous &&
    chordIdentityInversion(previous.identity) === 0;
  const cadentialSixFour =
    coherent && previous?.semantics?.cadenceRole === "cadential64";
  const authenticOrDeceptive =
    fromDominant &&
    hasRelease &&
    ((reading.degree === 1 &&
      inversion === 0 &&
      functionalFamily(terminal) === "tonic") ||
      (reading.degree === 6 &&
        inversion === 0 &&
        functionalFamily(terminal) !== undefined));
  const unstable =
    Boolean(reading.appliedTarget) ||
    reading.degree === 7 ||
    (inversion === 2 && terminal.semantics.cadenceRole !== "cadential64") ||
    (reading.degree === 5 &&
      inversion > 0 &&
      isSeventhStructure(terminal.identity.structure));
  const closure =
    authenticOrDeceptive ||
    (endsOnDominant && inversion === 0 && cadentialSixFour)
      ? eventWeights.cadence
      : endsOnDominant && inversion === 0
        ? eventWeights.dominant
        : 0;
  return { closure, unstable };
}
