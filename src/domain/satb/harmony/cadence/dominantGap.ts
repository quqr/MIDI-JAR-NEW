import {
  chordIdentityEquals,
  chordIdentityInversion,
  chordIdentityToneSpellings,
  type ChordIdentity,
} from "../../model/chord";
import {
  isWrittenStep,
  pitchClassEquals,
  toMidi,
  writtenInterval,
  type SpelledPitchClass,
} from "../../model/pitch";
import { VOICE_ORDER } from "../../model/ids";
import { compareMetricStrength, type MetricPosition } from "../../model/metric";
import type { AnalysisSlice } from "../analysis/types";
import {
  hasCompleteWrittenTertianVoicing,
  soundsCompleteWrittenChord,
} from "../facts/writtenVoicing";
import { writtenNeighborsOverHeldBass } from "../facts/prolongation";
import {
  dominantAndTonicIdentities,
  endOf,
  isCertainSubdivision,
} from "./cadentialVoicing";
import { tonicBassGapFrames } from "./tonicArrival";
import type { CadenceEvidence, CadenceSpanFacts } from "./model";

/**
 * 属七到主之间一个未标记切片的桥接，以及持续属上的辅助音。
 * 来源：SATB-Master `harmony/cadence/authenticEndings.ts` 第 303–454 行。
 */

function seventhResolutionId(
  before: AnalysisSlice,
  landing: AnalysisSlice,
  tonic: CadenceSpanFacts,
  slices: readonly AnalysisSlice[],
  voice: (typeof VOICE_ORDER)[number],
  beatTicks: number,
) {
  const seventh = before.notes[voice]!;
  const tones = chordIdentityToneSpellings(tonic.chord!.identity);
  for (const index of tonic.span.sliceIndices) {
    const part = slices[index];
    const resolution = part.notes[voice];
    if (
      !part.completeSatb ||
      part.tick > landing.tick + beatTicks ||
      part.key.id !== landing.key.id ||
      part.notes.bass?.id !== landing.notes.bass?.id ||
      !resolution ||
      resolution.nonChordToneRole
    )
      return;
    if (resolution.id === seventh.id) {
      // 后到的解决不能跨越同一低音上听到的另一个和声。
      if (
        VOICE_ORDER.some(
          (id) =>
            id !== voice &&
            (part.notes[id]!.nonChordToneRole ||
              !tones.some((tone) =>
                pitchClassEquals(part.notes[id]!.pitch, tone),
              )),
        )
      )
        return;
      continue;
    }
    const motion = writtenInterval(seventh.pitch, resolution.pitch);
    const notes = VOICE_ORDER.map((voiceId) => part.notes[voiceId]!);
    const resolves =
      resolution.startTick === part.tick &&
      seventh.startTick + seventh.durationTicks === part.tick &&
      pitchClassEquals(resolution.pitch, tones[1]) &&
      motion.diatonicSteps === -1 &&
      motion.semitones < 0 &&
      isWrittenStep(motion) &&
      soundsCompleteWrittenChord(
        tonic.chord!.identity,
        notes,
        part.notes.bass!,
      );
    return resolves ? resolution.id : undefined;
  }
}

function sopranoGapNote(
  before: AnalysisSlice,
  middle: AnalysisSlice,
  landing: AnalysisSlice,
  source: ChordIdentity,
  target: ChordIdentity,
  sourceTones: readonly SpelledPitchClass[],
) {
  const origin = before.notes.soprano!;
  const surface = middle.notes.soprano!;
  const arrival = landing.notes.soprano!;
  const beforeNotes = VOICE_ORDER.map((voice) => before.notes[voice]!);
  const landingTop = toMidi(arrival.pitch);
  const landingBass = toMidi(landing.notes.bass!.pitch);
  if (
    !soundsCompleteWrittenChord(source, beforeNotes, before.notes.bass!) ||
    VOICE_ORDER.some((voice) => {
      const pitch = toMidi(landing.notes[voice]!.pitch);
      return pitch < landingBass || pitch > landingTop;
    }) ||
    !pitchClassEquals(landing.notes.bass!.pitch, target.bass) ||
    landing.notes.bass!.startTick !== landing.tick ||
    !pitchClassEquals(origin.pitch, sourceTones[2]) ||
    surface.startTick !== middle.tick ||
    endOf(surface) !== landing.tick ||
    origin.id === surface.id ||
    surface.nonChordToneRole ||
    arrival.nonChordToneRole ||
    arrival.startTick !== landing.tick ||
    !pitchClassEquals(arrival.pitch, target.root) ||
    VOICE_ORDER.some(
      (voice) =>
        voice !== "soprano" &&
        middle.notes[voice]?.id !== before.notes[voice]?.id,
    ) ||
    hasCompleteWrittenTertianVoicing(
      VOICE_ORDER.map((voice) => middle.notes[voice]!.pitch),
    )
  )
    return;

  const into = writtenInterval(origin.pitch, surface.pitch);
  const out = writtenInterval(surface.pitch, arrival.pitch);
  // 重配已确立的属，或从上方辅助音以反向三度直达主音（斯波索宾 §43.1–2）。
  if (
    sourceTones.some((tone) => pitchClassEquals(surface.pitch, tone)) ||
    (into.diatonicSteps === 1 &&
      isWrittenStep(into) &&
      into.semitones > 0 &&
      out.diatonicSteps === -2 &&
      (out.semitones === -3 || out.semitones === -4))
  )
    return surface;
}

