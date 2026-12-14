import {
  chordIdentityToneSpellings,
  chordToneSpellings,
  harmonySemanticsConfidence,
  primaryHarmonyInterpretation,
  type HarmonySemantics,
} from "../../model/chord";
import type {
  HarmonyInterpretation,
  KeyReference,
  SemanticConfidence,
} from "../../model/chord/types";
import {
  keyEquals,
  leadingTonePitchClass,
  pitchClassEquals,
  pitchClassValue,
  scaleDegreePitchClass,
  toMidi,
} from "../../model/pitch";
import { VOICE_ORDER } from "../../model/ids";
import type {
  AnalysisChord,
  AnalysisSlice,
  ProjectSnapshot,
} from "../analysis/types";
import { hasWrittenVoicing, resolvesInVoice } from "./tendencyResolution";

/**
 * 目的地调性只认「已解析」的读法，不认副属和弦的应用目标。
 * 实写调号要独立保留：相同的推断中心也不能跨越新的调号或人工乐句边界。
 *
 * 来源：SATB-Master `harmony/facts/localTonality.ts`（逐条对照，全量移植）。
 */
export function resolvedTonalInterpretation(
  semantics: HarmonySemantics | undefined,
): {
  readonly confidence: SemanticConfidence;
  readonly interpretation?: HarmonyInterpretation;
} {
  const confidence = semantics
    ? harmonySemanticsConfidence(semantics)
    : "unknown";
  const interpretation =
    semantics && (confidence === "certain" || confidence === "probable")
      ? primaryHarmonyInterpretation(semantics)
      : undefined;
  return { confidence, interpretation };
}

/** 局部调性读法：未解析时退回实写调号。 */
export function tonalReading(
  semantics: HarmonySemantics | undefined,
  writtenKey: KeyReference,
) {
  const { confidence, interpretation } = resolvedTonalInterpretation(semantics);
  const key = interpretation?.localKey ?? writtenKey;
  return {
    key,
    confidence,
    interpretation,
    local: !keyEquals(key, writtenKey),
  };
}

/**
 * 区间内是否跨越调号声明或人工乐句边界。
 * 源实现读 `project.structure.phraseBoundaries`；目标会话把 `phraseBoundaries`
 * 放在根上（ADR 0033 / 计划 §4），语义不变。
 */
export function crossesTonalBoundary(
  project: Pick<ProjectSnapshot, "keyEvents" | "phraseBoundaries">,
  from: number,
  through: number,
) {
  const earlier = project.keyEvents.filter((event) => event.tick <= from);
  const before = earlier[earlier.length - 1];
  return (
    project.keyEvents.some(
      (event) =>
        from < event.tick &&
        event.tick <= through &&
        (!before || !keyEquals(before, event)),
    ) ||
    project.phraseBoundaries.some(
      (boundary) =>
        boundary.source === "manual" &&
        from < boundary.tick &&
        boundary.tick <= through,
    )
  );
}

/** 主持续音上的属：属三和弦的三个上声部都在发声，且导音在同声部解决。 */
export function resolvesDominantOverTonicPedal(
  overPedal: Pick<AnalysisSlice, "notes" | "completeSatb">,
  arrival: Pick<AnalysisSlice, "notes" | "completeSatb">,
  key: KeyReference,
) {
  if (
    !overPedal.completeSatb ||
    !arrival.completeSatb ||
    !overPedal.notes.bass ||
    !arrival.notes.bass ||
    ![overPedal, arrival].every((frame) =>
      pitchClassEquals(frame.notes.bass!.pitch, key.tonic),
    )
  )
    return false;
  const dominant = chordToneSpellings(scaleDegreePitchClass(key, 5), "major");
  const upper = VOICE_ORDER.filter((voice) => voice !== "bass");
  return (
    dominant.every((tone) =>
      upper.some((voice) =>
        pitchClassEquals(overPedal.notes[voice]!.pitch, tone),
      ),
    ) &&
    upper.some((voice) => {
      const before = overPedal.notes[voice]!,
        after = arrival.notes[voice]!;
      return (
        pitchClassEquals(before.pitch, dominant[1]) &&
        pitchClassEquals(after.pitch, key.tonic) &&
        toMidi(after.pitch) - toMidi(before.pitch) === 1
      );
    })
  );
}

/** 减七等音转调：两个减七和弦同音集合但根音与读法不同。 */
export function isDiminishedRotation(
  before: AnalysisChord | undefined,
  after: AnalysisChord | undefined,
  source: ReturnType<typeof tonalReading>,
  destination: ReturnType<typeof tonalReading>,
) {
  if (
    !before ||
    !after ||
    !source.interpretation ||
    !destination.interpretation ||
    keyEquals(source.key, destination.key) ||
    destination.interpretation.degree !== 7 ||
    destination.interpretation.degreeAlteration !== 0 ||
    destination.interpretation.appliedTarget
  )
    return false;
  const left = before.identity,
    right = after.identity;
  if (
    left.structure.kind !== "tertian" ||
    right.structure.kind !== "tertian" ||
    left.structure.quality !== "diminished7" ||
    right.structure.quality !== "diminished7" ||
    left.structure.extensions.length ||
    right.structure.extensions.length ||
    left.structure.alterations.length ||
    right.structure.alterations.length ||
    pitchClassEquals(left.root, right.root) ||
    !pitchClassEquals(right.root, leadingTonePitchClass(destination.key))
  )
    return false;
  const members = new Set(
    chordIdentityToneSpellings(left).map(pitchClassValue),
  );
  return chordIdentityToneSpellings(right).every((pitch) =>
    members.has(pitchClassValue(pitch)),
  );
}

/** 直接 vii°7 转入已确认的主：要求旧导音被重拼为新七音并在本声部下行。
 * 仅凭标签或音级集合相同不足以解除义务。 */
export function provesDiminishedPivotArrival(
  previous: AnalysisSlice | undefined,
  pivot: AnalysisSlice | undefined,
  arrival: AnalysisSlice | undefined,
  oldChord: AnalysisChord,
  newChord: AnalysisChord,
  destination: KeyReference,
) {
  if (
    !previous?.completeSatb ||
    !pivot?.completeSatb ||
    !arrival?.completeSatb ||
    previous.endTick !== pivot.tick ||
    pivot.endTick !== arrival.tick ||
    !hasWrittenVoicing(
      previous,
      chordIdentityToneSpellings(oldChord.identity),
    ) ||
    !hasWrittenVoicing(pivot, chordIdentityToneSpellings(newChord.identity)) ||
    !VOICE_ORDER.every(
      (voice) =>
        toMidi(previous.notes[voice]!.pitch) ===
        toMidi(pivot.notes[voice]!.pitch),
    )
  )
    return false;
  const tonic = chordToneSpellings(destination.tonic, destination.mode);
  const [, , , seventh] = chordIdentityToneSpellings(newChord.identity);
  if (!hasWrittenVoicing(arrival, tonic)) return false;
  const previousLeading = VOICE_ORDER.find((voice) =>
    pitchClassEquals(previous.notes[voice]!.pitch, oldChord.identity.root),
  );
  return (
    !!previousLeading &&
    pitchClassEquals(pivot.notes[previousLeading]!.pitch, seventh) &&
    resolvesInVoice(pivot, arrival, previousLeading, tonic[2], -1) &&
    VOICE_ORDER.some(
      (voice) =>
        pitchClassEquals(pivot.notes[voice]!.pitch, newChord.identity.root) &&
        resolvesInVoice(pivot, arrival, voice, tonic[0], 1),
    )
  );
}
