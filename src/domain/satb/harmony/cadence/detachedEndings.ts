import {
  chordIdentityInversion,
  chordIdentityToneSpellings,
  chordToneSpellings,
  type KeyReference,
} from "../../model/chord";
import {
  keyEquals,
  pitchClassEquals,
  scaleDegreePitchClass,
  toMidi,
  writtenInterval,
  type SpelledPitchClass,
} from "../../model/pitch";
import { VOICE_ORDER } from "../../model/ids";
import type { AnalysisSlice } from "../analysis/types";
import { soundsCompleteWrittenChord } from "../facts/writtenVoicing";
import type { CadenceEvidence, CadenceSpanFacts } from "./model";

/**
 * 顿奏 / 稀疏收束与八度主音收束。
 * 来源：SATB-Master `harmony/cadence/authenticEndings.ts` 第 208–301、456–502 行。
 */

export function writtenAttack(
  facts: CadenceSpanFacts,
  required: readonly SpelledPitchClass[],
) {
  const slice = facts.boundarySlice;
  const bass = slice?.notes.bass;
  const soprano = slice?.notes.soprano;
  if (
    !slice ||
    !bass ||
    !soprano ||
    !facts.chord ||
    slice.endTick !== facts.span.toTick ||
    !pitchClassEquals(bass.pitch, facts.chord.identity.bass)
  )
    return false;
  const tones = chordIdentityToneSpellings(facts.chord.identity);
  const notes = Object.values(slice.notes);
  return (
    required.every((tone) =>
      notes.some((note) => pitchClassEquals(note.pitch, tone)),
    ) &&
    notes.every(
      (note) =>
        note.startTick === slice.tick &&
        note.startTick + note.durationTicks === slice.endTick &&
        !note.nonChordToneRole &&
        toMidi(note.pitch) >= toMidi(bass.pitch) &&
        toMidi(note.pitch) <= toMidi(soprano.pitch) &&
        tones.some((tone) => pitchClassEquals(tone, note.pitch)),
    )
  );
}

export function sameDetachedRhythm(
  pre: AnalysisSlice,
  attack: AnalysisSlice,
  arrival: AnalysisSlice,
  slices: readonly AnalysisSlice[],
  beatTicks: number,
) {
  if (attack.index !== pre.index + 2 || arrival.index !== attack.index + 2)
    return false;
  const firstRest = slices[pre.index + 1],
    secondRest = slices[attack.index + 1];
  const duration = attack.endTick - attack.tick,
    gap = arrival.tick - attack.endTick;
  return (
    duration <= beatTicks &&
    gap > 0 &&
    gap <= beatTicks &&
    pre.endTick - pre.tick === duration &&
    attack.tick - pre.endTick === gap &&
    !firstRest.chord &&
    !secondRest.chord &&
    Object.keys(firstRest.notes).length === 0 &&
    Object.keys(secondRest.notes).length === 0 &&
    [pre, firstRest, attack, secondRest].every(
      (slice) => slice.key.id === arrival.key.id,
    )
  );
}

function hasDetachedAuthenticApproach(
  preparation: CadenceSpanFacts,
  dominant: CadenceSpanFacts,
  arrival: AnalysisSlice,
  key: KeyReference,
  slices: readonly AnalysisSlice[],
  beatTicks: number | undefined,
  downbeat: number | undefined,
) {
  if (
    !preparation.isSubdominant ||
    !preparation.chord ||
    !dominant.chord ||
    !beatTicks ||
    downbeat !== arrival.tick ||
    chordIdentityInversion(dominant.chord.identity) !== 0
  )
    return false;
  const source = dominant.chord.identity.structure;
  if (
    source.kind !== "tertian" ||
    source.quality !== "dominant7" ||
    source.extensions.length ||
    source.alterations.length
  )
    return false;

  const pre = preparation.boundarySlice,
    attack = dominant.boundarySlice;
  if (
    !pre?.notes.bass ||
    !attack ||
    !arrival.notes.soprano ||
    !pitchClassEquals(arrival.notes.soprano.pitch, key.tonic) ||
    !keyEquals(preparation.key, key) ||
    !sameDetachedRhythm(pre, attack, arrival, slices, beatTicks)
  )
    return false;

  const [root, third, , seventh] = chordIdentityToneSpellings(
    dominant.chord.identity,
  );
  return (
    writtenAttack(
      preparation,
      chordIdentityToneSpellings(preparation.chord.identity),
    ) &&
    writtenAttack(dominant, [root, third, seventh]) &&
    !slices
      .slice(arrival.index + 1)
      .some((slice) => Object.keys(slice.notes).length)
  );
}

/** 下属与属用同一顿奏节奏越过全休，落到最后的强拍时，休止也属于进行中的终止。 */
export function detachedAuthenticEvidence(
  preparation: CadenceSpanFacts | undefined,
  dominant: CadenceSpanFacts,
  tonic: CadenceSpanFacts,
  slices: readonly AnalysisSlice[],
  beatTicks: number | undefined,
  downbeat: number | undefined,
): CadenceEvidence | undefined {
  const arrival = tonic.boundarySlice,
    identity = tonic.chord?.identity;
  if (
    !preparation ||
    !arrival ||
    !identity ||
    !tonic.isTonic ||
    tonic.span.semantics?.cadenceRole ||
    downbeat !== tonic.span.fromTick ||
    !pitchClassEquals(identity.root, tonic.key.tonic) ||
    chordIdentityInversion(identity) !== 0
  )
    return;
  const target = identity.structure;
  if (
    target.kind !== "tertian" ||
    target.quality !== tonic.key.mode ||
    target.extensions.length ||
    target.alterations.length ||
    !hasDetachedAuthenticApproach(
      preparation,
      dominant,
      arrival,
      tonic.key,
      slices,
      beatTicks,
      downbeat,
    ) ||
    !writtenAttack(tonic, chordIdentityToneSpellings(identity).slice(0, 2))
  )
    return;
  return {
    code: "detached-dominant-to-tonic",
    value: "下属准备与属七以相同节奏起奏、全休，末端强拍落主",
    refs: [preparation.span.id, dominant.span.id, tonic.span.id],
  };
}

