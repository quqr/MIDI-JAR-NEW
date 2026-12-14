import {
  chordIdentityToneSpellings,
  type ChordIdentity,
} from "../../model/chord";
import {
  isWrittenStep,
  keyEquals,
  pitchClassEquals,
  spelledPitchEquals,
  toMidi,
  writtenInterval,
} from "../../model/pitch";
import { VOICE_ORDER } from "../../model/ids";
import { compareMetricStrength, type MetricPosition } from "../../model/metric";
import type { AnalysisNote, AnalysisSlice } from "../analysis/types";
import { hasCompleteWrittenTertianVoicing } from "../facts/writtenVoicing";
import { sameKey } from "../analysis/slices";
import {
  endOf,
  hasCadentialWrittenVoicing,
  isCertainSubdivision,
  ordinaryRootChord,
  upperVoices,
  writtenArrival,
} from "./cadentialVoicing";
import type { CadenceEvidence, CadenceSpanFacts } from "./model";

/**
 * 已确立的收束主音内部出现单个弱位切分：把听得见的到达保留为结构落点。
 * 来源：SATB-Master `harmony/cadence/authenticEndings.ts` 第 110–206 行。
 */

function hasDecorationBass(
  bass: AnalysisNote,
  left: AnalysisSlice,
  gap: AnalysisSlice,
  right: AnalysisSlice,
) {
  const resumedBass = right.notes.bass!;
  if (
    left.notes.bass?.id !== bass.id ||
    gap.notes.bass!.id !== bass.id ||
    !pitchClassEquals(resumedBass.pitch, bass.pitch)
  )
    return false;
  if (resumedBass.id === bass.id) return true;

  const motion = writtenInterval(bass.pitch, resumedBass.pitch);
  return (
    endOf(bass) === right.tick &&
    resumedBass.startTick === right.tick &&
    Math.abs(motion.diatonicSteps) === 7 &&
    Math.abs(motion.semitones) === 12
  );
}

function decorationUpperVoiceRefs(
  left: AnalysisSlice,
  gap: AnalysisSlice,
  right: AnalysisSlice,
  bass: AnalysisNote,
  tonic: ChordIdentity,
) {
  const moving = upperVoices.filter(
    (voice) => gap.notes[voice]!.id !== left.notes[voice]!.id,
  );
  const held = upperVoices.find((voice) => !moving.includes(voice));
  if (
    moving.length !== 2 ||
    !held ||
    right.notes[held]!.id !== gap.notes[held]!.id
  )
    return;
  const notes = VOICE_ORDER.map((voice) => gap.notes[voice]!);
  if (
    notes.some(
      (note) =>
        toMidi(note.pitch) < toMidi(bass.pitch) ||
        toMidi(note.pitch) > toMidi(gap.notes.soprano!.pitch),
    ) ||
    hasCompleteWrittenTertianVoicing(notes.map((note) => note.pitch))
  )
    return;

  const tones = chordIdentityToneSpellings(tonic);
  let stepwisePreparation = false;
  for (const voice of moving) {
    const from = left.notes[voice]!,
      decoration = gap.notes[voice]!,
      to = right.notes[voice]!;
    const entry = writtenInterval(from.pitch, decoration.pitch),
      exit = writtenInterval(decoration.pitch, to.pitch);
    if (
      tones.some((tone) => pitchClassEquals(tone, decoration.pitch)) ||
      endOf(from) !== gap.tick ||
      decoration.startTick !== gap.tick ||
      endOf(decoration) !== right.tick ||
      to.startTick !== right.tick ||
      !isWrittenStep(exit) ||
      exit.diatonicSteps !== Math.sign(exit.semitones)
    )
      return;
    const entersByStep =
      isWrittenStep(entry) &&
      entry.diatonicSteps === Math.sign(entry.semitones);
    const role = decoration.nonChordToneRole;
    if (
      role &&
      !(role === "neighbor" && spelledPitchEquals(from.pitch, to.pitch)) &&
      !(
        role === "passing" &&
        entersByStep &&
        entry.diatonicSteps === exit.diatonicSteps
      )
    )
      return;
    stepwisePreparation ||= entersByStep;
  }
  if (stepwisePreparation) {
    return [
      gap.notes[held]!.id,
      ...moving.flatMap((voice) => [
        gap.notes[voice]!.id,
        right.notes[voice]!.id,
      ]),
    ];
  }
}

