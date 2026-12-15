/**
 * 判断两个相邻实写音响是否属于「同一次和声的换位」。
 * 来源：SATB-Master `harmony/rules/helpers/motionHarmony.ts`（263 行）。
 *
 * 本文件只带出旋律规则用到的两个入口：`sameHarmonyAtMelodicAttack` 与
 * `sameHarmonyOnTransition`。源文件其余导出（`nextWrittenVoicingChange`、
 * `unmarkedChordMembers`、`readMaskedPreparation`、`writtenMemberAt`、
 * `continuesCompleteSeventh`）依赖 `helpers/chordVoicing` 的完整实现，
 * 随 C/D 组规则批次一并移植。
 */

import {
  chordIdentityToneSpellings,
  type FunctionalDesignation,
  type HarmonyInterpretation,
  type KeyReference,
} from "../../../model/chord";
import {
  keyEquals,
  pitchClassEquals,
  scaleDegreePitchClass,
  spelledPitchEquals,
  toMidi,
  type SpelledPitchClass,
} from "../../../model/pitch";
import type { VoiceId } from "../../../model/ids";
import type { AnalysisSlice, SliceTransition } from "../../analysis/types";
import { sameChordIdentityWithoutBass } from "../../analysis/slices";
import { hasCompleteWrittenTertianVoicing } from "../../facts/writtenVoicing";
import type { HarmonyRuleContext } from "../context/createRuleContext";

function allWrittenMembers(
  pitches: readonly SpelledPitchClass[],
  tones: readonly SpelledPitchClass[],
) {
  return pitches.every((pitch) =>
    tones.some((tone) => pitchClassEquals(pitch, tone)),
  );
}

/** 在以某次起音为落点的连接上，两个音响是否只是同一次和声的换位。 */
export function sameHarmonyAtMelodicAttack(
  context: HarmonyRuleContext,
  tick: number,
  voice: VoiceId,
  bassMinorSixth = false,
) {
  const landing = context.sliceAt(tick);
  const motion =
    landing &&
    context.sliceTransitions({ toSliceIndex: landing.index }).first();
  return (
    !!motion &&
    sameHarmonyOnTransition(motion, context.harmony, voice, bassMinorSixth)
  );
}

function labelAllowsVoicing(
  slice: AnalysisSlice,
  pitches: readonly SpelledPitchClass[],
  complete: boolean,
) {
  const identity = slice.chord?.identity;
  if (!identity) return true;
  const tones = chordIdentityToneSpellings(identity);
  return (
    allWrittenMembers(pitches, tones) &&
    (!complete || allWrittenMembers(tones, pitches))
  );
}

// 原位降Ⅱ与那不勒斯六和弦用不同标记，各自要对得上自己的实写低音。
function writtenNeapolitanPosition(
  slice: AnalysisSlice,
  meaning: HarmonyInterpretation,
  key: KeyReference,
) {
  const identity = slice.chord?.identity;
  const bass = slice.notes.bass;
  if (
    !slice.completeSatb ||
    !bass ||
    !identity ||
    identity.structure.kind !== "tertian" ||
    identity.structure.quality !== "major" ||
    identity.structure.extensions.length ||
    identity.structure.alterations.length ||
    meaning.degree !== 2 ||
    meaning.degreeAlteration !== -1 ||
    meaning.appliedTarget ||
    meaning.designation?.primaryFunction !== "subdominant" ||
    meaning.designation.secondaryFunction ||
    !pitchClassEquals(identity.root, scaleDegreePitchClass(key, 2, -1)) ||
    !pitchClassEquals(identity.bass, bass.pitch) ||
    Object.values(slice.notes).some(
      (note) =>
        note.nonChordToneRole || toMidi(note.pitch) < toMidi(bass.pitch),
    )
  )
    return;
  const { kind, specialRole } = meaning.designation;
  if (
    kind === "side-degree" &&
    !specialRole &&
    pitchClassEquals(bass.pitch, identity.root)
  )
    return "root";
  if (
    kind === "neapolitan" &&
    specialRole === "neapolitan" &&
    pitchClassEquals(bass.pitch, chordIdentityToneSpellings(identity)[1])
  )
    return "first";
}

