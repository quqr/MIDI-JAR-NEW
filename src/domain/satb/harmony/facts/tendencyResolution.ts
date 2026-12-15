import {
  chordToneSpellings,
  primaryHarmonyInterpretation,
  type ChordQuality,
  type KeyReference,
} from "../../model/chord";
import { VOICE_ORDER, type VoiceId } from "../../model/ids";
import {
  isWrittenStep,
  keyDeclarationEquals,
  keyEquals,
  leadingTonePitchClass,
  pitchClassEquals,
  scaleDegreePitchClass,
  spelledPitchEquals,
  stepIndex,
  toMidi,
  writtenInterval,
  type SpelledPitch,
  type SpelledPitchClass,
} from "../../model/pitch";
import type { AnalysisSlice } from "../analysis/types";
import { soundsCompleteWrittenTones } from "./writtenVoicing";

/**
 * 倾向音与解决关系的实写判定。
 * 来源：SATB-Master `harmony/facts/tendencyResolution.ts`；
 * 预备延留（suspension）与升五音属七两段拆到 `preparedSuspension.ts` / `raisedFifth.ts`。
 */

export function hasWrittenVoicing(
  slice: Pick<AnalysisSlice, "notes" | "completeSatb">,
  tones: readonly SpelledPitchClass[],
) {
  const bass = slice.notes.bass;
  return (
    !!bass &&
    slice.completeSatb &&
    soundsCompleteWrittenTones(tones, Object.values(slice.notes), bass)
  );
}

/** 没有标记时允许实写读法；有标记则必须在拼写、低音与结构上都一致。 */
export function allowsWrittenTertianIdentity(
  slice: Pick<AnalysisSlice, "chord" | "notes">,
  root: SpelledPitchClass,
  quality: ChordQuality,
) {
  const identity = slice.chord?.identity;
  if (!identity) return true;
  const { structure } = identity;
  const bass = slice.notes.bass;
  return (
    !!bass &&
    pitchClassEquals(identity.bass, bass.pitch) &&
    pitchClassEquals(identity.root, root) &&
    structure.kind === "tertian" &&
    structure.quality === quality &&
    !structure.extensions.length &&
    !structure.alterations.length
  );
}

export function matchesWrittenChord(
  slice: AnalysisSlice,
  root: SpelledPitchClass,
  quality: ChordQuality,
) {
  return (
    allowsWrittenTertianIdentity(slice, root, quality) &&
    hasWrittenVoicing(slice, chordToneSpellings(root, quality))
  );
}

type WrittenVoiceFrame = Pick<AnalysisSlice, "tick" | "notes">;

export function resolvesInVoice(
  source: WrittenVoiceFrame,
  target: WrittenVoiceFrame,
  voice: VoiceId,
  destination: SpelledPitchClass,
  direction: -1 | 1,
) {
  const from = source.notes[voice];
  const to = target.notes[voice];
  if (
    !from ||
    !to ||
    from.startTick + from.durationTicks !== target.tick ||
    to.startTick !== target.tick ||
    !pitchClassEquals(to.pitch, destination)
  )
    return false;
  const step = writtenInterval(from.pitch, to.pitch);
  return (
    step.diatonicSteps === direction &&
    (step.semitones === direction ||
      (direction === -1 && step.semitones === -2))
  );
}

export function resolvesMaskedStep(
  from: WrittenVoiceFrame,
  to: WrittenVoiceFrame,
  voice: VoiceId,
  expectedFrom: SpelledPitchClass,
  destination: SpelledPitchClass,
  semitones: -1 | 1,
) {
  const start = from.notes[voice]!;
  const end = to.notes[voice]!;
  return (
    !start.nonChordToneRole &&
    !end.nonChordToneRole &&
    start.startTick + start.durationTicks === to.tick &&
    end.startTick === to.tick &&
    pitchClassEquals(end.pitch, destination) &&
    (stepIndex(destination.step) - stepIndex(expectedFrom.step) + 7) % 7 ===
      (semitones + 7) % 7 &&
    toMidi(end.pitch) - toMidi(start.pitch) === semitones
  );
}

