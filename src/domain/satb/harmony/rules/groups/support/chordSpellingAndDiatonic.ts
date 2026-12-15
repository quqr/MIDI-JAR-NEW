/**
 * 那不勒斯七和弦的低音三全音：原位降Ⅱ七到原位属七，低音上行增四度或下行减五度。
 * 来源：SATB-Master `harmony/rules/groups/support/chordSpellingAndDiatonic.ts`（724 行）。
 *
 * 本文件只带出 B.5 用到的判定与其私有读取 `seventhKey`；源文件其余部分
 * （半音拼写、增六语境、属九读法）随 C/D 组批次移植。
 */

import {
  chordIdentityToneSpellings,
  type KeyReference,
} from "../../../../model/chord";
import {
  keyEquals,
  pitchClassEquals,
  scaleDegreePitchClass,
  toMidi,
} from "../../../../model/pitch";
import type { AnalysisSlice, MelodyTransition } from "../../../analysis/types";
import type { HarmonyRuleContext } from "../../context/createRuleContext";
import { activeNotes } from "../../helpers/core";

/** 四个实写音都在发声，并且功能读法与边缘事实一致；属七可省略五音并加倍根音。 */
function seventhKey(
  context: HarmonyRuleContext,
  slice: AnalysisSlice,
  quality: "major7" | "dominant7",
): KeyReference | undefined {
  const chord = slice.chord;
  const bass = slice.notes.bass;
  if (!chord || !bass || !slice.completeSatb) return;
  const { root, structure } = chord.identity;
  if (
    structure.kind !== "tertian" ||
    structure.quality !== quality ||
    structure.alterations.length ||
    structure.extensions.length ||
    !pitchClassEquals(chord.identity.bass, root) ||
    !pitchClassEquals(bass.pitch, root)
  )
    return;

  const reading = context.harmony.primaryInterpretation(chord);
  if (reading.status !== "resolved") return;
  const {
    appliedTarget,
    confidence,
    designation,
    degree,
    degreeAlteration,
    localKey,
  } = reading.value;
  if (appliedTarget || (confidence !== "certain" && confidence !== "probable"))
    return;
  const key = localKey ?? slice.key;
  const dominant = quality === "dominant7";
  if (dominant) {
    if (
      degree !== 5 ||
      degreeAlteration !== 0 ||
      designation?.kind !== "primary" ||
      designation.primaryFunction !== "dominant" ||
      !pitchClassEquals(root, scaleDegreePitchClass(key, 5))
    )
      return;
  } else if (
    degree !== 2 ||
    degreeAlteration !== -1 ||
    (designation?.kind !== "side-degree" &&
      designation?.kind !== "neapolitan") ||
    !pitchClassEquals(root, scaleDegreePitchClass(key, 2, -1))
  )
    return;

  const tones = chordIdentityToneSpellings(chord.identity);
  const sounding = activeNotes(slice).map(({ note }) => note);
  if (
    sounding.some(
      (note) =>
        note.nonChordToneRole ||
        toMidi(note.pitch) < toMidi(bass.pitch) ||
        !tones.some((tone) => pitchClassEquals(note.pitch, tone)),
    )
  )
    return;
  const counts = tones.map(
    (tone) =>
      sounding.filter((note) => pitchClassEquals(note.pitch, tone)).length,
  );
  const complete = counts.every((count) => count === 1);
  const [roots, thirds, fifths, sevenths] = counts;
  if (
    complete ||
    (dominant && roots === 2 && thirds === 1 && fifths === 0 && sevenths === 1)
  )
    return key;
}

/** 斯波索宾 §47.5–6 例 47-705：两个方向都只属于低音。 */
export function isNeapolitanSeventhBassTritone(
  context: HarmonyRuleContext,
  transition: MelodyTransition,
) {
  if (
    transition.voiceId !== "bass" ||
    !transition.contiguous ||
    Math.abs(transition.writtenInterval.semitones) !== 6
  )
    return false;
  const tick = transition.current.startTick;
  const source = context.sliceAt(tick - 1);
  const landing = context.sliceAt(tick);
  if (
    !source ||
    !landing ||
    source.endTick !== tick ||
    landing.chord?.startTick !== tick ||
    source.notes.bass?.id !== transition.previous.id ||
    landing.notes.bass?.id !== transition.current.id ||
    source.key.id !== landing.key.id ||
    context.analysis.phraseBoundaries.some(
      (boundary) =>
        !boundary.stale && source.tick < boundary.tick && boundary.tick <= tick,
    )
  )
    return false;

  const from = seventhKey(context, source, "major7");
  const to = seventhKey(context, landing, "dominant7");
  return !!from && !!to && keyEquals(from, to);
}
