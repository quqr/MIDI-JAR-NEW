import {
  chordIdentityInversion,
  chordIdentityToneSpellings,
  type ChordIdentity,
} from "../../model/chord";
import {
  isWrittenStep,
  keyDeclarationEquals,
  pitchClassEquals,
  scaleDegreePitchClass,
  spelledPitchEquals,
  stepIndex,
  toMidi,
  writtenInterval,
} from "../../model/pitch";
import { VOICE_ORDER } from "../../model/ids";
import { compareMetricStrength, type MetricPosition } from "../../model/metric";
import type { AnalysisSlice } from "../analysis/types";
import {
  hasCompleteWrittenTertianVoicing,
  soundsCompleteWrittenChord,
  soundsCompleteWrittenMembers,
} from "./writtenVoicing";

/**
 * 上方经过运动与 T6–D64–T 装饰。
 * 来源：SATB-Master `harmony/facts/prolongation.ts` 第 233–328 行。
 */

export interface UpperPassingFrame {
  fromTick: number;
  toTick: number;
  key: AnalysisSlice["key"];
  activeNotes: AnalysisSlice["notes"];
  metric?: MetricPosition;
}

// 斯波索宾 §38.1–4：沿一条实写旋律线从和弦音走到和弦音；
// 中间弱起音处，其余三个音事件必须仍在发声。
export function upperPassingMotion(
  left: UpperPassingFrame,
  middle: UpperPassingFrame,
  right: UpperPassingFrame,
  ppq: number,
  {
    allowHeldDeparture = false,
    allowCompleteSonority = false,
    allowAccentedPassing = false,
  } = {},
) {
  if (
    left.toTick !== middle.fromTick ||
    middle.toTick !== right.fromTick ||
    middle.metric?.confidence !== "certain" ||
    right.metric?.confidence !== "certain" ||
    (!allowAccentedPassing &&
      (middle.metric.level >= 2 ||
        compareMetricStrength(left.metric, middle.metric) !== "stronger" ||
        compareMetricStrength(right.metric, middle.metric) === "weaker"))
  )
    return;
  for (const frame of [left, middle, right]) {
    const bass = frame.activeNotes.bass;
    if (!bass || !keyDeclarationEquals(frame.key, middle.key)) return;
    for (const voice of VOICE_ORDER) {
      const note = frame.activeNotes[voice];
      if (!note || toMidi(note.pitch) < toMidi(bass.pitch)) return;
    }
  }
  const attacks = VOICE_ORDER.filter(
    (voice) => middle.activeNotes[voice]!.startTick === middle.fromTick,
  );
  if (attacks.length !== 1 || attacks[0] === "bass") return;
  const voice = attacks[0];
  if (
    VOICE_ORDER.some(
      (v) =>
        v !== voice &&
        (middle.activeNotes[v]!.id !== left.activeNotes[v]!.id ||
          middle.activeNotes[v]!.nonChordToneRole),
    )
  )
    return;
  const before = left.activeNotes[voice]!,
    note = middle.activeNotes[voice]!,
    after = right.activeNotes[voice]!;
  if (
    before.nonChordToneRole ||
    after.nonChordToneRole ||
    (note.nonChordToneRole && note.nonChordToneRole !== "passing") ||
    (!allowHeldDeparture && before.startTick !== left.fromTick) ||
    before.startTick + before.durationTicks !== note.startTick ||
    note.startTick + note.durationTicks !== right.fromTick ||
    after.startTick !== right.fromTick ||
    note.durationTicks > ppq ||
    note.durationTicks > before.durationTicks
  )
    return;
  const into = writtenInterval(before.pitch, note.pitch),
    out = writtenInterval(note.pitch, after.pitch);
  const degree =
    ((stepIndex(note.pitch.step) - stepIndex(middle.key.tonic.step) + 7) % 7) +
    1;
  if (
    !isWrittenStep(into) ||
    !isWrittenStep(out) ||
    into.diatonicSteps !== out.diatonicSteps ||
    Math.sign(into.semitones) !== into.diatonicSteps ||
    Math.sign(out.semitones) !== out.diatonicSteps ||
    !pitchClassEquals(note.pitch, scaleDegreePitchClass(middle.key, degree)) ||
    (!allowCompleteSonority &&
      hasCompleteWrittenTertianVoicing(
        VOICE_ORDER.map((v) => middle.activeNotes[v]!.pitch),
      ))
  )
    return;
  return { note, after };
}

