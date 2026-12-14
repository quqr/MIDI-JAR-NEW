import {
  chordIdentityInversion,
  chordIdentityToneSpellings,
} from "../../model/chord";
import {
  isWrittenStep,
  pitchClassEquals,
  spelledPitchEquals,
  toMidi,
  writtenInterval,
} from "../../model/pitch";
import { VOICE_ORDER } from "../../model/ids";
import { compareMetricStrength, type MetricPosition } from "../../model/metric";
import type { AnalysisSlice } from "../analysis/types";
import {
  hasCompleteWrittenTertianVoicing,
  soundsCompleteWrittenChord,
} from "../facts/writtenVoicing";
import {
  dominantAndTonicIdentities,
  endOf,
  hasCadentialWrittenVoicing,
  isCertainSubdivision,
  isRootDominantBassMotion,
  upperVoices,
} from "./cadentialVoicing";
import type { CadenceEvidence, CadenceSpanFacts } from "./model";

/**
 * 主音低音先到 / 三声部延留：落主但上声部仍保持属和声的中间帧。
 * 来源：SATB-Master `harmony/cadence/authenticEndings.ts` 第 504–622、624–690 行。
 */

function hasStagedTonicBass(
  before: AnalysisSlice,
  early: AnalysisSlice,
  landing: AnalysisSlice,
  inversion: number,
) {
  const earlyBass = early.notes.bass!;
  const landingBass = landing.notes.bass!;
  if (
    earlyBass.startTick !== early.tick ||
    (earlyBass.nonChordToneRole &&
      earlyBass.nonChordToneRole !== "anticipation") ||
    !spelledPitchEquals(earlyBass.pitch, landingBass.pitch)
  )
    return false;

  const bassMotion = writtenInterval(before.notes.bass!.pitch, earlyBass.pitch);
  return inversion === 0
    ? isRootDominantBassMotion(bassMotion)
    : bassMotion.diatonicSteps === -1 &&
        isWrittenStep(bassMotion) &&
        (inversion === 3 || bassMotion.semitones === -2);
}

function stagedUpperVoiceRefs(
  before: AnalysisSlice,
  early: AnalysisSlice,
  landing: AnalysisSlice,
  source: Parameters<typeof chordIdentityToneSpellings>[0],
  target: Parameters<typeof chordIdentityToneSpellings>[0],
) {
  const [, leading, fifth, seventh] = chordIdentityToneSpellings(source);
  const tonicTones = chordIdentityToneSpellings(target);
  const [root, third] = tonicTones;
  const earlyBass = early.notes.bass!;
  const heldTendencies: string[] = [];

  for (const voice of upperVoices) {
    const old = before.notes[voice]!,
      middle = early.notes[voice]!,
      next = landing.notes[voice]!;
    if (toMidi(middle.pitch) < toMidi(earlyBass.pitch)) return;
    if (tonicTones.some((tone) => pitchClassEquals(middle.pitch, tone)))
      continue;

    if (next.startTick !== landing.tick || endOf(middle) !== landing.tick)
      return;
    const motion = writtenInterval(middle.pitch, next.pitch);
    const isLeading = pitchClassEquals(middle.pitch, leading);
    const isSeventh = pitchClassEquals(middle.pitch, seventh);
    if (isLeading || isSeventh) {
      const resolves = isLeading
        ? pitchClassEquals(next.pitch, root) &&
          motion.diatonicSteps === 1 &&
          motion.semitones === 1
        : pitchClassEquals(next.pitch, third) &&
          motion.diatonicSteps === -1 &&
          motion.semitones < 0 &&
          isWrittenStep(motion);
      if (old.id !== middle.id || !resolves) return;
      heldTendencies.push(middle.id, next.id);
      continue;
    }
    if (
      !pitchClassEquals(middle.pitch, fifth) ||
      !pitchClassEquals(next.pitch, root) ||
      motion.diatonicSteps !== -1 ||
      motion.semitones >= 0 ||
      !isWrittenStep(motion)
    )
      return;
  }
  // 三声部全部原样保持的情况由独立的「三延留」证明处理。
  if (
    heldTendencies.length &&
    upperVoices.some(
      (voice) => before.notes[voice]!.id !== early.notes[voice]!.id,
    )
  ) {
    return heldTendencies;
  }
}

