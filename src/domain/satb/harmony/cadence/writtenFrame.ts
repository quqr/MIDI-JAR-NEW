import type { ChordIdentity } from "../../model/chord";
import { isWrittenStep, writtenInterval } from "../../model/pitch";
import { VOICE_ORDER } from "../../model/ids";
import type { MetricPosition } from "../../model/metric";
import type { AnalysisNote, AnalysisSlice } from "../analysis/types";
import { soundsCompleteWrittenChord } from "../facts/writtenVoicing";
import type { CadenceSpanFacts } from "./model";

/**
 * 终止式判定里的实写帧小工具。
 * 来源：SATB-Master `harmony/cadence/phraseEndings.ts` 中的同名私有函数。
 */

export function writtenNotes(slice: AnalysisSlice) {
  return VOICE_ORDER.map((voice) => slice.notes[voice]!);
}

export function endsAt(note: AnalysisNote, tick: number) {
  return note.startTick + note.durationTicks === tick;
}

export function releasesInto(
  source: AnalysisNote,
  landing: AnalysisNote,
  tick: number,
) {
  return endsAt(source, tick) && landing.startTick === tick;
}

export function strongPosition(metric: MetricPosition | undefined) {
  return !!metric && metric.confidence !== "ambiguous" && metric.level >= 2;
}

export function sharesWrittenKey(
  fact: CadenceSpanFacts,
  slices: readonly AnalysisSlice[],
  keyId: string,
) {
  return fact.span.sliceIndices.every(
    (index) => slices[index].key.id === keyId,
  );
}

export function isPlainTriad(identity: ChordIdentity) {
  const structure = identity.structure;
  return (
    structure.kind === "tertian" &&
    (structure.quality === "major" || structure.quality === "minor") &&
    !structure.extensions.length &&
    !structure.alterations.length
  );
}

export function plain(
  identity: ChordIdentity,
  quality: "major" | "minor" | "dominant7",
) {
  const structure = identity.structure;
  return (
    structure.kind === "tertian" &&
    structure.quality === quality &&
    !structure.alterations.length &&
    !structure.extensions.length
  );
}

export function soundsAs(slice: AnalysisSlice, identity: ChordIdentity) {
  return (
    slice.completeSatb &&
    soundsCompleteWrittenChord(identity, writtenNotes(slice), slice.notes.bass!)
  );
}

/** 实写到 throughTick 仍在发声的完整音位。 */
export function hasWrittenVoicing(
  slice: AnalysisSlice,
  identity: ChordIdentity,
  throughTick: number,
) {
  if (!slice.completeSatb) return false;
  const notes = writtenNotes(slice);
  return (
    notes.every((note) => note.startTick + note.durationTicks >= throughTick) &&
    soundsCompleteWrittenChord(identity, notes, slice.notes.bass!)
  );
}

/** 低音上行级进到六级（五升六的欺骗进行低音前提）。 */
export function bassStepsUpToSubmediant(
  before: AnalysisSlice,
  arrival: AnalysisSlice,
) {
  if (!before.notes.bass || !arrival.notes.bass) return false;
  const bass = writtenInterval(
    before.notes.bass.pitch,
    arrival.notes.bass.pitch,
  );
  return bass.diatonicSteps === 1 && isWrittenStep(bass);
}