export type ChordFrame = UpperPassingFrame & {
  readonly identity: ChordIdentity;
};

function plainTriad(
  frame: ChordFrame,
  quality: "major" | "minor",
  inversion: number,
) {
  const { structure } = frame.identity;
  return (
    structure.kind === "tertian" &&
    structure.quality === quality &&
    !structure.extensions.length &&
    !structure.alterations.length &&
    chordIdentityInversion(frame.identity) === inversion &&
    !!frame.activeNotes.bass &&
    VOICE_ORDER.every((voice) => frame.activeNotes[voice]) &&
    soundsCompleteWrittenChord(
      frame.identity,
      Object.values(frame.activeNotes),
      frame.activeNotes.bass,
    )
  );
}

function risesByStep(
  from: UpperPassingFrame,
  to: UpperPassingFrame,
  voice: (typeof VOICE_ORDER)[number],
) {
  const interval = writtenInterval(
    from.activeNotes[voice]!.pitch,
    to.activeNotes[voice]!.pitch,
  );
  return (
    interval.diatonicSteps === 1 &&
    interval.semitones > 0 &&
    isWrittenStep(interval)
  );
}

/** 斯波索宾 §13.2–3 与 §38.1：弱位上方经过起音可以装饰开头的 T6–D64–T。
 * 分配和声与校验装饰时使用同一组实写帧。 */
export function decoratedPassingSixFourMotion(
  before: ChordFrame,
  ornament: UpperPassingFrame,
  sixFour: ChordFrame,
  after: ChordFrame,
  ppq: number,
) {
  const key = before.key;
  const tonicQuality = key.mode === "major" ? "major" : "minor";
  if (
    sixFour.toTick !== after.fromTick ||
    !keyDeclarationEquals(after.key, key) ||
    sixFour.metric?.confidence !== "certain" ||
    sixFour.metric.role === "downbeat" ||
    !pitchClassEquals(before.identity.root, key.tonic) ||
    !plainTriad(before, tonicQuality, 1) ||
    !pitchClassEquals(sixFour.identity.root, scaleDegreePitchClass(key, 5)) ||
    !plainTriad(sixFour, "major", 2) ||
    !pitchClassEquals(after.identity.root, key.tonic) ||
    !plainTriad(after, tonicQuality, 0)
  )
    return;
  const into = writtenInterval(
    before.activeNotes.bass!.pitch,
    sixFour.activeNotes.bass!.pitch,
  );
  const out = writtenInterval(
    sixFour.activeNotes.bass!.pitch,
    after.activeNotes.bass!.pitch,
  );
  if (
    !isWrittenStep(into) ||
    !isWrittenStep(out) ||
    into.diatonicSteps !== -1 ||
    out.diatonicSteps !== -1 ||
    into.semitones >= 0 ||
    out.semitones >= 0
  )
    return;

  const upper = VOICE_ORDER.filter((voice) => voice !== "bass");
  const common = upper.some(
    (voice) =>
      spelledPitchEquals(
        before.activeNotes[voice]!.pitch,
        sixFour.activeNotes[voice]!.pitch,
      ) &&
      spelledPitchEquals(
        sixFour.activeNotes[voice]!.pitch,
        after.activeNotes[voice]!.pitch,
      ),
  );
  if (
    !common ||
    !upper.some(
      (voice) =>
        risesByStep(before, sixFour, voice) &&
        risesByStep(sixFour, after, voice),
    )
  )
    return;

  // 经过音可以组成另一个字面三和弦集合；其余三个实写保持音仍须拼出完整的开头 T6。
  const motion = upperPassingMotion(before, ornament, sixFour, ppq, {
    allowHeldDeparture: true,
    allowCompleteSonority: true,
  });
  if (!motion || motion.note.durationTicks > before.toTick - before.fromTick)
    return;
  const tonicTones = chordIdentityToneSpellings(before.identity);
  if (
    tonicTones.some((tone) => pitchClassEquals(tone, motion.note.pitch)) ||
    chordIdentityToneSpellings(sixFour.identity).some((tone) =>
      pitchClassEquals(tone, motion.note.pitch),
    ) ||
    !soundsCompleteWrittenMembers(
      tonicTones,
      Object.values(ornament.activeNotes).filter(
        (note) => note.id !== motion.note.id,
      ),
    )
  )
    return;
  return motion;
}
