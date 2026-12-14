/**
 * 属六和弦低音下跳减五度后解决：Ⅳ(或ⅱ6) → V6 → I 的低音写法。
 * 来源：SATB-Master `harmony/rules/groups/support/appliedAndDeceptive.ts`（404 行）。
 *
 * 本文件只带出 B.5 的三全音例外 `isResolvedDominantSixthBass`；
 * 源文件其余部分（副属进行、欺骗目标证明、属七进入解决）随 C/D 组批次移植。
 */

import {
  keyEquals,
  leadingTonePitchClass,
  pitchClassEquals,
  scaleDegreePitchClass,
  toMidi,
} from "../../../../model/pitch";
import type { MelodyTransition } from "../../../analysis/types";
import type { HarmonyRuleContext } from "../../context/createRuleContext";
import { supportsBassTriad } from "../../helpers/bassTriad";

/** 会话里只有低音声部有音符：书面低音练习，没有上声部证据。 */
export function bassOnlyProject(context: HarmonyRuleContext) {
  return context.analysis.project.tracks.every(
    (track) => track.id === "bass" || !track.notes.length,
  );
}

export function isResolvedDominantSixthBass(
  context: HarmonyRuleContext,
  motion: MelodyTransition,
) {
  const { previous, current, writtenInterval } = motion;
  if (
    motion.voiceId !== "bass" ||
    !motion.contiguous ||
    !motion.sameKey ||
    writtenInterval.diatonicSteps !== -4 ||
    writtenInterval.semitones !== -6
  )
    return false;

  const tick = current.startTick;
  const key = context.keyAt(tick);
  const end = tick + current.durationTicks;
  const next = context.sliceAt(end)?.notes.bass;
  if (
    !key ||
    !next ||
    next.startTick !== end ||
    !pitchClassEquals(previous.pitch, scaleDegreePitchClass(key, 4)) ||
    !pitchClassEquals(current.pitch, leadingTonePitchClass(key)) ||
    !pitchClassEquals(next.pitch, key.tonic) ||
    toMidi(next.pitch) - toMidi(current.pitch) !== 1
  )
    return false;

  if (
    context.analysis.phraseBoundaries.some(
      (boundary) =>
        !boundary.stale &&
        previous.startTick < boundary.tick &&
        boundary.tick <= end,
    ) ||
    context.analysis.project.keyEvents.some(
      (event) =>
        previous.startTick < event.tick &&
        event.tick <= end &&
        !keyEquals(event, key),
    )
  )
    return false;

  const bassOnly = bassOnlyProject(context);
  if (
    bassOnly &&
    !context
      .slices({ overlapping: { fromTick: tick - 1, toTick: end + 1 } })
      .all((slice) => {
        const reading =
          slice.chord && context.harmony.primaryInterpretation(slice.chord);
        return (
          reading?.status === "resolved" &&
          (reading.value.source === "manual" ||
            reading.value.source === "confirmed")
        );
      })
  )
    return false;

  const predominant =
    supportsBassTriad(
      context,
      key,
      previous,
      tick,
      4,
      key.mode,
      bassOnly,
      tick - 1,
    ) ||
    (key.mode === "major" &&
      supportsBassTriad(
        context,
        key,
        previous,
        tick,
        2,
        "minor",
        bassOnly,
        tick - 1,
      ));
  return (
    predominant &&
    supportsBassTriad(context, key, current, end, 5, "major", bassOnly) &&
    supportsBassTriad(context, key, next, end + 1, 1, key.mode, bassOnly)
  );
}
