import {
  chordIdentityInversion,
  chordIdentityToneSpellingForDegree,
  type KeyReference,
} from "../../model/chord";
import {
  isWrittenStep,
  keyEquals,
  pitchClassEquals,
  scaleDegreePitchClass,
  spelledPitchEquals,
  writtenInterval,
  type SpelledPitchClass,
} from "../../model/pitch";
import { VOICE_ORDER } from "../../model/ids";
import type { MetricPosition } from "../../model/metric";
import type { AnalysisSlice } from "../analysis/types";
import { hasCadentialWrittenVoicing } from "./authenticEndings";
import type { CadenceCompletion } from "../../model/cadence";
import type { CadenceSpanFacts } from "./model";
import {
  endsAt,
  plain,
  releasesInto,
  sharesWrittenKey,
  soundsAs,
  strongPosition,
} from "./writtenFrame";

/**
 * 多利亚变格收束与平行主音转调。
 * 来源：SATB-Master `harmony/cadence/phraseEndings.ts` 第 373–559 行。
 */

type MetricAt = (tick: number) => MetricPosition | undefined;
const upperVoices = ["soprano", "alto", "tenor"] as const;

function soundsRootTriad(
  fact: CadenceSpanFacts,
  frame: AnalysisSlice,
  root: SpelledPitchClass,
  quality: "major" | "minor",
) {
  const identity = fact.chord?.identity;
  return (
    !!identity &&
    identity.structure.kind === "tertian" &&
    identity.structure.quality === quality &&
    !identity.structure.extensions.length &&
    !identity.structure.alterations.length &&
    pitchClassEquals(identity.root, root) &&
    pitchClassEquals(identity.bass, root) &&
    hasCadentialWrittenVoicing(frame, identity, false)
  );
}

/** 独立于收束 IV–i 证明小调中心。在关系大调下，强位上的实写 v–i 必须带
 * 真实的下主音到主音旋律与根音低音；遇到竞争中心或乐句中断即停。 */
function hasWrittenModalCenter(
  facts: readonly CadenceSpanFacts[],
  slices: readonly AnalysisSlice[],
  writtenKey: AnalysisSlice["key"],
  minor: KeyReference,
  metricAt: MetricAt,
) {
  const dominantRoot = scaleDegreePitchClass(minor, 5);
  const subtonic = scaleDegreePitchClass(minor, 7);
  for (let index = facts.length - 3; index >= 0; index--) {
    const current = facts[index],
      next = facts[index + 1];
    const frame = current.boundarySlice;
    if (
      !frame ||
      current.span.toTick !== next.span.fromTick ||
      current.interpretationStatus !== "resolved" ||
      !sharesWrittenKey(current, slices, writtenKey.id) ||
      !keyEquals(current.key, writtenKey)
    )
      return false;
    if (!strongPosition(metricAt(current.span.fromTick))) continue;
    if (
      current.isTonic &&
      soundsRootTriad(current, frame, writtenKey.tonic, "major")
    )
      return false;
    const previous = facts[index - 1];
    const lastIndex =
      previous &&
      previous.span.sliceIndices[previous.span.sliceIndices.length - 1];
    const approach = lastIndex === undefined ? undefined : slices[lastIndex];
    if (
      !approach ||
      previous.span.toTick !== frame.tick ||
      previous.interpretationStatus !== "resolved" ||
      !keyEquals(previous.key, writtenKey) ||
      !sharesWrittenKey(previous, slices, writtenKey.id) ||
      !soundsRootTriad(current, frame, minor.tonic, "minor") ||
      !soundsRootTriad(previous, approach, dominantRoot, "minor")
    )
      continue;
    const bassFrom = approach.notes.bass!,
      bassTo = frame.notes.bass!;
    const bass = writtenInterval(bassFrom.pitch, bassTo.pitch);
    if (
      !releasesInto(bassFrom, bassTo, frame.tick) ||
      (bass.semitones !== 5 && bass.semitones !== -7)
    )
      continue;
    if (
      upperVoices.some((voice) => {
        const from = approach.notes[voice]!,
          to = frame.notes[voice]!;
        const step = writtenInterval(from.pitch, to.pitch);
        return (
          pitchClassEquals(from.pitch, subtonic) &&
          pitchClassEquals(to.pitch, minor.tonic) &&
          releasesInto(from, to, frame.tick) &&
          step.diatonicSteps === 1 &&
          step.semitones === 2
        );
      })
    )
      return true;
  }
  return false;
}

