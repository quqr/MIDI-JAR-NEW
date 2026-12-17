/**
 * 半音经过与减音程跳进的实写证据。
 * 来源：SATB-Master `harmony/rules/groups/support/chromaticPassing.ts`（799 行）。
 *
 * 本文件只带出 B 组用到的两条判定：`resolvesDiminishedLeap`（B.4/B.5 共用）
 * 与 `previousSeventhInTritoneTransfer`（B.5 的七音接手）。源文件其余的
 * 拼写纠正、半音经过链、增音程规则随 M3-B2 移植。
 */

import {
  chordIdentityToneSpellings,
  chordToneSpellings,
  type ChordIdentity,
  type KeyReference,
} from "../../../../model/chord";
import {
  isWrittenStep,
  keyEquals,
  leadingTonePitchClass,
  pitchClassEquals,
  scaleDegreePitchClass,
  stepIndex,
  toMidi,
  writtenInterval,
  type SpelledPitchClass,
} from "../../../../model/pitch";
import type { VoiceId } from "../../../../model/ids";
import type {
  AnalysisNote,
  AnalysisSlice,
  MelodyTransition,
} from "../../../analysis/types";
import { VOICE_ORDER } from "../../../../model/ids";
import {
  hasCompleteWrittenTertianVoicing,
  soundsCompleteWrittenChord,
  soundsCompleteWrittenTones,
  soundsDeclaredChord,
} from "../../../facts/writtenVoicing";
import { readWrittenDominantSeventh } from "../../../facts/dominantMotion";
import type { HarmonyRuleContext } from "../../context/createRuleContext";
import { crossesManualPhraseBoundary } from "../../helpers/core";
import { sameHarmonyOnTransition } from "../../helpers/motionHarmony";
import { isNeapolitanSeventhBassTritone } from "./chordSpellingAndDiatonic";

const upperVoices = ["soprano", "alto", "tenor"] as const;

function writtenDegree(key: KeyReference, pitch: SpelledPitchClass) {
  return ((stepIndex(pitch.step) - stepIndex(key.tonic.step) + 7) % 7) + 1;
}

function localKey(context: HarmonyRuleContext, slice: AnalysisSlice) {
  if (!slice.chord) return slice.key;
  const interpretation = context.harmony.primaryInterpretation(slice.chord);
  if (interpretation.status === "ambiguous") return undefined;
  return interpretation.status === "resolved"
    ? (interpretation.value.localKey ?? slice.key)
    : slice.key;
}

function isDiatonicIn(key: KeyReference, note: AnalysisNote) {
  return pitchClassEquals(
    note.pitch,
    scaleDegreePitchClass(key, writtenDegree(key, note.pitch)),
  );
}

/** 锁定或人工确认的和弦就是证据；纯推断的读法不作数。 */
function declaredDiminishedMotionChord(
  context: HarmonyRuleContext,
  frame: AnalysisSlice,
) {
  const { chord } = frame;
  if (!chord || chord.locked || context.analysis.project.chordTrack.locked)
    return chord;
  const readings = chord.semantics?.interpretations;
  return readings?.length &&
    readings.every((reading) => reading.source === "inferred")
    ? undefined
    : chord;
}

function isRootPositionLeadingTriad(
  context: HarmonyRuleContext,
  frame: AnalysisSlice,
) {
  const bass = frame.notes.bass;
  if (!bass) return false;
  const key = localKey(context, frame);
  if (
    !pitchClassEquals(bass.pitch, leadingTonePitchClass(frame.key)) &&
    (!key || !pitchClassEquals(bass.pitch, leadingTonePitchClass(key)))
  )
    return false;
  const declared = declaredDiminishedMotionChord(context, frame)?.identity;
  const diminished = chordToneSpellings(bass.pitch, "diminished");
  return (
    (declared?.structure.kind === "tertian" &&
      declared.structure.quality === "diminished" &&
      pitchClassEquals(declared.root, bass.pitch) &&
      pitchClassEquals(declared.bass, bass.pitch)) ||
    soundsCompleteWrittenTones(
      diminished,
      Object.values(frame.notes).map(({ pitch }) => ({ pitch })),
      bass,
    )
  );
}