/** 主低音先到，整个和弦后到；实写趋向音把短切片接到两个和声上（§36.4、42.1–2）。 */
export function stagedTonicArrivalEvidence(
  dominant: CadenceSpanFacts,
  tonic: CadenceSpanFacts,
  slices: readonly AnalysisSlice[],
  metricAt: (tick: number) => MetricPosition | undefined,
  beatTicks: number | undefined,
): CadenceEvidence | undefined {
  if (!beatTicks) return;
  const identities = dominantAndTonicIdentities(dominant, tonic);
  if (!identities) return;
  const { source, target } = identities;
  const inversion = chordIdentityInversion(source);
  const targetInversion = chordIdentityInversion(target);
  const supported =
    inversion === 3
      ? targetInversion === 1
      : (inversion === 0 || inversion === 2) && targetInversion === 0;
  if (!supported) return;

  const frames = tonicBassGapFrames(dominant, tonic, slices, beatTicks);
  if (!frames) return;
  const { before, suspension: early, landing } = frames;
  if (
    !hasCadentialWrittenVoicing(before, source, inversion === 0) ||
    !hasCadentialWrittenVoicing(landing, target, false) ||
    !hasStagedTonicBass(before, early, landing, inversion)
  )
    return;

  const earlyBass = early.notes.bass!;
  const onset = metricAt(early.tick);
  const resolution = metricAt(landing.tick);
  const anticipates =
    isCertainSubdivision(onset) &&
    compareMetricStrength(resolution, onset) === "stronger";
  const sustains =
    onset?.role === "downbeat" &&
    earlyBass.id === landing.notes.bass!.id &&
    compareMetricStrength(onset, resolution) === "stronger";
  if (!anticipates && !sustains) return;

  const upperRefs = stagedUpperVoiceRefs(
    before,
    early,
    landing,
    source,
    target,
  );
  if (!upperRefs) return;
  return {
    code: "staged-tonic-arrival",
    value: "主低音先到，属和弦的持续趋向音在原声部解决后完整落主",
    refs: [earlyBass.id, ...upperRefs],
  };
}

/** 两个同实写调号的和弦区段之间，一个发声但无标记的切片。 */
function unlabelledTonicGapFrames(
  dominant: CadenceSpanFacts,
  tonic: CadenceSpanFacts,
  slices: readonly AnalysisSlice[],
  beatTicks: number,
) {
  const lastIndex =
    dominant.span.sliceIndices[dominant.span.sliceIndices.length - 1];
  const before = lastIndex === undefined ? undefined : slices[lastIndex];
  const suspension = before && slices[before.index + 1];
  const landing = tonic.boundarySlice;
  if (
    !before?.completeSatb ||
    !suspension?.completeSatb ||
    !landing?.completeSatb ||
    suspension.chord ||
    before.endTick !== dominant.span.toTick ||
    suspension.tick !== before.endTick ||
    suspension.endTick !== tonic.span.fromTick ||
    landing.tick !== suspension.endTick ||
    landing.index !== suspension.index + 1 ||
    before.key.id !== suspension.key.id ||
    suspension.key.id !== landing.key.id ||
    suspension.endTick - suspension.tick > beatTicks
  )
    return;
  return { before, suspension, landing };
}

export function tonicBassGapFrames(
  dominant: CadenceSpanFacts,
  tonic: CadenceSpanFacts,
  slices: readonly AnalysisSlice[],
  beatTicks: number,
) {
  return unlabelledTonicGapFrames(dominant, tonic, slices, beatTicks);
}