/** 真实的最后源帧与首个主音帧证明 IV–i；上声部保持或重起的主音都可以伴随根音低音。 */
export function dorianPlagalEnding(
  facts: readonly CadenceSpanFacts[],
  slices: readonly AnalysisSlice[],
  metricAt: MetricAt,
  writtenBeatAt: (tick: number) => number | undefined,
):
  | { completion?: CadenceCompletion; center: "local" | "sounding" }
  | undefined {
  const source = facts[facts.length - 2],
    landing = facts[facts.length - 1];
  const sourceLast =
    source && source.span.sliceIndices[source.span.sliceIndices.length - 1];
  const landingLast =
    landing && landing.span.sliceIndices[landing.span.sliceIndices.length - 1];
  if (
    !source ||
    !landing ||
    source.interpretationStatus !== "resolved" ||
    landing.interpretationStatus !== "resolved" ||
    source.span.toTick !== landing.span.fromTick
  )
    return;
  const before = sourceLast === undefined ? undefined : slices[sourceLast];
  const after = landing.boundarySlice;
  const release = landingLast === undefined ? undefined : slices[landingLast];
  const root = landing.chord?.identity.root;
  if (!before || !after || !release || !root) return;
  const writtenKey = after.key;
  const minor = { tonic: root, mode: "minor" } as const;
  const local =
    source.isSubdominant &&
    source.degree === 4 &&
    landing.isTonic &&
    pitchClassEquals(source.key.tonic, root) &&
    keyEquals(landing.key, minor);
  const relative =
    writtenKey.mode === "major" &&
    pitchClassEquals(root, scaleDegreePitchClass(writtenKey, 2)) &&
    source.degree === 5 &&
    landing.degree === 2 &&
    keyEquals(source.key, writtenKey) &&
    keyEquals(landing.key, writtenKey);
  if (
    (!local && !relative) ||
    !sharesWrittenKey(source, slices, writtenKey.id) ||
    !sharesWrittenKey(landing, slices, writtenKey.id) ||
    !soundsRootTriad(
      source,
      before,
      scaleDegreePitchClass(minor, 4),
      "major",
    ) ||
    !soundsRootTriad(landing, after, root, "minor") ||
    !soundsRootTriad(landing, release, root, "minor")
  )
    return;

  const commonTonic = upperVoices.some((voice) => {
    const from = before.notes[voice]!,
      to = after.notes[voice]!;
    return (
      pitchClassEquals(to.pitch, root) &&
      spelledPitchEquals(from.pitch, to.pitch) &&
      (from.id === to.id || releasesInto(from, to, after.tick))
    );
  });
  if (!commonTonic) return;
  const bassFrom = before.notes.bass!,
    bassTo = after.notes.bass!;
  const bass = writtenInterval(bassFrom.pitch, bassTo.pitch);
  if (
    !releasesInto(bassFrom, bassTo, after.tick) ||
    (bass.semitones !== 7 && bass.semitones !== -5)
  )
    return;

  const end = landing.span.toTick;
  const beat = writtenBeatAt(after.tick);
  const metric = metricAt(after.tick);
  if (
    !beat ||
    !metric ||
    metric.role === "subdivision" ||
    end - after.tick < beat ||
    !endsAt(release.notes.bass!, end) ||
    !upperVoices.some((voice) => endsAt(release.notes[voice]!, end))
  )
    return;

  if (
    !local &&
    !hasWrittenModalCenter(facts, slices, writtenKey, minor, metricAt)
  )
    return;
  const sopranoTonic = pitchClassEquals(after.notes.soprano!.pitch, root);
  const completion =
    metric.confidence === "ambiguous"
      ? undefined
      : strongPosition(metric) && sopranoTonic
        ? "perfect"
        : "imperfect";
  return { completion, center: local ? "local" : "sounding" };
}

