import {
  chordIdentityEquals,
  chordIdentityInversion,
  chordIdentityToneSpellings,
  chordStructureQuality,
  type ChordIdentity,
} from "../../model/chord";
import {
  isWrittenStep,
  keyEquals,
  pitchClassEquals,
  scaleDegreePitchClass,
  spelledPitchEquals,
  writtenInterval,
} from "../../model/pitch";
import { VOICE_ORDER } from "../../model/ids";
import type { MeasureInfo } from "../../model/time";
import type { MetricPosition } from "../../model/metric";
import type { AnalysisSlice } from "../analysis/types";
import type { PhraseSegment } from "../phrase";
import { soundsCompleteWrittenChord } from "../facts/writtenVoicing";
import { returnsByWrittenStep } from "../facts/prolongation";
import { resolvesInVoice } from "../facts/tendencyResolution";
import { tonalReading } from "../facts/localTonality";
import type { CadenceEvidence, CadenceSpanFacts } from "./model";
import {
  bassStepsUpToSubmediant,
  endsAt,
  hasWrittenVoicing,
  isPlainTriad,
  writtenNotes,
} from "./writtenFrame";

/**
 * 句末的实写终止型：欺骗终止、分段终止、辅助音折回、多利亚变格、平行主音转调。
 * 来源：SATB-Master `harmony/cadence/phraseEndings.ts`（559 行，已按语义拆分）。
 *
 * 拆分：本文件放欺骗式收束与分段终止；重奏确认在 `deceptiveReprise`，
 * 多利亚 / 平行主音在 `dorianPlagal`。导入路径仍为 `./phraseEndings`。
 */

/** 持久的 VI 可以在旋律与另一个上声部同低音离开落点音后越过第一句。 */
export function releasesDeceptiveArrival(
  onset: AnalysisSlice | undefined,
  restart: AnalysisSlice,
) {
  const chord = onset?.chord;
  if (
    !chord ||
    !onset.completeSatb ||
    !restart.completeSatb ||
    !onset.notes.bass ||
    !onset.notes.soprano ||
    !restart.notes.soprano ||
    !restart.notes.bass ||
    onset.notes.bass.id !== restart.notes.bass.id ||
    chordIdentityInversion(chord.identity) !== 0 ||
    !pitchClassEquals(onset.notes.bass.pitch, chord.identity.root)
  )
    return false;
  const reading = tonalReading(chord.semantics, onset.key).interpretation;
  return (
    reading?.degree === 6 &&
    !reading.degreeAlteration &&
    !reading.appliedTarget &&
    onset.notes.soprano.startTick === onset.tick &&
    onset.notes.soprano.startTick + onset.notes.soprano.durationTicks ===
      restart.tick &&
    restart.notes.soprano.startTick === restart.tick &&
    !spelledPitchEquals(
      onset.notes.soprano.pitch,
      restart.notes.soprano.pitch,
    ) &&
    (["alto", "tenor"] as const).some(
      (voice) =>
        onset.notes[voice]?.startTick === onset.tick &&
        onset.tick + onset.notes[voice]!.durationTicks === restart.tick &&
        restart.notes[voice]?.startTick === restart.tick,
    )
  );
}

/** 旋律 2–1 收束的属七可以打断进行中的乐句。要求强位到达、VI 的三音被加倍、
 * 两个趋向音都解决；应用属七还要求其主在同一乐句内先发声。 */
