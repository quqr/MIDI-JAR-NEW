import { chordToneSpellings } from "../../model/chord";
import { VOICE_ORDER } from "../../model/ids";
import {
  pitchClassEquals,
  scaleDegreePitchClass,
  writtenInterval,
  type SpelledPitchClass,
} from "../../model/pitch";
import type { AnalysisSlice } from "../analysis/types";
import { hasWrittenVoicing, resolvesInVoice } from "./tendencyResolution";
import { soundsDeclaredChord } from "./writtenVoicing";

/**
 * 升五音的属七解决到重复三音的主和弦。
 * 来源：SATB-Master `harmony/facts/tendencyResolution.ts` 的 `resolvesRaisedFifthToDoubledThird`。
 */

export type RaisedFifthFrame = Pick<
  AnalysisSlice,
  "tick" | "endTick" | "notes" | "key" | "completeSatb" | "chord"
>;

/** 斯波索宾 §46.4：原位 V7(♯5) 中，升五音与七音从两侧靠近大三音，并各自保持。 */
export function resolvesRaisedFifthToDoubledThird(
  source: RaisedFifthFrame,
  landing: RaisedFifthFrame,
  tonic: SpelledPitchClass,
) {
  const localMajor = { tonic, mode: "major" } as const;
  const root = scaleDegreePitchClass(localMajor, 5);
  const [, leading, , seventh] = chordToneSpellings(root, "dominant7");
  const raisedFifth = scaleDegreePitchClass(localMajor, 2, 1);
  const tonicThird = scaleDegreePitchClass(localMajor, 3);
  const target = landing.chord?.identity;
  if (
    source.endTick !== landing.tick ||
    source.key.id !== landing.key.id ||
    !hasWrittenVoicing(source, [root, leading, raisedFifth, seventh]) ||
    !hasWrittenVoicing(landing, [tonic, tonicThird]) ||
    !pitchClassEquals(source.notes.bass!.pitch, root) ||
    !pitchClassEquals(landing.notes.bass!.pitch, tonic) ||
    (source.chord &&
      (!pitchClassEquals(source.chord.identity.root, root) ||
        !soundsDeclaredChord(source))) ||
    (target &&
      (!pitchClassEquals(target.root, tonic) ||
        !pitchClassEquals(target.bass, tonic) ||
        target.structure.kind !== "tertian" ||
        target.structure.quality !== "major" ||
        target.structure.extensions.length ||
        target.structure.alterations.length))
  )
    return false;

  return VOICE_ORDER.every((voice) => {
    const from = source.notes[voice]!;
    if (voice === "bass") {
      const to = landing.notes.bass!;
      const leap = writtenInterval(from.pitch, to.pitch);
      return (
        from.startTick + from.durationTicks === landing.tick &&
        to.startTick === landing.tick &&
        (leap.semitones === 5 || leap.semitones === -7)
      );
    }
    if (pitchClassEquals(from.pitch, leading))
      return resolvesInVoice(source, landing, voice, tonic, 1);
    return resolvesInVoice(
      source,
      landing,
      voice,
      tonicThird,
      pitchClassEquals(from.pitch, seventh) ? -1 : 1,
    );
  });
}
