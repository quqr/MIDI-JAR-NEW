import {
  isWrittenStep,
  keyDeclarationEquals,
  spelledPitchEquals,
  writtenInterval,
  type SpelledPitch,
} from "../../model/pitch";
import type { AnalysisSlice } from "../analysis/types";
import { soundsDeclaredChord } from "./writtenVoicing";

/**
 * 经过六四的独立见证。
 * 来源：SATB-Master `harmony/facts/passingSixFour.ts`（逐条对照）。
 */

export function continuousPassingBass(
  before: SpelledPitch,
  first: SpelledPitch,
  last: SpelledPitch,
  after: SpelledPitch,
) {
  if (!spelledPitchEquals(first, last)) return false;
  const into = writtenInterval(before, first),
    out = writtenInterval(last, after);
  const step = (i: typeof into) =>
    (isWrittenStep(i) && Math.sign(i.semitones) === i.diatonicSteps) ||
    (i.diatonicSteps === 0 && Math.abs(i.semitones) === 1);
  return (
    step(into) &&
    step(out) &&
    Math.sign(into.semitones) === Math.sign(out.semitones)
  );
}

/** 加倍低音的完整六四：当上声部同时走过相反方向的实写三度时，具有独立经过见证。 */
export function contraryPassingSixFour(
  before: AnalysisSlice,
  middle: AnalysisSlice,
  after: AnalysisSlice,
) {
  if (
    before.endTick !== middle.tick ||
    middle.endTick !== after.tick ||
    ![before, middle, after].every(
      (s) => soundsDeclaredChord(s) && keyDeclarationEquals(s.key, middle.key),
    )
  )
    return false;
  const bass = middle.notes.bass!.pitch;
  if (
    !continuousPassingBass(
      before.notes.bass!.pitch,
      bass,
      bass,
      after.notes.bass!.pitch,
    )
  )
    return false;
  const direction = Math.sign(
    writtenInterval(before.notes.bass!.pitch, bass).semitones,
  );
  return (["soprano", "alto", "tenor"] as const).some((voice) => {
    const a = before.notes[voice]!.pitch,
      b = middle.notes[voice]!.pitch,
      c = after.notes[voice]!.pitch;
    return (
      continuousPassingBass(a, b, b, c) &&
      writtenInterval(a, b).diatonicSteps === -direction &&
      writtenInterval(b, c).diatonicSteps === -direction
    );
  });
}