export function keepsWrittenMember(
  from: WrittenVoiceFrame,
  to: WrittenVoiceFrame,
  voice: VoiceId,
) {
  const start = from.notes[voice]!;
  const end = to.notes[voice]!;
  return (
    !start.nonChordToneRole &&
    !end.nonChordToneRole &&
    spelledPitchEquals(start.pitch, end.pitch) &&
    (start.id === end.id ||
      (start.startTick + start.durationTicks === to.tick &&
        end.startTick === to.tick))
  );
}

export function respeltDegrees(key: KeyReference) {
  return {
    tonic: key.tonic,
    tonicThird: scaleDegreePitchClass(key, 3),
    raisedSecond: scaleDegreePitchClass(key, 2, 1),
    raisedFourth: scaleDegreePitchClass(key, 4, 1),
    sixth: scaleDegreePitchClass(key, 6),
    dominant: scaleDegreePitchClass(key, 5),
  };
}

type WrittenResolutionFrame = Pick<
  AnalysisSlice,
  "tick" | "endTick" | "notes" | "completeSatb"
>;
type KeyedResolutionFrame = WrittenResolutionFrame & Pick<AnalysisSlice, "key">;

// 斯波索宾 §28 例 28-423/427：V 的导七可以把七音写成 ♯II，
// 以原位或第一转位进入 K64。
function doubleDominantWindow<T extends WrittenResolutionFrame>(
  source: T,
  following: Iterable<T>,
  key: KeyReference,
) {
  if (key.mode !== "major" || !source.completeSatb) return;
  const { tonic, tonicThird, raisedSecond, raisedFourth, sixth, dominant } =
    respeltDegrees(key);
  const bass = source.notes.bass!.pitch;
  if (!pitchClassEquals(bass, raisedFourth) && !pitchClassEquals(bass, sixth))
    return;

  const loweredThird = scaleDegreePitchClass(key, 3, -1);
  const voiceId = VOICE_ORDER.find((voice) => {
    const pitch = source.notes[voice]!.pitch;
    return (
      pitchClassEquals(pitch, loweredThird) ||
      pitchClassEquals(pitch, raisedSecond)
    );
  });
  if (
    !voiceId ||
    !hasWrittenVoicing(source, [
      raisedFourth,
      sixth,
      tonic,
      source.notes[voiceId]!.pitch,
    ])
  )
    return;

  let previous = source;
  const arrivalTicks = new Map<VoiceId, number>();
  for (const target of following) {
    if (!target.completeSatb || previous.endTick !== target.tick) return;
    const lowest = toMidi(target.notes.bass!.pitch);
    for (const voice of VOICE_ORDER) {
      const note = target.notes[voice]!;
      if (note.nonChordToneRole || toMidi(note.pitch) < lowest) return;
      if (keepsWrittenMember(previous, target, voice)) continue;
      const original = source.notes[voice]!.pitch;
      if (arrivalTicks.has(voice) || pitchClassEquals(original, tonic)) return;
      const resolves =
        voice === voiceId
          ? resolvesMaskedStep(
              previous,
              target,
              voice,
              raisedSecond,
              tonicThird,
              1,
            )
          : resolvesInVoice(
              previous,
              target,
              voice,
              dominant,
              pitchClassEquals(original, raisedFourth) ? 1 : -1,
            );
      if (!resolves) return;
      arrivalTicks.set(voice, target.tick);
    }
    if (arrivalTicks.size === 3) {
      if (
        pitchClassEquals(target.notes.bass!.pitch, dominant) &&
        hasWrittenVoicing(target, [tonic, tonicThird, dominant])
      )
        return {
          voiceId,
          previous: raisedSecond,
          current: tonicThird,
          landing: target,
          arrivalTicks,
        };
      return;
    }
    previous = target;
  }
}