function hasSpanVoicing(
  facts: CadenceSpanFacts,
  slices: readonly AnalysisSlice[],
  identity: ChordIdentity,
  allowOmittedFifth: boolean,
) {
  return facts.span.sliceIndices.every((index) =>
    hasCadentialWrittenVoicing(slices[index], identity, allowOmittedFifth),
  );
}

/** 属七实奏落主后，主低音与一个上声部保持，两个弱位装饰音级进回到主和弦。 */
export function closingTonicDecorationEvidence(
  dominant: CadenceSpanFacts,
  arrival: CadenceSpanFacts,
  terminal: CadenceSpanFacts,
  slices: readonly AnalysisSlice[],
  metricAt: (tick: number) => MetricPosition | undefined,
  beatTicks: number,
): CadenceEvidence | undefined {
  if (
    !arrival.isTonic ||
    !terminal.isTonic ||
    !keyEquals(terminal.key, arrival.key)
  )
    return;
  const d = ordinaryRootChord(dominant, 5, "dominant7");
  const t = ordinaryRootChord(arrival, 1, arrival.key.mode);
  const finish = ordinaryRootChord(terminal, 1, arrival.key.mode);
  const dIndex =
    dominant.span.sliceIndices[dominant.span.sliceIndices.length - 1];
  const aIndex =
    arrival.span.sliceIndices[arrival.span.sliceIndices.length - 1];
  const tIndex =
    terminal.span.sliceIndices[terminal.span.sliceIndices.length - 1];
  const before = dIndex === undefined ? undefined : slices[dIndex];
  const onset = arrival.boundarySlice;
  const left = aIndex === undefined ? undefined : slices[aIndex];
  const gap = left && slices[left.index + 1];
  const right = terminal.boundarySlice;
  const release = tIndex === undefined ? undefined : slices[tIndex];
  if (
    !d ||
    !t ||
    !finish ||
    !before ||
    !onset ||
    !left ||
    !gap?.completeSatb ||
    !right ||
    !release ||
    before.endTick !== onset.tick ||
    left.endTick !== gap.tick ||
    gap.index >= right.index ||
    right.tick - gap.tick > beatTicks / 2 ||
    !writtenArrival(before, d, onset, t)
  )
    return;

  // 重复同一调号会把一段持续音切成多个切片。
  if (
    slices
      .slice(gap.index, right.index)
      .some(
        (slice) =>
          slice.chord ||
          VOICE_ORDER.some(
            (voice) => slice.notes[voice]?.id !== gap.notes[voice]!.id,
          ),
      )
  )
    return;
  const position = metricAt(gap.tick);
  if (
    !isCertainSubdivision(position) ||
    compareMetricStrength(metricAt(right.tick), position) !== "stronger"
  )
    return;
  if (
    slices
      .slice(before.index, release.index + 1)
      .some((slice) => !sameKey(slice.key, before.key)) ||
    !hasSpanVoicing(arrival, slices, t, true) ||
    !hasSpanVoicing(terminal, slices, finish, false) ||
    VOICE_ORDER.some(
      (voice) => endOf(release.notes[voice]!) !== terminal.span.toTick,
    )
  )
    return;

  const bass = onset.notes.bass!;
  if (!hasDecorationBass(bass, left, gap, right)) return;
  const upperRefs = decorationUpperVoiceRefs(left, gap, right, bass, t);
  if (!upperRefs) return;

  return {
    code: "closing-tonic-decoration",
    value:
      "属七实奏落主后，主低音和一个上声部保持，两个弱位装饰音级进回到主和弦",
    refs: [bass.id, ...upperRefs],
  };
}