/** 短促的 V–V2 解决到相反调式的 I6，而它同时又是下一调的 iii/III
 * （斯波索宾 §54.1c、§54.2a）。 */
export function continuesThroughParallelTonic(
  previous: CadenceSpanFacts,
  terminal: CadenceSpanFacts,
  pivot: CadenceSpanFacts,
  onward: CadenceSpanFacts,
  slices: readonly AnalysisSlice[],
  writtenBeatAt: (tick: number) => number | undefined,
) {
  const opening = previous.chord?.identity;
  const dominant = terminal.chord?.identity;
  const tonic = pivot.chord?.identity;
  const nextDominant = onward.chord?.identity;
  if (
    !opening ||
    !dominant ||
    !tonic ||
    !nextDominant ||
    !plain(opening, "major") ||
    chordIdentityInversion(opening) !== 0 ||
    !plain(dominant, "dominant7") ||
    chordIdentityInversion(dominant) !== 3 ||
    !pitchClassEquals(opening.root, dominant.root) ||
    !plain(tonic, terminal.key.mode === "major" ? "minor" : "major") ||
    chordIdentityInversion(tonic) !== 1 ||
    !pitchClassEquals(tonic.root, terminal.key.tonic) ||
    !pitchClassEquals(pivot.key.tonic, terminal.key.tonic) ||
    pitchClassEquals(onward.key.tonic, terminal.key.tonic) ||
    onward.key.mode !== terminal.key.mode ||
    !pitchClassEquals(tonic.root, scaleDegreePitchClass(onward.key, 3)) ||
    !plain(nextDominant, "dominant7")
  )
    return false;

  const before = previous.boundarySlice,
    arrival = pivot.boundarySlice,
    newKey = onward.boundarySlice;
  const tick = pivot.span.fromTick;
  const terminalLast =
    terminal.span.sliceIndices[terminal.span.sliceIndices.length - 1]!;
  const source = slices[terminalLast];
  if (
    !before ||
    !source ||
    !arrival ||
    !newKey ||
    source.endTick !== tick ||
    arrival.tick !== tick ||
    newKey.tick !== onward.span.fromTick ||
    newKey.key.id !== before.key.id ||
    !soundsAs(newKey, nextDominant)
  )
    return false;

  const succession = [
    [previous, opening, terminal],
    [terminal, dominant, pivot],
    [pivot, tonic, onward],
  ] as const;
  if (
    !succession.every(([part, identity, following]) => {
      const beat = writtenBeatAt(part.span.fromTick);
      return (
        beat !== undefined &&
        part.span.toTick - part.span.fromTick <= beat &&
        part.span.toTick === following.span.fromTick &&
        part.span.sliceIndices.every((index) => {
          const slice = slices[index];
          return slice.key.id === before.key.id && soundsAs(slice, identity);
        })
      );
    })
  )
    return false;

  const bass = source.notes.bass!,
    tonicBass = arrival.notes.bass!;
  const bassStep = writtenInterval(bass.pitch, tonicBass.pitch);
  if (
    bass.startTick + bass.durationTicks !== tick ||
    tonicBass.startTick !== tick ||
    !isWrittenStep(bassStep) ||
    bassStep.diatonicSteps !== -1
  )
    return false;

  const leading = chordIdentityToneSpellingForDegree(dominant, 3)!;
  const voices = VOICE_ORDER.filter((voice) => voice !== "bass");
  const resolvedLeading = voices.some((voice) => {
    const note = source.notes[voice]!,
      next = arrival.notes[voice]!;
    const step = writtenInterval(note.pitch, next.pitch);
    return (
      pitchClassEquals(note.pitch, leading) &&
      next.startTick === tick &&
      note.startTick + note.durationTicks === tick &&
      pitchClassEquals(next.pitch, tonic.root) &&
      step.diatonicSteps === 1 &&
      step.semitones === 1
    );
  });
  const heldCommonTone = voices.some((voice) => {
    const first = before.notes[voice]!,
      middle = source.notes[voice]!,
      last = arrival.notes[voice]!;
    return (
      first.id === middle.id &&
      middle.id === last.id &&
      pitchClassEquals(first.pitch, dominant.root)
    );
  });

  return resolvedLeading && heldCommonTone;
}
