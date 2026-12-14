import {
  chordIdentityEquals,
  chordIdentityToneSpellings,
  type ChordIdentity,
} from "../../model/chord";
import {
  keyDeclarationEquals,
  pitchClassEquals,
  spelledPitchEquals,
  toMidi,
  writtenInterval,
  type SpelledPitch,
} from "../../model/pitch";
import { VOICE_ORDER, type VoiceId } from "../../model/ids";
import type { AnalysisNote, AnalysisSlice } from "../analysis/types";
import {
  hasCompleteWrittenTertianVoicing,
  readSoundingTertianIdentity,
  soundsCompleteWrittenChord,
} from "./writtenVoicing";
import { writtenStepDirection } from "./ornamentalMotion";

/**
 * 实写延展：物理折回与邻音运动构成结构关系，中间和弦保留自身成员与低音。
 * 来源：SATB-Master `harmony/facts/prolongation.ts`（328 行，已按语义拆分）。
 *
 * 拆分：本文件放「延展读取 + 成对邻音运动」，包络式下的邻音对在
 * `prolongationEnclosure`，经过运动与 T6–D64–T 装饰在 `prolongationPassing`。
 * 调用方仍从 `facts/prolongation` 导入。
 */

export type WrittenProlongationFrame = Pick<
  AnalysisSlice,
  "tick" | "endTick" | "key" | "notes" | "completeSatb"
>;

export interface WrittenProlongation {
  readonly departureTick: number;
  readonly fromTick: number;
  readonly returnTick: number;
  readonly anchorIdentity: ChordIdentity;
  readonly surfaceIdentity: ChordIdentity;
  readonly bass: AnalysisNote;
  readonly voices: readonly {
    readonly voice: VoiceId;
    readonly departure: AnalysisNote;
    readonly middle: AnalysisNote;
    readonly arrival: AnalysisNote;
    readonly motion: "common-tone" | "neighbor";
  }[];
}

export function readWrittenProlongation(
  left: WrittenProlongationFrame | undefined,
  middle: WrittenProlongationFrame,
  right: WrittenProlongationFrame | undefined,
  boundaries: readonly number[],
): WrittenProlongation | undefined {
  const bass = middle.notes.bass;
  if (
    !left?.completeSatb ||
    !right?.completeSatb ||
    !middle.completeSatb ||
    !bass ||
    left.endTick !== middle.tick ||
    middle.endTick !== right.tick ||
    !keyDeclarationEquals(left.key, middle.key) ||
    !keyDeclarationEquals(middle.key, right.key) ||
    boundaries.some((tick) => left.tick < tick && tick <= right.tick)
  )
    return;

  const voices: Array<WrittenProlongation["voices"][number]> = [];
  for (const voice of VOICE_ORDER) {
    const departure = left.notes[voice],
      note = middle.notes[voice],
      arrival = right.notes[voice];
    if (
      !departure ||
      !note ||
      !arrival ||
      departure.nonChordToneRole ||
      note.nonChordToneRole ||
      arrival.nonChordToneRole ||
      !spelledPitchEquals(departure.pitch, arrival.pitch)
    )
      return;
    const common = spelledPitchEquals(departure.pitch, note.pitch);
    if (!common) {
      if (
        note.startTick !== middle.tick ||
        arrival.startTick !== right.tick ||
        !returnsByWrittenStep(departure, note, arrival)
      )
        return;
    }
    voices.push({
      voice,
      departure,
      middle: note,
      arrival,
      motion: common ? "common-tone" : "neighbor",
    });
  }
  if (
    !voices.some((voice) => voice.motion === "common-tone") ||
    !voices.some((voice) => voice.motion === "neighbor")
  )
    return;

  const anchor = readSoundingTertianIdentity(left);
  if (
    !anchor ||
    anchor.structure.kind !== "tertian" ||
    (anchor.structure.quality !== "major" &&
      anchor.structure.quality !== "minor") ||
    !voices.some(
      (voice) =>
        voice.motion === "common-tone" &&
        pitchClassEquals(voice.middle.pitch, anchor.root),
    )
  )
    return;
  const arrival = readSoundingTertianIdentity(right);
  if (!arrival || !chordIdentityEquals(anchor, arrival)) return;
  const surface = readSoundingTertianIdentity(middle);
  if (
    !surface ||
    surface.structure.kind !== "tertian" ||
    surface.structure.quality !== "diminished7"
  )
    return;

  return Object.freeze({
    departureTick: left.tick,
    fromTick: middle.tick,
    returnTick: right.tick,
    anchorIdentity: anchor,
    surfaceIdentity: surface,
    bass,
    voices: Object.freeze(voices.map((item) => Object.freeze(item))),
  });
}