/** 斯波索宾 §37.1–2、14.4：原位属七在主低音上解决，三个上声部延留后解决。 */
export function tonicBassSuspensionEvidence(
  dominant: CadenceSpanFacts,
  tonic: CadenceSpanFacts,
  slices: readonly AnalysisSlice[],
  metricAt: (tick: number) => MetricPosition | undefined,
  beatTicks: number | undefined,
): CadenceEvidence | undefined {
  const source = dominant.chord?.identity;
  const target = tonic.chord?.identity;
  if (
    !source ||
    !target ||
    !beatTicks ||
    source.structure.kind !== "tertian" ||
    source.structure.quality !== "dominant7" ||
    source.structure.extensions.length ||
    source.structure.alterations.length ||
    target.structure.kind !== "tertian" ||
    target.structure.quality !== tonic.key.mode ||
    target.structure.extensions.length ||
    target.structure.alterations.length ||
    tonic.span.semantics?.cadenceRole ||
    !pitchClassEquals(target.root, tonic.key.tonic) ||
    chordIdentityInversion(source) !== 0 ||
    chordIdentityInversion(target) !== 0
  )
    return;

  const frames = tonicBassGapFrames(dominant, tonic, slices, beatTicks);
  if (!frames) return;
  const { before, suspension, landing } = frames;

  const onset = metricAt(suspension.tick);
  if (
    onset?.role !== "downbeat" ||
    compareMetricStrength(onset, metricAt(before.tick)) !== "stronger" ||
    compareMetricStrength(onset, metricAt(landing.tick)) !== "stronger"
  )
    return;

  const prepared = VOICE_ORDER.map((voice) => before.notes[voice]!);
  const bass = suspension.notes.bass!;
  const bassMotion = writtenInterval(before.notes.bass!.pitch, bass.pitch);
  const bassResolves =
    (bassMotion.diatonicSteps === 3 && bassMotion.semitones === 5) ||
    (bassMotion.diatonicSteps === -4 && bassMotion.semitones === -7);
  if (
    !soundsCompleteWrittenChord(source, prepared, before.notes.bass!) ||
    bass.nonChordToneRole ||
    bass.startTick !== suspension.tick ||
    bass.id !== landing.notes.bass!.id ||
    !pitchClassEquals(bass.pitch, target.bass) ||
    !bassResolves ||
    hasCompleteWrittenTertianVoicing(
      VOICE_ORDER.map((voice) => suspension.notes[voice]!.pitch),
    )
  )
    return;

  const [, leading, fifth, seventh] = chordIdentityToneSpellings(source);
  const [root, third] = chordIdentityToneSpellings(target);
  const bassMidi = toMidi(bass.pitch);
  const topMidi = toMidi(landing.notes.soprano!.pitch);
  for (const voice of upperVoices) {
    const origin = before.notes[voice]!;
    const held = suspension.notes[voice]!;
    const resolved = landing.notes[voice]!;
    if (
      held.id !== origin.id ||
      toMidi(held.pitch) < bassMidi ||
      resolved.nonChordToneRole ||
      resolved.startTick !== landing.tick ||
      origin.startTick + origin.durationTicks !== landing.tick ||
      toMidi(resolved.pitch) < bassMidi ||
      toMidi(resolved.pitch) > topMidi
    )
      return;
    const interval = writtenInterval(origin.pitch, resolved.pitch);
    if (!isWrittenStep(interval)) return;
    if (pitchClassEquals(origin.pitch, leading)) {
      if (
        interval.diatonicSteps !== 1 ||
        interval.semitones !== 1 ||
        !pitchClassEquals(resolved.pitch, root)
      )
        return;
    } else if (
      interval.diatonicSteps !== -1 ||
      !(
        (pitchClassEquals(origin.pitch, fifth) &&
          pitchClassEquals(resolved.pitch, root)) ||
        (pitchClassEquals(origin.pitch, seventh) &&
          pitchClassEquals(resolved.pitch, third))
      )
    )
      return;
  }

  return {
    code: "tonic-bass-suspension",
    value: "强拍低音先落主音，持续的属七三、五、七音在同声部解决",
    refs: [
      bass.id,
      ...upperVoices.flatMap((voice) => [
        before.notes[voice]!.id,
        landing.notes[voice]!.id,
      ]),
    ],
  };
}