function explicitUsesAgree(
  previous: AnalysisSlice,
  current: AnalysisSlice,
  harmony: HarmonyRuleContext["harmony"],
  bassMinorSixth: boolean,
) {
  const left = previous.chord?.semantics;
  const right = current.chord?.semantics;
  if (
    left?.cadenceRole !== right?.cadenceRole ||
    left?.mixture !== right?.mixture
  )
    return false;
  const leftPedal = left?.pedalContext;
  const rightPedal = right?.pedalContext;
  if (
    leftPedal?.role !== rightPedal?.role ||
    (leftPedal &&
      rightPedal &&
      !pitchClassEquals(leftPedal.pitch, rightPedal.pitch))
  )
    return false;

  const leftResolution =
    previous.chord && harmony.primaryInterpretation(previous.chord);
  const rightResolution =
    current.chord && harmony.primaryInterpretation(current.chord);
  if (
    leftResolution?.status === "ambiguous" ||
    rightResolution?.status === "ambiguous"
  )
    return false;
  const leftMeaning =
    leftResolution?.status === "resolved" ? leftResolution.value : undefined;
  const rightMeaning =
    rightResolution?.status === "resolved" ? rightResolution.value : undefined;
  const leftKey = leftMeaning?.localKey ?? previous.key;
  const rightKey = rightMeaning?.localKey ?? current.key;
  if (!keyEquals(leftKey, rightKey)) return false;
  const leftTarget = leftMeaning?.appliedTarget;
  const rightTarget = rightMeaning?.appliedTarget;
  if (
    leftTarget?.degree !== rightTarget?.degree ||
    leftTarget?.primaryFunction !== rightTarget?.primaryFunction ||
    leftTarget?.secondaryFunction !== rightTarget?.secondaryFunction
  )
    return false;
  if (
    leftMeaning &&
    rightMeaning &&
    (leftMeaning.degree !== rightMeaning.degree ||
      leftMeaning.degreeAlteration !== rightMeaning.degreeAlteration)
  )
    return false;

  const leftDesignation = leftMeaning?.designation;
  const rightDesignation = rightMeaning?.designation;
  if (
    bassMinorSixth &&
    leftMeaning &&
    rightMeaning &&
    leftDesignation?.kind !== rightDesignation?.kind &&
    !left?.cadenceRole &&
    !left?.pedalContext &&
    !left?.mixture &&
    current.attackVoiceIds.length === 1 &&
    current.attackVoiceIds[0] === "bass"
  ) {
    const before = writtenNeapolitanPosition(previous, leftMeaning, leftKey);
    const after = writtenNeapolitanPosition(current, rightMeaning, rightKey);
    if (before && after && before !== after) return true;
  }
  const ordinary = (kind?: FunctionalDesignation["kind"]) =>
    !kind || kind === "primary" || kind === "side-degree";
  return (
    (leftDesignation?.kind === rightDesignation?.kind ||
      (ordinary(leftDesignation?.kind) && ordinary(rightDesignation?.kind))) &&
    (!leftDesignation?.primaryFunction ||
      !rightDesignation?.primaryFunction ||
      leftDesignation.primaryFunction === rightDesignation.primaryFunction) &&
    (!leftDesignation?.secondaryFunction ||
      !rightDesignation?.secondaryFunction ||
      leftDesignation.secondaryFunction ===
        rightDesignation.secondaryFunction) &&
    leftDesignation?.specialRole === rightDesignation?.specialRole
  );
}

function rolesAllowRevoicing(slice: AnalysisSlice, melodicVoice?: VoiceId) {
  const notes = Object.entries(slice.notes);
  return notes.every(([part, note]) => {
    if (!note.nonChordToneRole) return true;
    // 延留标记覆盖整个音符（含协和准备）；必须有另一声部在同一实写音高上确认加倍。
    return (
      melodicVoice !== undefined &&
      part !== melodicVoice &&
      part !== "bass" &&
      !!slice.chord &&
      note.nonChordToneRole === "suspension" &&
      note.startTick + note.durationTicks > slice.endTick &&
      notes.some(
        ([, other]) =>
          !other.nonChordToneRole &&
          spelledPitchEquals(other.pitch, note.pitch),
      )
    );
  });
}

/** 用两个发声中的音响证明这次连接只是换位，而不是换了和弦。 */
export function sameHarmonyOnTransition(
  transition: SliceTransition,
  harmony: HarmonyRuleContext["harmony"],
  melodicVoice?: VoiceId,
  bassMinorSixth = false,
) {
  if (!transition.contiguous || !transition.sameKey) return false;
  const { previous, current } = transition;
  if (
    previous.chord &&
    current.chord &&
    !sameChordIdentityWithoutBass(
      previous.chord.identity,
      current.chord.identity,
    )
  )
    return false;
  const before = Object.values(previous.notes);
  const after = Object.values(current.notes);
  const left = before.map((note) => note.pitch);
  const right = after.map((note) => note.pitch);
  const leftComplete = hasCompleteWrittenTertianVoicing(left);
  const rightComplete = hasCompleteWrittenTertianVoicing(right);
  if (
    !labelAllowsVoicing(previous, left, leftComplete) ||
    !labelAllowsVoicing(current, right, rightComplete)
  )
    return false;
  if (!leftComplete || !rightComplete) {
    // 标记不完整的音响可以保住它自己的局部例外，但不能跨越标记断点证明连续性。
    return transition.sameHarmony;
  }
  return (
    allWrittenMembers(left, right) &&
    allWrittenMembers(right, left) &&
    rolesAllowRevoicing(previous, melodicVoice) &&
    rolesAllowRevoicing(current, melodicVoice) &&
    explicitUsesAgree(previous, current, harmony, bassMinorSixth)
  );
}