export function readSliceProlongations(
  slices: readonly AnalysisSlice[],
  boundaries: readonly number[],
): ReadonlyMap<number, WrittenProlongation> {
  const facts = new Map<number, WrittenProlongation>();
  for (let i = 1; i + 1 < slices.length; i++) {
    const fact = readWrittenProlongation(
      slices[i - 1],
      slices[i],
      slices[i + 1],
      boundaries,
    );
    if (fact) facts.set(fact.fromTick, fact);
  }
  return facts;
}

export function returnsByWrittenStep(
  first: AnalysisNote,
  middle: AnalysisNote,
  last: AnalysisNote,
) {
  if (
    first.nonChordToneRole ||
    last.nonChordToneRole ||
    (middle.nonChordToneRole && middle.nonChordToneRole !== "neighbor") ||
    !spelledPitchEquals(first.pitch, last.pitch) ||
    first.startTick + first.durationTicks !== middle.startTick ||
    middle.startTick + middle.durationTicks !== last.startTick ||
    middle.durationTicks > Math.min(first.durationTicks, last.durationTicks)
  )
    return false;
  return writtenStepDirection(first, middle, false) !== 0;
}

function formsThirdOrSixth(lower: SpelledPitch, upper: SpelledPitch) {
  const interval = writtenInterval(lower, upper);
  const steps = interval.diatonicSteps % 7;
  const semitones = interval.semitones % 12;
  return (
    (steps === 2 && (semitones === 3 || semitones === 4)) ||
    (steps === 5 && (semitones === 8 || semitones === 9))
  );
}

/** 两声部都完成实写级进并折回后，平行邻音要求两个位置都是大小三/六度（可复合）。 */
export function supportsPairedNeighborMotion(
  lowerBefore: SpelledPitch,
  upperBefore: SpelledPitch,
  lowerNeighbor: SpelledPitch,
  upperNeighbor: SpelledPitch,
) {
  const lowerMotion = writtenInterval(lowerBefore, lowerNeighbor);
  const upperMotion = writtenInterval(upperBefore, upperNeighbor);
  return (
    lowerMotion.diatonicSteps !== upperMotion.diatonicSteps ||
    (formsThirdOrSixth(lowerBefore, upperBefore) &&
      formsThirdOrSixth(lowerNeighbor, upperNeighbor))
  );
}

export type NeighborFrame = Pick<
  AnalysisSlice,
  "tick" | "notes" | "completeSatb"
>;

/** 返回两侧同一下方和声支撑的上方辅助音。 */
export function writtenNeighborsOverHeldBass(
  identity: ChordIdentity,
  before: NeighborFrame,
  middle: NeighborFrame,
  after: NeighborFrame,
) {
  if (!before.completeSatb || !middle.completeSatb || !after.completeSatb)
    return;
  const bass = before.notes.bass!;
  if (
    !soundsCompleteWrittenChord(
      identity,
      VOICE_ORDER.map((voice) => before.notes[voice]!),
      bass,
    )
  )
    return;
  const tones = chordIdentityToneSpellings(identity);
  const neighbors: string[] = [];
  for (const voice of VOICE_ORDER) {
    const first = before.notes[voice]!,
      note = middle.notes[voice]!,
      last = after.notes[voice]!;
    if (
      last.nonChordToneRole ||
      !spelledPitchEquals(first.pitch, last.pitch) ||
      toMidi(note.pitch) < toMidi(bass.pitch)
    )
      return;
    if (first.id === note.id && note.id === last.id) continue;
    if (
      voice === "bass" ||
      note.startTick !== middle.tick ||
      last.startTick !== after.tick ||
      tones.some((tone) => pitchClassEquals(tone, note.pitch)) ||
      !returnsByWrittenStep(first, note, last)
    )
      return;
    neighbors.push(note.id);
  }
  if (
    !neighbors.length ||
    hasCompleteWrittenTertianVoicing(
      VOICE_ORDER.map((voice) => middle.notes[voice]!.pitch),
    )
  )
    return;
  return neighbors;
}

export * from "./prolongationEnclosure";
export * from "./prolongationPassing";