export function writtenDeceptiveClausula(
  anchor: CadenceSpanFacts | undefined,
  dominant: CadenceSpanFacts,
  ending: CadenceSpanFacts,
  slices: readonly AnalysisSlice[],
  metric: MetricPosition | undefined,
  beat: number | undefined,
): CadenceEvidence | undefined {
  const source = dominant.chord?.identity,
    target = ending.chord?.identity;
  const dominantLast =
    dominant.span.sliceIndices[dominant.span.sliceIndices.length - 1]!;
  const before = slices[dominantLast],
    arrival = ending.boundarySlice;
  if (
    !beat ||
    metric?.role !== "downbeat" ||
    !before?.completeSatb ||
    !arrival?.completeSatb ||
    !source ||
    !target ||
    ending.interpretationStatus !== "resolved" ||
    ending.hardBoundaryBefore ||
    dominant.span.toTick !== ending.span.fromTick ||
    before.endTick !== arrival.tick ||
    ending.span.toTick - arrival.tick < beat ||
    !keyEquals(dominant.writtenKey, ending.writtenKey) ||
    dominant.span.status !== "complete" ||
    source.structure.kind !== "tertian" ||
    source.structure.quality !== "dominant7" ||
    source.structure.alterations.length ||
    source.structure.extensions.length ||
    !isPlainTriad(target) ||
    chordIdentityInversion(source) !== 0 ||
    chordIdentityInversion(target) !== 0
  )
    return;
  const meaning = tonalReading(
    dominant.span.semantics,
    dominant.writtenKey,
  ).interpretation;
  if (!meaning || meaning.degree !== 5 || meaning.degreeAlteration) return;
  let key = dominant.key;
  if (meaning.appliedTarget) {
    const established = anchor?.chord?.identity;
    const anchorLast =
      anchor &&
      slices[anchor.span.sliceIndices[anchor.span.sliceIndices.length - 1]!];
    if (
      !anchor ||
      anchor.span.toTick !== dominant.span.fromTick ||
      dominant.hardBoundaryBefore ||
      anchor.interpretationStatus !== "resolved" ||
      !established ||
      !isPlainTriad(established) ||
      !pitchClassEquals(
        established.root,
        scaleDegreePitchClass(key, meaning.appliedTarget.degree),
      ) ||
      !keyEquals(anchor.key, key) ||
      !keyEquals(ending.key, key) ||
      !anchorLast?.completeSatb ||
      !soundsCompleteWrittenChord(
        established,
        writtenNotes(anchorLast),
        anchorLast.notes.bass!,
      )
    )
      return;
    key = {
      tonic: established.root,
      mode: chordStructureQuality(established) === "minor" ? "minor" : "major",
    };
  } else if (
    !dominant.isDominant ||
    !keyEquals(key, ending.key) ||
    ending.degree !== 6
  )
    return;
  if (
    !pitchClassEquals(source.root, scaleDegreePitchClass(key, 5)) ||
    !pitchClassEquals(target.root, scaleDegreePitchClass(key, 6)) ||
    !soundsCompleteWrittenChord(
      source,
      writtenNotes(before),
      before.notes.bass!,
    ) ||
    !soundsCompleteWrittenChord(
      target,
      writtenNotes(arrival),
      arrival.notes.bass!,
    ) ||
    !bassStepsUpToSubmediant(before, arrival) ||
    !pitchClassEquals(
      before.notes.soprano!.pitch,
      scaleDegreePitchClass(key, 2),
    ) ||
    !resolvesInVoice(before, arrival, "soprano", key.tonic, -1)
  )
    return;
  const melody = arrival.notes.soprano!;
  if (
    melody.durationTicks <= before.notes.soprano!.durationTicks ||
    !endsAt(melody, ending.span.toTick) ||
    !hasArticulatedResolution(
      { ...ending, key, isTonic: false },
      before,
      arrival,
      writtenNotes(arrival),
      source,
      target,
    )
  )
    return;
  return {
    code: "written-deceptive-clausula",
    value: "强拍上低音五升六，旋律二归一并延长，导音和七音分别解决",
    refs: [before.notes.bass!.id, arrival.notes.bass!.id, melody.id],
  };
}

function articulatedEndingChords(
  dominant: CadenceSpanFacts,
  ending: CadenceSpanFacts,
  continuation: CadenceSpanFacts,
) {
  const source = dominant.chord?.identity;
  const target = ending.chord?.identity;
  const following = continuation.chord?.identity;
  if (
    !source ||
    !target ||
    !following ||
    source.structure.kind !== "tertian" ||
    !["major", "dominant7"].includes(source.structure.quality) ||
    source.structure.alterations.length ||
    source.structure.extensions.length ||
    !isPlainTriad(target) ||
    chordIdentityInversion(target) !== 0 ||
    ending.span.semantics?.cadenceRole === "pedal64" ||
    ending.span.semantics?.cadenceRole === "passing64" ||
    continuation.family === undefined ||
    continuation.family === ending.family
  )
    return;
  const inversion = chordIdentityInversion(source);
  if (
    inversion !== 0 &&
    !(ending.isTonic && inversion === 1 && source.structure.quality === "major")
  )
    return;
  return { source, target, following };
}