/** 莫扎特、斯波索宾 20–277：只按三个发声音计分；休止型确立落点，无需和弦标记。 */
export function detachedSparseTonicEvidence(
  preparation: CadenceSpanFacts,
  dominant: CadenceSpanFacts,
  arrival: AnalysisSlice,
  slices: readonly AnalysisSlice[],
  beatTicks: number | undefined,
  downbeat: number | undefined,
): CadenceEvidence | undefined {
  const { bass, soprano, alto, tenor } = arrival.notes;
  const inner = alto ?? tenor;
  const sourceBass = dominant.boundarySlice?.notes.bass;
  if (
    arrival.chord ||
    !bass ||
    !soprano ||
    !inner ||
    (alto && tenor) ||
    !sourceBass ||
    !beatTicks ||
    arrival.endTick - arrival.tick < beatTicks ||
    !keyEquals(dominant.key, arrival.key)
  )
    return;
  const [root, third] = chordToneSpellings(arrival.key.tonic, arrival.key.mode);
  const notes = [bass, inner, soprano];
  if (
    !pitchClassEquals(bass.pitch, root) ||
    !pitchClassEquals(soprano.pitch, root) ||
    !pitchClassEquals(inner.pitch, third) ||
    toMidi(bass.pitch) >= toMidi(inner.pitch) ||
    toMidi(inner.pitch) >= toMidi(soprano.pitch) ||
    notes.some(
      (note) =>
        note.nonChordToneRole ||
        note.startTick !== arrival.tick ||
        note.startTick + note.durationTicks !== arrival.endTick,
    )
  )
    return;
  const motion = writtenInterval(sourceBass.pitch, bass.pitch);
  if (
    !(
      (motion.diatonicSteps === 3 && motion.semitones === 5) ||
      (motion.diatonicSteps === -4 && motion.semitones === -7)
    ) ||
    !hasDetachedAuthenticApproach(
      preparation,
      dominant,
      arrival,
      dominant.key,
      slices,
      beatTicks,
      downbeat,
    )
  )
    return;
  return {
    code: "detached-sparse-tonic",
    value: "同型顿奏与全休之后，外声实奏主音，内声实奏三音，三个声部同步收束",
    refs: [
      preparation.span.id,
      dominant.span.id,
      ...notes.map((note) => note.id),
    ],
  };
}

/** 斯波索宾 8–92：末端主音在多个音区实写到达；可见的起音与释放不构成全曲终止。 */
export function octaveTonicEndingEvidence(
  dominant: CadenceSpanFacts,
  before: AnalysisSlice | undefined,
  arrival: AnalysisSlice,
): CadenceEvidence | undefined {
  const source = before?.chord?.identity;
  const structure = source?.structure;
  if (
    !before?.completeSatb ||
    !arrival.completeSatb ||
    arrival.chord ||
    before.endTick !== arrival.tick ||
    before.key.id !== arrival.key.id ||
    !keyEquals(dominant.key, arrival.key) ||
    !source ||
    structure?.kind !== "tertian" ||
    structure.quality !== "major" ||
    structure.extensions.length ||
    structure.alterations.length ||
    chordIdentityInversion(source) !== 0 ||
    !pitchClassEquals(source.root, scaleDegreePitchClass(arrival.key, 5))
  )
    return;

  const bass = before.notes.bass!;
  const soprano = before.notes.soprano!;
  const sourceNotes = VOICE_ORDER.map((voice) => before.notes[voice]!);
  if (
    !soundsCompleteWrittenChord(source, sourceNotes, bass) ||
    sourceNotes.some((note) => toMidi(note.pitch) > toMidi(soprano.pitch))
  )
    return;

  const notes = VOICE_ORDER.map((voice) => arrival.notes[voice]!);
  const floor = toMidi(arrival.notes.bass!.pitch),
    ceiling = toMidi(arrival.notes.soprano!.pitch);
  if (
    new Set(notes.map((note) => toMidi(note.pitch))).size < 3 ||
    notes.some(
      (note) =>
        note.startTick !== arrival.tick ||
        note.startTick + note.durationTicks !== arrival.endTick ||
        note.nonChordToneRole ||
        !pitchClassEquals(note.pitch, arrival.key.tonic) ||
        toMidi(note.pitch) < floor ||
        toMidi(note.pitch) > ceiling,
    )
  )
    return;

  const bassMotion = writtenInterval(bass.pitch, arrival.notes.bass!.pitch);
  if (
    !(
      (bassMotion.diatonicSteps === 3 && bassMotion.semitones === 5) ||
      (bassMotion.diatonicSteps === -4 && bassMotion.semitones === -7)
    )
  )
    return;

  const leading = chordIdentityToneSpellings(source)[1];
  if (!pitchClassEquals(soprano.pitch, leading)) return;
  for (const voice of VOICE_ORDER) {
    const prior = before.notes[voice]!;
    if (!pitchClassEquals(prior.pitch, leading)) continue;
    const motion = writtenInterval(prior.pitch, arrival.notes[voice]!.pitch);
    if (motion.diatonicSteps !== 1 || motion.semitones !== 1) return;
  }
  return {
    code: "octave-tonic-ending",
    value: "原位属三和弦后四部同时落到不同八度的主音，齐奏收束",
    refs: [
      ...sourceNotes.map((note) => note.id),
      ...notes.map((note) => note.id),
    ],
  };
}