export function writtenDoubleDominantResolution(
  source: WrittenResolutionFrame,
  target: WrittenResolutionFrame,
  key: KeyReference,
) {
  const result = doubleDominantWindow(source, [target], key);
  if (result)
    return {
      voiceId: result.voiceId,
      previous: result.previous,
      current: result.current,
    };
}

function* withinWrittenPhrase<T extends KeyedResolutionFrame>(
  source: T,
  following: Iterable<T>,
  manualBoundaries: readonly number[],
) {
  let previous = source;
  for (const frame of following) {
    if (
      previous.endTick !== frame.tick ||
      !keyDeclarationEquals(source.key, frame.key) ||
      manualBoundaries.some(
        (tick) => previous.tick < tick && tick <= frame.tick,
      )
    )
      return;
    yield frame;
    previous = frame;
  }
}

/**
 * 从完整的离开帧开始，停在第一个完整的到达帧：
 * 声部可以在同一音区重新起音，唱回原音或落音。
 */
export function writtenDoubleDominantWindow<T extends KeyedResolutionFrame>(
  source: T,
  following: Iterable<T>,
  key: KeyReference,
  manualBoundaries: readonly number[],
) {
  return doubleDominantWindow(
    source,
    withinWrittenPhrase(source, following, manualBoundaries),
    key,
  );
}

/** 靠实写到达 V 与四音解决来识别没有标记的终止四六；六四期间可以重新分配声部。 */
export function writtenCadentialSixFourExit<T extends KeyedResolutionFrame>(
  landing: T,
  following: Iterable<T>,
  key: KeyReference,
  manualBoundaries: readonly number[],
) {
  const { tonic, tonicThird, dominant } = respeltDegrees(key);
  const triad = [tonic, tonicThird, dominant];
  const bass = landing.notes.bass;
  if (
    !bass ||
    !pitchClassEquals(bass.pitch, dominant) ||
    !hasWrittenVoicing(landing, triad)
  )
    return;
  const [root, third, fifth, seventh] = chordToneSpellings(
    dominant,
    "dominant7",
  );
  let previous = landing;
  for (const frame of withinWrittenPhrase(
    landing,
    following,
    manualBoundaries,
  )) {
    const low = frame.notes.bass;
    if (!low || !pitchClassEquals(low.pitch, dominant)) return;
    if (
      spelledPitchEquals(low.pitch, bass.pitch) &&
      hasWrittenVoicing(frame, triad)
    ) {
      previous = frame;
      continue;
    }
    if (
      (hasWrittenVoicing(frame, [root, third, fifth]) ||
        hasWrittenVoicing(frame, [root, third, fifth, seventh]) ||
        (hasWrittenVoicing(frame, [root, third, seventh]) &&
          VOICE_ORDER.filter((voice) =>
            pitchClassEquals(frame.notes[voice]!.pitch, root),
          ).length === 2)) &&
      VOICE_ORDER.some(
        (voice) =>
          pitchClassEquals(previous.notes[voice]!.pitch, tonic) &&
          resolvesInVoice(previous, frame, voice, third, -1),
      )
    )
      return frame;
    return;
  }
}

/** §22.3：导七的根音与三音上行、五音与七音下行，中间两音在接受的主动三音上会合。 */
export function leadingSeventhMemberResolves(
  from: SpelledPitch,
  to: SpelledPitch,
  sourceTones: readonly SpelledPitchClass[],
  tonicTones: readonly SpelledPitchClass[],
) {
  const member = sourceTones.findIndex((tone) => pitchClassEquals(from, tone));
  const destinations = [
    tonicTones[0],
    tonicTones[1],
    tonicTones[1],
    tonicTones[2],
  ];
  if (member < 0 || !pitchClassEquals(to, destinations[member])) return false;
  const motion = writtenInterval(from, to);
  return (
    isWrittenStep(motion) && motion.diatonicSteps === (member < 2 ? 1 : -1)
  );
}