function supportsDiminishedMotionVoicing(
  context: HarmonyRuleContext,
  frame: AnalysisSlice,
  ornamentId?: string,
) {
  const notes = Object.values(frame.notes).filter(
    (note) => note.id !== ornamentId,
  );
  const bass =
    frame.notes.bass ??
    notes.reduce<AnalysisSlice["notes"][VoiceId] | undefined>(
      (lowest, note) =>
        !lowest || toMidi(note.pitch) < toMidi(lowest.pitch) ? note : lowest,
      undefined,
    );
  if (
    !bass ||
    bass.id === ornamentId ||
    notes.some((note) => toMidi(note.pitch) < toMidi(bass.pitch))
  )
    return false;
  const declared = declaredDiminishedMotionChord(context, frame)?.identity;
  const written = (identity: ChordIdentity) =>
    soundsCompleteWrittenChord(identity, notes, bass);
  const rootAndThird = (quality: "major" | "minor") =>
    soundsCompleteWrittenTones(
      chordToneSpellings(bass.pitch, quality).slice(0, 2),
      notes,
      bass,
    );
  const seventh = ornamentId
    ? undefined
    : readWrittenDominantSeventh(frame.notes);
  if (declared) {
    if (written(declared)) return true;
    if (
      declared.structure.kind === "tertian" &&
      !declared.structure.extensions.length &&
      !declared.structure.alterations.length &&
      pitchClassEquals(declared.root, bass.pitch) &&
      pitchClassEquals(declared.bass, bass.pitch) &&
      (declared.structure.quality === "major" ||
        declared.structure.quality === "minor")
    ) {
      return rootAndThird(declared.structure.quality);
    }
    return (
      !!seventh &&
      declared.structure.kind === "tertian" &&
      declared.structure.quality === "dominant7" &&
      !declared.structure.extensions.length &&
      !declared.structure.alterations.length &&
      pitchClassEquals(seventh.root, declared.root) &&
      pitchClassEquals(bass.pitch, declared.bass)
    );
  }

  if (
    seventh ||
    hasCompleteWrittenTertianVoicing(notes.map((note) => note.pitch)) ||
    (notes.length >= 3 && (rootAndThird("major") || rootAndThird("minor")))
  )
    return true;
  const inferred = frame.chord?.identity;
  if (inferred?.structure.kind === "augmented-sixth" && written(inferred))
    return true;
  const key = localKey(context, frame) ?? frame.key;
  const root = scaleDegreePitchClass(key, 6, key.mode === "major" ? -1 : 0);
  if (!pitchClassEquals(bass.pitch, root)) return false;
  return (["italian", "french", "german", "doubleAugmented43"] as const).some(
    (variant) =>
      written({
        root,
        bass: root,
        structure: { kind: "augmented-sixth", variant },
      }),
  );
}

