import {
  chordIdentityToneSpellingForDegree,
  chordToneSpellings,
  identityContainsWrittenPitchClass,
  primaryHarmonyInterpretation,
  type ChordIdentity,
  type HarmonySemantics,
} from "../../model/chord";
import {
  pitchClassEquals,
  scaleDegreePitchClass,
  spelledPitchEquals,
  toMidi,
  writtenInterval,
  type KeyLike,
  type SpelledPitch,
  type SpelledPitchClass,
} from "../../model/pitch";
import { VOICE_ORDER, type VoiceId } from "../../model/ids";
import type { MetricPosition } from "../../model/metric";
import { compareMetricStrength } from "../../model/metric";
import type { AnalysisNote, AnalysisSlice } from "../analysis/types";
import {
  dominantSixthInnerVoices,
  dominantSixthLowerVoices,
  movesToWrittenTone,
  type Voicing,
} from "./dominantTones";
import { soundsCompleteWrittenTones } from "./writtenVoicing";

/**
 * 小调语境下的属七、九音与增六语境事实。
 * 来源：SATB-Master `harmony/facts/dominantMotion.ts` 第 83–164、354–459 行。
 */

type ContextualDominant = {
  identity: ChordIdentity;
  semantics?: HarmonySemantics;
};

export function contextualMinorDominantTonic(
  chord: ContextualDominant,
  key: KeyLike,
) {
  const { identity, semantics } = chord;
  const { root, bass, structure } = identity;
  if (
    structure.kind !== "tertian" ||
    structure.quality !== "dominant7" ||
    structure.extensions.length ||
    structure.alterations.length ||
    !pitchClassEquals(root, bass) ||
    !semantics ||
    semantics.interpretations.length !== 1 ||
    semantics.alternatives?.length ||
    semantics.cadenceRole ||
    semantics.mixture ||
    semantics.pedalContext
  )
    return;
  const meaning = primaryHarmonyInterpretation(semantics);
  if (
    meaning.degree !== 5 ||
    meaning.degreeAlteration !== 0 ||
    meaning.confidence === "ambiguous" ||
    meaning.confidence === "unknown"
  )
    return;
  const target = meaning.appliedTarget;
  const local = meaning.localKey;
  // 保留锚点的解释：短暂的 V7/vi 不建立局部终止。
  const applied =
    key.mode === "major" &&
    target?.degree === 6 &&
    !local &&
    meaning.designation?.kind === "applied-dominant";
  const tonic = applied
    ? scaleDegreePitchClass(key, 6)
    : !target &&
        local?.mode === "minor" &&
        meaning.designation?.kind === "primary" &&
        meaning.designation.primaryFunction === "dominant"
      ? local.tonic
      : undefined;
  if (
    !tonic ||
    !pitchClassEquals(root, scaleDegreePitchClass({ tonic, mode: "minor" }, 5))
  )
    return;
  return { tonic, applied };
}

type WrittenFrame = { tick: number; notes: Voicing };

function orderedActualVoicing({ notes }: WrittenFrame) {
  const { bass, soprano } = notes;
  return (
    bass &&
    soprano &&
    VOICE_ORDER.every((voice) => {
      const note = notes[voice];
      return (
        note &&
        !note.nonChordToneRole &&
        toMidi(note.pitch) >= toMidi(bass.pitch) &&
        toMidi(note.pitch) <= toMidi(soprano.pitch)
      );
    })
  );
}