export function resolvesLeadingSeventhToDoubledThird(
  source: WrittenResolutionFrame,
  target: WrittenResolutionFrame,
  sourceTones: readonly SpelledPitchClass[],
  tonicTones: readonly SpelledPitchClass[],
) {
  return VOICE_ORDER.every((voice) => {
    const from = source.notes[voice];
    const to = target.notes[voice];
    if (
      !from ||
      !to ||
      from.startTick + from.durationTicks !== source.endTick ||
      to.startTick !== source.endTick
    )
      return false;
    return leadingSeventhMemberResolves(
      from.pitch,
      to.pitch,
      sourceTones,
      tonicTones,
    );
  });
}

/** §32.4c：被重复的变化音，另一声部必须向相反方向级进离开。 */
export function doublesMoveAgainstAlteration(
  before: Pick<AnalysisSlice, "notes">,
  after: Pick<AnalysisSlice, "notes">,
  alteredVoice: VoiceId,
  unalteredTone: SpelledPitchClass,
  semitones: number,
) {
  return VOICE_ORDER.every((voice) => {
    const from = before.notes[voice];
    if (
      voice === alteredVoice ||
      !from ||
      !pitchClassEquals(from.pitch, unalteredTone)
    )
      return true;
    const to = after.notes[voice];
    if (!to) return false;
    const motion = writtenInterval(from.pitch, to.pitch);
    return (
      motion.diatonicSteps === -semitones &&
      Math.sign(motion.semitones) === -semitones &&
      Math.abs(motion.semitones) <= 2
    );
  });
}

function inWrittenKey(slice: AnalysisSlice, key: AnalysisSlice["key"]) {
  const reading =
    slice.chord?.semantics &&
    primaryHarmonyInterpretation(slice.chord.semantics);
  const local = reading?.localKey ?? slice.key;
  return (
    slice.key.id === key.id && !reading?.appliedTarget && keyEquals(local, key)
  );
}

/** 斯波索宾 §22.3 例 22-303：三转位导七可先落三音重复的主六四，再进 ii6。 */
export function resolvesLeadingSeventhToPassingTonic(
  source: AnalysisSlice,
  tonic: AnalysisSlice,
  destination: AnalysisSlice,
) {
  const key = tonic.key;
  if (
    source.endTick !== tonic.tick ||
    tonic.endTick !== destination.tick ||
    ![source, tonic, destination].every((slice) => inWrittenKey(slice, key))
  )
    return false;

  const tonicQuality = key.mode === "major" ? "major" : "minor";
  const tonicTones = chordToneSpellings(key.tonic, tonicQuality);
  const leading = leadingTonePitchClass(key);
  const supertonic = scaleDegreePitchClass(key, 2);
  if (
    !matchesWrittenChord(tonic, key.tonic, tonicQuality) ||
    !matchesWrittenChord(
      destination,
      supertonic,
      key.mode === "major" ? "minor" : "diminished",
    ) ||
    !pitchClassEquals(tonic.notes.bass!.pitch, tonicTones[2]) ||
    !resolvesInVoice(
      tonic,
      destination,
      "bass",
      scaleDegreePitchClass(key, 4),
      -1,
    )
  )
    return false;

  const qualities = ["diminished7", "halfDiminished7"] as const;
  const quality = qualities.find((value) =>
    matchesWrittenChord(source, leading, value),
  );
  if (!quality) return false;
  const sourceTones = chordToneSpellings(leading, quality);
  if (!pitchClassEquals(source.notes.bass!.pitch, sourceTones[3])) return false;

  return resolvesLeadingSeventhToDoubledThird(
    source,
    tonic,
    sourceTones,
    tonicTones,
  );
}