function hasPreparedOrPassingSupport(
  context: HarmonyRuleContext,
  frame: AnalysisSlice,
  movingVoice: VoiceId,
) {
  return upperVoices.some((voice) => {
    const note = frame.notes[voice];
    if (
      voice === movingVoice ||
      !note ||
      (note.nonChordToneRole &&
        note.nonChordToneRole !== "passing" &&
        note.nonChordToneRole !== "suspension" &&
        note.nonChordToneRole !== "retardation")
    )
      return false;
    const nextTick = note.startTick + note.durationTicks;
    const after = context.sliceAt(nextTick);
    const resolved = after?.notes[voice];
    if (
      !after ||
      !resolved ||
      resolved.startTick !== nextTick ||
      crossesManualPhraseBoundary(context, note.startTick, nextTick) ||
      !keyEquals(frame.key, after.key) ||
      !VOICE_ORDER.every(
        (part) =>
          part === voice || frame.notes[part]?.id === after.notes[part]?.id,
      ) ||
      !supportsDiminishedMotionVoicing(context, after) ||
      !supportsDiminishedMotionVoicing(context, frame, note.id)
    )
      return false;
    const exit = writtenInterval(note.pitch, resolved.pitch);
    if (
      !isWrittenStep(exit) ||
      Math.sign(exit.semitones) !== exit.diatonicSteps
    )
      return false;

    if (
      note.startTick < frame.tick &&
      context.sliceAt(frame.tick - 1)?.notes[voice]?.id === note.id
    ) {
      const preparation = context.sliceAt(note.startTick);
      return (
        !!preparation &&
        (!note.nonChordToneRole ||
          note.nonChordToneRole ===
            (exit.semitones < 0 ? "suspension" : "retardation")) &&
        supportsDiminishedMotionVoicing(context, preparation)
      );
    }
    const before = context.sliceAt(note.startTick - 1);
    const prior = before?.notes[voice];
    if (
      !before ||
      !prior ||
      !keyEquals(before.key, frame.key) ||
      crossesManualPhraseBoundary(context, before.tick, note.startTick) ||
      prior.startTick + prior.durationTicks !== note.startTick ||
      (note.nonChordToneRole && note.nonChordToneRole !== "passing") ||
      context.metric.compare(
        context.metric.positionAt(after.tick),
        context.metric.positionAt(note.startTick),
      ) !== "stronger" ||
      !supportsDiminishedMotionVoicing(context, before)
    )
      return false;
    const entry = writtenInterval(prior.pitch, note.pitch);
    return (
      isWrittenStep(entry) &&
      entry.diatonicSteps === exit.diatonicSteps &&
      Math.sign(entry.semitones) === Math.sign(exit.semitones)
    );
  });
}

function requiresSpecificDiminishedResolution(
  context: HarmonyRuleContext,
  motion: MelodyTransition,
  from: AnalysisSlice,
  to: AnalysisSlice,
  resolution: AnalysisSlice,
) {
  const { voiceId, previous, current, writtenInterval: leap } = motion;
  const bass = to.notes.bass;
  const resolvedNote = resolution.notes[voiceId];
  if (voiceId === "bass" || !bass || !resolvedNote) return false;

  // 升四度之后可能是小调终止六四，需要 B.4 另行核实的德国六和弦解决。
  if (
    leap.diatonicSteps === -2 &&
    leap.semitones === -2 &&
    pitchClassEquals(previous.pitch, bass.pitch) &&
    pitchClassEquals(
      current.pitch,
      scaleDegreePitchClass({ tonic: bass.pitch, mode: "major" }, 6, 1),
    )
  ) {
    const fifth = resolvedNote.pitch;
    const tonic = scaleDegreePitchClass({ tonic: fifth, mode: "major" }, 4);
    const notes = Object.values(resolution.notes);
    if (
      chordToneSpellings(tonic, "minor").every((tone) =>
        notes.some((note) => pitchClassEquals(note.pitch, tone)),
      )
    ) {
      return true;
    }
  }

  // bⅡ7–V7 的特殊三全音属于低音，不能给别的声部在同样两个五音之间跳跃的许可。
  const priorBass = from.notes.bass;
  if (
    Math.abs(leap.semitones) !== 6 ||
    !priorBass ||
    bass.startTick !== to.tick ||
    !pitchClassEquals(
      previous.pitch,
      chordToneSpellings(priorBass.pitch, "major")[2],
    ) ||
    !pitchClassEquals(current.pitch, chordToneSpellings(bass.pitch, "major")[2])
  )
    return false;
  const bassLeap = context
    .melodyTransitions({ voiceId: "bass" })
    .first((transition) => transition.current.id === bass.id);
  return !!bassLeap && isNeapolitanSeventhBassTritone(context, bassLeap);
}