function articulatedEndingFrames(
  phrase: PhraseSegment,
  dominant: CadenceSpanFacts,
  ending: CadenceSpanFacts,
  continuation: CadenceSpanFacts,
  slices: readonly AnalysisSlice[],
  measureFor: (tick: number) => MeasureInfo | undefined,
) {
  const landing = ending.boundarySlice;
  const restart = continuation.boundarySlice;
  const dominantLast =
    dominant.span.sliceIndices[dominant.span.sliceIndices.length - 1]!;
  const before = slices[dominantLast];
  const bar = measureFor(ending.span.fromTick);
  const newBar = measureFor(ending.span.toTick);
  if (
    !bar ||
    !newBar ||
    !before?.completeSatb ||
    !landing?.completeSatb ||
    !restart?.completeSatb ||
    landing.tick !== bar.startTick ||
    ending.span.toTick !== bar.endTick ||
    landing.endTick !== bar.endTick ||
    before.endTick !== landing.tick ||
    restart.tick !== newBar.startTick ||
    restart.index !== landing.index + 1 ||
    newBar.endTick > phrase.toTick ||
    newBar.denominator !== bar.denominator ||
    newBar.numerator !== bar.numerator ||
    before.key.id !== landing.key.id ||
    landing.key.id !== restart.key.id ||
    landing.attackVoiceIds.length !== VOICE_ORDER.length ||
    restart.attackVoiceIds.length !== VOICE_ORDER.length
  )
    return;
  return { before, landing, restart, bar, newBar };
}

function hasArticulatedResolution(
  ending: CadenceSpanFacts,
  before: AnalysisSlice,
  landing: AnalysisSlice,
  arrival: readonly ReturnType<typeof writtenNotes>[number][],
  source: ChordIdentity,
  target: ChordIdentity,
) {
  const [targetRoot, targetThird] = chordIdentityToneSpellings(target);
  const [, leading, , seventh] = chordIdentityToneSpellings(source);
  const expectedRoot = scaleDegreePitchClass(
    ending.key,
    ending.isTonic ? 1 : 6,
  );
  if (
    !pitchClassEquals(targetRoot, expectedRoot) ||
    (!ending.isTonic &&
      (!bassStepsUpToSubmediant(before, landing) ||
        arrival.filter((note) => pitchClassEquals(note.pitch, targetThird))
          .length !== 2))
  )
    return false;

  // 在原声部内核对导音，以及（若存在）七音。
  const leadingVoice = VOICE_ORDER.find((voice) =>
    pitchClassEquals(before.notes[voice]!.pitch, leading),
  )!;
  const leadMotion = writtenInterval(
    before.notes[leadingVoice]!.pitch,
    landing.notes[leadingVoice]!.pitch,
  );
  if (
    leadMotion.diatonicSteps !== 1 ||
    leadMotion.semitones !== 1 ||
    !pitchClassEquals(landing.notes[leadingVoice]!.pitch, ending.key.tonic)
  )
    return false;
  if (!seventh) return true;

  const voice = VOICE_ORDER.find((voice) =>
    pitchClassEquals(before.notes[voice]!.pitch, seventh),
  )!;
  const step = writtenInterval(
    before.notes[voice]!.pitch,
    landing.notes[voice]!.pitch,
  );
  return step.diatonicSteps === -1 && isWrittenStep(step);
}

function hasRenewedAttacks(
  restart: AnalysisSlice,
  endTick: number,
  slices: readonly AnalysisSlice[],
) {
  let renewedAttacks = 0;
  for (
    let index = restart.index + 1;
    index < slices.length && slices[index].tick < endTick;
    index++
  ) {
    const next = slices[index];
    if (next.key.id !== restart.key.id || !next.completeSatb) return false;
    if (
      next.attackVoiceIds.length === VOICE_ORDER.length &&
      VOICE_ORDER.some(
        (voice) =>
          !spelledPitchEquals(
            next.notes[voice]!.pitch,
            slices[index - 1].notes[voice]!.pitch,
          ),
      )
    ) {
      renewedAttacks++;
    }
  }
  return renewedAttacks >= 2;
}