/** 小调新属低音、女高 6–5，内声部同一条实写导音与七音贯穿完整属七（斯波索宾 §24.7）。 */
export function contextualMinorSixthResolvesToFifth(
  onset: WrittenFrame,
  fifth: WrittenFrame,
  landing: WrittenFrame,
  tonic: SpelledPitchClass,
  applied: boolean,
) {
  if (![onset, fifth, landing].every(orderedActualVoicing)) return false;
  const { soprano, bass } = onset.notes;
  const resolved = fifth.notes.soprano!,
    finalSoprano = landing.notes.soprano!;
  const finalBass = landing.notes.bass!;
  const key = { tonic, mode: "minor" } as const;
  const [root, leading, chordFifth, seventh] = chordToneSpellings(
    scaleDegreePitchClass(key, 5),
    "dominant7",
  );
  const third = scaleDegreePitchClass(key, 3);
  if (
    !bass ||
    !soprano ||
    bass.startTick !== onset.tick ||
    soprano.startTick !== onset.tick ||
    soprano.startTick + soprano.durationTicks !== fifth.tick ||
    resolved.startTick !== fifth.tick ||
    resolved.startTick + resolved.durationTicks !== landing.tick ||
    !pitchClassEquals(bass.pitch, root) ||
    !pitchClassEquals(soprano.pitch, third) ||
    !movesToWrittenTone(soprano.pitch, resolved.pitch, chordFifth, -1, -1) ||
    !dominantSixthLowerVoices.every(
      (voice) => onset.notes[voice]!.id === fifth.notes[voice]!.id,
    ) ||
    !VOICE_ORDER.every(
      (voice) => landing.notes[voice]!.startTick === landing.tick,
    ) ||
    !movesToWrittenTone(resolved.pitch, finalSoprano.pitch, tonic, -1, -2)
  )
    return false;

  const tones = chordToneSpellings(
    applied ? scaleDegreePitchClass(key, 6) : tonic,
    applied ? "major" : "minor",
  );
  const pitches = VOICE_ORDER.map((voice) => landing.notes[voice]!.pitch);
  if (
    !pitchClassEquals(finalBass.pitch, tones[0]) ||
    !pitches.every((note) => tones.some((tone) => pitchClassEquals(note, tone)))
  )
    return false;
  const bassMotion = writtenInterval(bass.pitch, finalBass.pitch);
  if (
    applied
      ? bassMotion.diatonicSteps !== 1 ||
        bassMotion.semitones !== 1 ||
        pitches.filter((note) => pitchClassEquals(note, tones[1])).length !==
          2 ||
        !tones.every((tone) =>
          pitches.some((note) => pitchClassEquals(note, tone)),
        )
      : !(
          (bassMotion.diatonicSteps === -4 && bassMotion.semitones === -7) ||
          (bassMotion.diatonicSteps === 3 && bassMotion.semitones === 5)
        ) ||
        (!pitches.some((note) => pitchClassEquals(note, tones[2])) &&
          pitches.filter((note) => pitchClassEquals(note, tonic)).length !== 3)
  )
    return false;

  return dominantSixthInnerVoices.some((leadingVoice) => {
    const seventhVoice = leadingVoice === "alto" ? "tenor" : "alto";
    const lead = onset.notes[leadingVoice]!.pitch,
      seventhNote = onset.notes[seventhVoice]!.pitch;
    return (
      pitchClassEquals(lead, leading) &&
      pitchClassEquals(seventhNote, seventh) &&
      movesToWrittenTone(
        lead,
        landing.notes[leadingVoice]!.pitch,
        tonic,
        1,
        1,
      ) &&
      movesToWrittenTone(
        seventhNote,
        landing.notes[seventhVoice]!.pitch,
        third,
        -1,
        -2,
      )
    );
  });
}

export function dominantNinthTone(identity: ChordIdentity) {
  const structure = identity.structure;
  return structure.kind === "tertian" &&
    structure.quality === "dominant7" &&
    structure.extensions.includes(9)
    ? chordIdentityToneSpellingForDegree(identity, 9)
    : undefined;
}

/** 九音是绝对和弦成员：按其实写运动和落点身份判定，含两处教科书式同根属七离开。 */
export function writtenDominantNinthResolves(
  source: ChordIdentity,
  target: ChordIdentity,
  from: SpelledPitch,
  to: SpelledPitch,
) {
  const ninth = dominantNinthTone(source);
  if (
    !ninth ||
    !pitchClassEquals(from, ninth) ||
    !identityContainsWrittenPitchClass(target, to)
  )
    return false;
  const motion = writtenInterval(from, to);
  const step =
    motion.diatonicSteps === -1 &&
    (motion.semitones === -1 || motion.semitones === -2);
  const structure = target.structure;
  if (structure.kind === "tertian" && !structure.extensions.length) {
    const tonic = scaleDegreePitchClass(
      { tonic: source.root, mode: "major" },
      4,
    );
    if (
      (structure.quality === "major" || structure.quality === "minor") &&
      pitchClassEquals(target.root, tonic)
    ) {
      const fifth = chordIdentityToneSpellingForDegree(target, 5);
      return !!fifth && step && pitchClassEquals(to, fifth);
    }
    if (
      structure.quality === "dominant7" &&
      pitchClassEquals(source.root, target.root)
    ) {
      if (step && pitchClassEquals(to, target.root)) return true;
      const seventh = chordIdentityToneSpellingForDegree(target, 7);
      return (
        !!seventh &&
        pitchClassEquals(to, seventh) &&
        motion.diatonicSteps === -2 &&
        (motion.semitones === -3 || motion.semitones === -4)
      );
    }
  }
  return step;
}