/** 完整属七与其实写主音落点之间，一个弱位女高起音的桥接；空隙只提供证据，不成为和弦区段。 */
export function dominantLandingGapEvidence(
  dominant: CadenceSpanFacts,
  tonic: CadenceSpanFacts,
  slices: readonly AnalysisSlice[],
  metricAt: (tick: number) => MetricPosition | undefined,
  beatTicks: number,
): CadenceEvidence | undefined {
  const identities = dominantAndTonicIdentities(dominant, tonic);
  if (!identities) return;
  const { source, target } = identities;
  const sourceInversion = chordIdentityInversion(source);
  const targetInversion = chordIdentityInversion(target);
  if (
    !(
      (sourceInversion === 0 && targetInversion === 0) ||
      (sourceInversion === 3 && targetInversion === 1)
    )
  )
    return;

  const frames = tonicBassGapFrames(dominant, tonic, slices, beatTicks / 2);
  if (!frames) return;
  const { before, suspension: middle, landing } = frames;
  const metric = metricAt(middle.tick);
  if (
    !isCertainSubdivision(metric) ||
    compareMetricStrength(metricAt(landing.tick), metric) !== "stronger"
  )
    return;

  const sourceTones = chordIdentityToneSpellings(source);
  const targetTones = chordIdentityToneSpellings(target);
  const surface = sopranoGapNote(
    before,
    middle,
    landing,
    source,
    target,
    sourceTones,
  );
  if (!surface) return;

  const leadingVoice = VOICE_ORDER.find((voice) =>
    pitchClassEquals(before.notes[voice]!.pitch, sourceTones[1]),
  )!;
  const seventhVoice = VOICE_ORDER.find((voice) =>
    pitchClassEquals(before.notes[voice]!.pitch, sourceTones[3]),
  )!;
  const leading = landing.notes[leadingVoice]!;
  const step = writtenInterval(
    before.notes[leadingVoice]!.pitch,
    leading.pitch,
  );
  const leadingAscends =
    pitchClassEquals(leading.pitch, target.root) &&
    step.diatonicSteps === 1 &&
    step.semitones === 1;
  const leadingFallsToFifth =
    sourceInversion === 0 &&
    pitchClassEquals(leading.pitch, targetTones[2]) &&
    step.diatonicSteps === -2 &&
    step.semitones === -4;
  if (
    leading.startTick !== landing.tick ||
    leading.nonChordToneRole ||
    !(leadingAscends || leadingFallsToFifth)
  )
    return;
  const resolvedSeventh = seventhResolutionId(
    before,
    landing,
    tonic,
    slices,
    seventhVoice,
    beatTicks,
  );
  if (!resolvedSeventh) return;

  return {
    code: "dominant-before-tonic-gap",
    value: "属七低音及两个内声部保持，弱位女高换音后实奏落主",
    refs: [
      ...new Set([
        surface.id,
        before.notes.bass!.id,
        leading.id,
        before.notes[seventhVoice]!.id,
        resolvedSeventh,
      ]),
    ],
  };
}

/** 斯波索宾 §40.1–2、40.4：同一个静止的属内两个折回的上方辅助音。 */
export function dominantNeighborEvidence(
  left: CadenceSpanFacts,
  right: CadenceSpanFacts,
  slices: readonly AnalysisSlice[],
  metricAt: (tick: number) => MetricPosition | undefined,
): CadenceEvidence | undefined {
  const identity = left.chord?.identity;
  if (
    !identity ||
    !right.chord ||
    !chordIdentityEquals(identity, right.chord.identity) ||
    identity.structure.kind !== "tertian" ||
    identity.structure.alterations.length ||
    identity.structure.extensions.length ||
    (identity.structure.quality !== "major" &&
      identity.structure.quality !== "dominant7")
  )
    return;

  const lastIndex = left.span.sliceIndices[left.span.sliceIndices.length - 1];
  const before = lastIndex === undefined ? undefined : slices[lastIndex];
  const after = slices[right.span.sliceIndices[0]];
  const middle = before && slices[before.index + 1];
  if (
    !middle ||
    !after ||
    after.index !== middle.index + 1 ||
    middle.chord ||
    before.endTick !== left.span.toTick ||
    middle.tick !== before.endTick ||
    middle.endTick !== right.span.fromTick ||
    after.tick !== middle.endTick ||
    before.key.id !== middle.key.id ||
    middle.key.id !== after.key.id ||
    !before.completeSatb ||
    !middle.completeSatb ||
    !after.completeSatb
  )
    return;
  const metric = metricAt(middle.tick);
  if (metric?.confidence !== "certain" || metric.level >= 2) return;

  if (!pitchClassEquals(middle.notes.bass!.pitch, identity.root)) return;
  const neighbors = writtenNeighborsOverHeldBass(
    identity,
    before,
    middle,
    after,
  );
  if (neighbors?.length !== 2) return;

  return {
    code: "dominant-neighbor-prolongation",
    value: "持续属低音上的两个弱位辅助音同声部折回，属功能连续",
    refs: neighbors,
  };
}