/** B.4 与 B.5 共用同一条书面减音程跳进的证据。 */
export function resolvesDiminishedLeap(
  context: HarmonyRuleContext,
  motion: MelodyTransition,
  named: ReturnType<typeof import("../../helpers/core").intervalName>,
) {
  const { previous, current, voiceId } = motion;
  const leap = motion.writtenInterval;
  if (
    named.quality !== "减" ||
    named.number < 3 ||
    !motion.contiguous ||
    Math.sign(leap.semitones) !== Math.sign(leap.diatonicSteps)
  )
    return false;
  const end = current.startTick + current.durationTicks;
  const arrival = context.sliceAt(current.startTick);
  const resolution = context.sliceAt(end);
  const next = resolution?.notes[voiceId];
  if (
    !arrival ||
    !resolution ||
    !next ||
    next.startTick !== end ||
    crossesManualPhraseBoundary(context, previous.startTick, end) ||
    context.analysis.project.keyEvents.some(
      (event) => previous.startTick < event.tick && event.tick <= end,
    )
  )
    return false;
  const step = writtenInterval(current.pitch, next.pitch);
  if (
    !isWrittenStep(step) ||
    step.diatonicSteps !== Math.sign(step.semitones) ||
    step.semitones * leap.semitones >= 0 ||
    Math.abs(step.semitones) >= Math.abs(leap.semitones)
  )
    return false;

  const soloLine = context
    .slices({ overlapping: { fromTick: previous.startTick, toTick: end + 1 } })
    .all(
      (frame) =>
        !frame.chord &&
        !!frame.notes[voiceId] &&
        Object.keys(frame.notes).length === 1,
    );
  if (soloLine) {
    // 没有伴奏时，多个半音拼写需要和声证据。
    return (
      [previous, current, next].filter(
        (note) =>
          !isDiatonicIn(arrival.key, note) &&
          !pitchClassEquals(note.pitch, leadingTonePitchClass(arrival.key)),
      ).length <= 1
    );
  }

  const supported = (frame: AnalysisSlice) =>
    supportsDiminishedMotionVoicing(context, frame) ||
    hasPreparedOrPassingSupport(context, frame, voiceId);
  const departure = context.sliceAt(current.startTick - 1);
  return (
    !!departure &&
    !requiresSpecificDiminishedResolution(
      context,
      motion,
      departure,
      arrival,
      resolution,
    ) &&
    supported(departure) &&
    supported(resolution) &&
    context
      .slices({ overlapping: { fromTick: arrival.tick, toTick: end } })
      .all(
        (frame) =>
          (voiceId !== "bass" || !isRootPositionLeadingTriad(context, frame)) &&
          supported(frame),
      )
  );
}

/** 两个完整实写 V7 音响里，这次跳进接手了另一声部的七音（刘烈武第十五章 §4）。 */
export function previousSeventhInTritoneTransfer(
  context: HarmonyRuleContext,
  melody: MelodyTransition,
) {
  const { voiceId, previous, current, writtenInterval } = melody;
  if (
    voiceId === "bass" ||
    writtenInterval.diatonicSteps !== -3 ||
    writtenInterval.semitones !== -6 ||
    crossesManualPhraseBoundary(context, previous.startTick, current.startTick)
  )
    return;

  const landing = context.sliceAt(current.startTick);
  const transition =
    landing &&
    context.sliceTransitions({ toSliceIndex: landing.index }).first();
  if (!transition || !sameHarmonyOnTransition(transition, context.harmony))
    return;
  const source = transition.previous;
  const target = transition.current;
  const chord = source.chord;
  if (
    !chord ||
    chord.identity.structure.kind !== "tertian" ||
    chord.identity.structure.quality !== "dominant7" ||
    chord.identity.structure.extensions.length ||
    chord.identity.structure.alterations.length ||
    source.notes[voiceId]?.id !== previous.id ||
    target.notes[voiceId]?.id !== current.id ||
    !soundsDeclaredChord(source) ||
    !soundsDeclaredChord(target)
  )
    return;

  const [, third, , seventh] = chordIdentityToneSpellings(chord.identity);
  if (
    !pitchClassEquals(previous.pitch, third) ||
    !pitchClassEquals(current.pitch, seventh)
  )
    return;

  // 四个实写音齐全的 SATB 音响每次起音只有一个七音。
  return Object.values(source.notes).find(
    (note) =>
      note &&
      pitchClassEquals(note.pitch, seventh) &&
      note.startTick + note.durationTicks === current.startTick,
  );
}
