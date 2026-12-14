import { canonicalJson } from "../../model/canonicalJson";
import {
  chordToneSpellings,
  type HarmonyInterpretation,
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
import { VOICE_ORDER, type VoiceId } from "../../model/ids";
import type { AnalysisNote } from "../analysis/types";

/**
 * 功能读法的语境比较与局部小调离调证明。
 * 来源：SATB-Master `harmony/facts/functionalContext.ts`（逐条对照）。
 */

/** 比较陈述的功能，忽略标注的 id、来源与置信度。
 * 继承谱面调号的调用方显式传入自己的有效调。 */
export function sameFunctionalReading(
  left: HarmonyInterpretation,
  right: HarmonyInterpretation,
  leftKey: KeyReference | undefined = left.localKey,
  rightKey: KeyReference | undefined = right.localKey,
) {
  if (leftKey && rightKey) {
    if (!keyEquals(leftKey, rightKey)) return false;
  } else if (leftKey !== rightKey) {
    return false;
  }
  return (
    left.degree === right.degree &&
    left.degreeAlteration === right.degreeAlteration &&
    canonicalJson(left.appliedTarget) === canonicalJson(right.appliedTarget) &&
    canonicalJson(left.designation) === canonicalJson(right.designation)
  );
}

interface Voicing {
  readonly fromTick: number;
  readonly toTick: number;
  readonly activeNotes: Readonly<Partial<Record<VoiceId, AnalysisNote>>>;
}

export function hasExactWrittenStack(
  { activeNotes }: Voicing,
  tones: readonly SpelledPitchClass[],
) {
  const bass = activeNotes.bass;
  if (!bass) return false;
  const bassMidi = toMidi(bass.pitch);
  return (
    VOICE_ORDER.every((voice) => {
      const note = activeNotes[voice];
      return (
        note &&
        !note.nonChordToneRole &&
        toMidi(note.pitch) >= bassMidi &&
        tones.some((tone) => pitchClassEquals(note.pitch, tone))
      );
    }) &&
    tones.every((tone) =>
      VOICE_ORDER.some((voice) => {
        const note = activeNotes[voice];
        return note && pitchClassEquals(note.pitch, tone);
      }),
    )
  );
}

export function diatonicMinorTarget(
  key: KeyReference,
  tonic: SpelledPitchClass,
) {
  const degrees = [2, 3, 4, 6, 7] as const;
  const target = degrees.find((degree) =>
    pitchClassEquals(scaleDegreePitchClass(key, degree), tonic),
  );
  const scale = [1, 2, 3, 4, 5, 6, 7].map((degree) =>
    scaleDegreePitchClass(key, degree),
  );
  return target &&
    chordToneSpellings(tonic, "minor").every((tone) =>
      scale.some((pitch) => pitchClassEquals(pitch, tone)),
    )
    ? target
    : undefined;
}

function movesInVoice(
  source: Voicing,
  arrival: Voicing,
  voice: VoiceId,
  destination: SpelledPitchClass,
  direction: 1 | -1,
) {
  const before = source.activeNotes[voice];
  const after = arrival.activeNotes[voice];
  if (
    !before ||
    !after ||
    after.startTick !== arrival.fromTick ||
    !pitchClassEquals(after.pitch, destination)
  )
    return false;
  const interval = writtenInterval(before.pitch, after.pitch);
  return (
    interval.diatonicSteps === direction &&
    (direction === 1
      ? interval.semitones === 1
      : interval.semitones === -1 || interval.semitones === -2)
  );
}

/** 斯波索宾 §20.2、20.6、32.6：只证明音位与解决，目标调必须由调用方建立。 */
export function proveLocalMinorDeceptiveDominant(
  source: Voicing,
  arrival: Voicing,
) {
  const sourceBass = source.activeNotes.bass?.pitch;
  const arrivalBass = arrival.activeNotes.bass?.pitch;
  if (!sourceBass || !arrivalBass || source.toTick !== arrival.fromTick)
    return undefined;

  const [sixth, tonic, minorThird] = chordToneSpellings(arrivalBass, "major");
  const key: KeyReference = { tonic, mode: "minor" };
  const dominant = scaleDegreePitchClass(key, 5);
  const dominantTones = chordToneSpellings(dominant, "dominant7");
  if (
    !pitchClassEquals(sourceBass, dominant) ||
    !hasExactWrittenStack(source, dominantTones) ||
    !hasExactWrittenStack(arrival, [sixth, tonic, minorThird]) ||
    !movesInVoice(source, arrival, "bass", sixth, 1)
  )
    return undefined;

  const leadingVoice = VOICE_ORDER.find((voice) =>
    pitchClassEquals(source.activeNotes[voice]!.pitch, dominantTones[1]),
  );
  const fifthVoice = VOICE_ORDER.find((voice) =>
    pitchClassEquals(source.activeNotes[voice]!.pitch, dominantTones[2]),
  );
  const seventhVoice = VOICE_ORDER.find((voice) =>
    pitchClassEquals(source.activeNotes[voice]!.pitch, dominantTones[3]),
  );
  const tonicCopies = VOICE_ORDER.filter((voice) =>
    pitchClassEquals(arrival.activeNotes[voice]!.pitch, tonic),
  ).length;
  if (
    !leadingVoice ||
    !fifthVoice ||
    !seventhVoice ||
    tonicCopies !== 2 ||
    !movesInVoice(source, arrival, leadingVoice, tonic, 1) ||
    !movesInVoice(source, arrival, fifthVoice, tonic, -1) ||
    !movesInVoice(source, arrival, seventhVoice, minorThird, -1)
  )
    return undefined;

  return { key, dominant, sixth };
}