/** 调用方先确认准备和弦与两个目标切片的连续性；这里只回传被证实的 9–8 窗口音符。 */
export function preparedNinthOverDominantSeventh(
  target: ChordIdentity,
  before: AnalysisSlice["notes"],
  source: AnalysisSlice["notes"],
  landing: AnalysisSlice["notes"],
  onsetTick: number,
  resolutionTick: number,
  onsetMetric: MetricPosition | undefined,
  resolutionMetric: MetricPosition | undefined,
) {
  const { root, structure } = target;
  const bass = source.bass,
    landingBass = landing.bass;
  if (
    structure.kind !== "tertian" ||
    structure.quality !== "dominant7" ||
    structure.extensions.length ||
    structure.alterations.length ||
    !bass ||
    bass.nonChordToneRole ||
    bass.startTick !== onsetTick ||
    !landingBass ||
    !pitchClassEquals(target.bass, root) ||
    !pitchClassEquals(bass.pitch, root) ||
    !pitchClassEquals(landingBass.pitch, root) ||
    compareMetricStrength(onsetMetric, resolutionMetric) !== "stronger"
  )
    return;
  const required = [
    chordIdentityToneSpellingForDegree(target, 3),
    chordIdentityToneSpellingForDegree(target, 7),
  ];
  const exitNotes = Object.values(landing).filter((note) => note !== undefined);
  if (
    !required[0] ||
    !required[1] ||
    exitNotes.length !== VOICE_ORDER.length ||
    !soundsCompleteWrittenTones(
      [root, required[0], required[1]],
      exitNotes,
      landingBass,
    )
  )
    return;

  for (const voice of VOICE_ORDER) {
    const note = source[voice],
      arrival = landing[voice];
    if (
      voice === "bass" ||
      !note ||
      note.nonChordToneRole ||
      before[voice]?.id !== note.id ||
      note.startTick >= onsetTick ||
      note.startTick + note.durationTicks !== resolutionTick ||
      !arrival ||
      arrival.startTick !== resolutionTick ||
      !pitchClassEquals(arrival.pitch, root)
    )
      continue;
    const interval = writtenInterval(bass.pitch, note.pitch);
    const motion = writtenInterval(note.pitch, arrival.pitch);
    if (
      interval.diatonicSteps < 8 ||
      interval.semitones <= 12 ||
      motion.diatonicSteps !== -1 ||
      (motion.semitones !== -1 && motion.semitones !== -2)
    )
      continue;
    if (
      VOICE_ORDER.every((other) => {
        if (other === voice || other === "bass") return true;
        const held = source[other],
          next = landing[other];
        return (
          !!held &&
          !held.nonChordToneRole &&
          !!next &&
          toMidi(held.pitch) >= toMidi(bass.pitch) &&
          spelledPitchEquals(held.pitch, next.pitch)
        );
      })
    )
      return note.id;
  }
}

type DoubleAugmentedVoicing = Readonly<Partial<Record<VoiceId, AnalysisNote>>>;

export function isMajorTonicSixFour(identity: ChordIdentity, key: KeyLike) {
  const { structure } = identity;
  return (
    key.mode === "major" &&
    structure.kind === "tertian" &&
    structure.quality === "major" &&
    structure.extensions.length === 0 &&
    structure.alterations.length === 0 &&
    pitchClassEquals(identity.root, key.tonic) &&
    pitchClassEquals(identity.bass, scaleDegreePitchClass(key, 5))
  );
}

/** 斯波索宾例 28-423、30-451、30-456：必须实写 ♯2，不接受 ♭3。 */
export function resolvesDoubleAugmentedFourThree(
  source: DoubleAugmentedVoicing,
  target: DoubleAugmentedVoicing,
  key: KeyLike,
) {
  const bass = source.bass;
  const targetBass = target.bass;
  if (
    key.mode !== "major" ||
    !bass ||
    !targetBass ||
    !pitchClassEquals(bass.pitch, scaleDegreePitchClass(key, 6, -1))
  )
    return false;
  const raisedSecond = scaleDegreePitchClass(key, 2, 1);
  const raisedFourth = scaleDegreePitchClass(key, 4, 1);
  const majorThird = scaleDegreePitchClass(key, 3);
  const dominant = scaleDegreePitchClass(key, 5);
  const upperNotes = [source.soprano, source.alto, source.tenor];
  if (
    ![key.tonic, raisedSecond, raisedFourth].every((tone) =>
      upperNotes.some((note) => note && pitchClassEquals(note.pitch, tone)),
    )
  )
    return false;

  return VOICE_ORDER.every((voice) => {
    const before = source[voice];
    const after = target[voice];
    if (!before || !after || before.nonChordToneRole || after.nonChordToneRole)
      return false;
    if (
      toMidi(before.pitch) < toMidi(bass.pitch) ||
      toMidi(after.pitch) < toMidi(targetBass.pitch)
    )
      return false;
    if (voice === "bass")
      return movesToWrittenTone(before.pitch, after.pitch, dominant, -1, -1);
    if (pitchClassEquals(before.pitch, key.tonic))
      return spelledPitchEquals(before.pitch, after.pitch);
    if (pitchClassEquals(before.pitch, raisedSecond))
      return movesToWrittenTone(before.pitch, after.pitch, majorThird, 1, 1);
    return movesToWrittenTone(before.pitch, after.pitch, dominant, 1, 1);
  });
}
