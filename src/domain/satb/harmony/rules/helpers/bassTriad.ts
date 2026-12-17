/**
 * 低音单声部练习的骨架判定：某段区间内，实写低音是否撑起指定级数的三和弦。
 * 来源：SATB-Master `harmony/rules/helpers/chordVoicing.ts` 的 `supportsBassTriad`。
 *
 * 只有这一个函数被旋律规则的三全音例外用到，因此单独成文件；
 * 源 `chordVoicing`(486 行) 的其余部分（和弦切片事实、装饰判定、
 * 双属解决读取）依赖 `helpers/ornaments`，随 C/D 组批次移植。
 */

import { chordToneSpellings, type ChordQuality } from "../../../model/chord";
import {
  keyEquals,
  pitchClassEquals,
  scaleDegreePitchClass,
  toMidi,
} from "../../../model/pitch";
import type { AnalysisKey, AnalysisNote } from "../../analysis/types";
import type { HarmonyRuleContext } from "../context/createRuleContext";

export function supportsBassTriad(
  context: HarmonyRuleContext,
  key: AnalysisKey,
  bass: AnalysisNote,
  endTick: number,
  degree: 1 | 2 | 4 | 5,
  quality: Extract<ChordQuality, "major" | "minor">,
  soloBass: boolean,
  fromTick = bass.startTick,
) {
  const root = scaleDegreePitchClass(key, degree);
  const tones = chordToneSpellings(root, quality);
  const functionName =
    degree === 4 || degree === 2
      ? "subdominant"
      : degree === 5
        ? "dominant"
        : "tonic";
  return context
    .slices({ overlapping: { fromTick, toTick: endTick } })
    .all((slice) => {
      if (slice.notes.bass?.id !== bass.id) return false;
      if (slice.chord) {
        const {
          root: labelledRoot,
          bass: labelledBass,
          structure,
        } = slice.chord.identity;
        if (
          structure.kind !== "tertian" ||
          structure.quality !== quality ||
          structure.extensions.length ||
          structure.alterations.length ||
          !pitchClassEquals(labelledRoot, root) ||
          !pitchClassEquals(labelledBass, bass.pitch)
        )
          return false;
        const meaning = context.harmony.primaryInterpretation(slice.chord);
        if (meaning.status === "ambiguous") return false;
        if (meaning.status === "resolved") {
          const {
            appliedTarget,
            degree: labelledDegree,
            designation,
            localKey,
          } = meaning.value;
          if (
            appliedTarget ||
            (labelledDegree !== undefined && labelledDegree !== degree) ||
            (designation?.primaryFunction &&
              designation.primaryFunction !== functionName) ||
            (localKey && !keyEquals(localKey, key))
          )
            return false;
        }
      }

      // 只有低音的书面练习没有上声部；有 SATB 证据时要求实写三和弦成立，
      // 且标记的低音就是实际发声的最低音。
      if (soloBass) return Object.values(slice.notes).length === 1;
      if (!slice.completeSatb) return false;
      const notes = Object.values(slice.notes);
      const lowest = toMidi(bass.pitch);
      return (
        notes.every(
          (note) =>
            !note.nonChordToneRole &&
            toMidi(note.pitch) >= lowest &&
            tones.some((tone) => pitchClassEquals(note.pitch, tone)),
        ) &&
        tones.every((tone) =>
          notes.some((note) => pitchClassEquals(note.pitch, tone)),
        )
      );
    });
}