/** 没有休止的释放也能结束内部乐句：四部整小节保持，随后一起展开更短的新节奏。 */
export function articulatedEndingEvidence(
  phrase: PhraseSegment,
  dominant: CadenceSpanFacts,
  ending: CadenceSpanFacts,
  continuation: CadenceSpanFacts,
  slices: readonly AnalysisSlice[],
  measureFor: (tick: number) => MeasureInfo | undefined,
): CadenceEvidence | undefined {
  const chords = articulatedEndingChords(dominant, ending, continuation);
  if (!chords) return;
  const frames = articulatedEndingFrames(
    phrase,
    dominant,
    ending,
    continuation,
    slices,
    measureFor,
  );
  if (!frames) return;
  const { source, target, following } = chords;
  const { before, landing, restart, bar, newBar } = frames;

  const arrival = writtenNotes(landing);
  const onset = writtenNotes(restart);
  if (
    arrival.some(
      (note) => note.startTick !== bar.startTick || !endsAt(note, bar.endTick),
    ) ||
    !soundsCompleteWrittenChord(
      source,
      writtenNotes(before),
      before.notes.bass!,
    ) ||
    !soundsCompleteWrittenChord(target, arrival, landing.notes.bass!) ||
    !soundsCompleteWrittenChord(following, onset, restart.notes.bass!) ||
    !hasArticulatedResolution(
      ending,
      before,
      landing,
      arrival,
      source,
      target,
    ) ||
    !hasRenewedAttacks(restart, newBar.endTick, slices)
  )
    return;

  return {
    code: "articulated-interior-ending",
    value: "四部整小节保持并同时释放，后小节以更短的齐奏节奏重新展开",
    refs: [...arrival, ...onset].map((note) => note.id),
  };
}

/** 同一个保持主音周围的实写上方辅助音对（§13.4–5）。 */
export function isWrittenAuxiliaryReturn(
  tonic: CadenceSpanFacts,
  auxiliary: CadenceSpanFacts,
  returning: CadenceSpanFacts,
  slices: readonly AnalysisSlice[],
) {
  const first = tonic.chord?.identity;
  const middle = auxiliary.chord?.identity;
  const last = returning.chord?.identity;
  const role = auxiliary.span.semantics?.cadenceRole;
  if (
    !first ||
    !middle ||
    !last ||
    !isPlainTriad(first) ||
    !isPlainTriad(middle) ||
    chordIdentityInversion(first) !== 0 ||
    !chordIdentityEquals(first, last) ||
    !pitchClassEquals(first.root, tonic.key.tonic) ||
    chordIdentityInversion(middle) !== 2 ||
    !pitchClassEquals(middle.root, scaleDegreePitchClass(tonic.key, 4)) ||
    (role && role !== "pedal64")
  )
    return false;

  const tonicLast =
    tonic.span.sliceIndices[tonic.span.sliceIndices.length - 1]!;
  const before = slices[tonicLast];
  const neighbor = auxiliary.boundarySlice;
  const arrival = returning.boundarySlice;
  if (
    !before ||
    !neighbor ||
    !arrival ||
    before.key.id !== neighbor.key.id ||
    neighbor.key.id !== arrival.key.id ||
    !hasWrittenVoicing(before, first, auxiliary.span.fromTick) ||
    !hasWrittenVoicing(neighbor, middle, returning.span.fromTick) ||
    !hasWrittenVoicing(arrival, last, returning.span.toTick)
  )
    return false;

  const bass = before.notes.bass!;
  if (bass.id !== neighbor.notes.bass!.id || bass.id !== arrival.notes.bass!.id)
    return false;

  let heldUpper = 0;
  for (const voice of ["soprano", "alto", "tenor"] as const) {
    const old = before.notes[voice]!,
      changed = neighbor.notes[voice]!,
      next = arrival.notes[voice]!;
    if (old.id === changed.id && changed.id === next.id) {
      heldUpper++;
      continue;
    }
    if (
      changed.startTick !== neighbor.tick ||
      next.startTick !== arrival.tick ||
      !returnsByWrittenStep(old, changed, next) ||
      writtenInterval(old.pitch, changed.pitch).diatonicSteps !== 1
    ) {
      return false;
    }
  }
  return heldUpper === 1;
}

export * from "./deceptiveReprise";
export * from "./dorianPlagal";
