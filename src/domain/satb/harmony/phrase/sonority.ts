import {
  chordIdentityEquals,
  chordIdentityInversion,
  primaryHarmonyInterpretation,
} from "../../model/chord";
import {
  isWrittenStep,
  pitchClassEquals,
  spelledPitchEquals,
  writtenInterval,
  type SpelledPitch,
} from "../../model/pitch";
import type { ChordRegion } from "../../model/session";
import { eventAtTick, orderedEvents } from "../../model/time";
import { functionalFamily } from "./reading";
import { previousRegion, sameKey } from "./timelineEvidence";
import type { PhraseAnalysisInput } from "./types";

/**
 * 经过/持续四六的判定与「中段属和声保持」的判定。
 * 来源：SATB-Master `harmony/phrase/analyze.ts` 的 `writtenBassPath` /
 * `isProlongingSixFour` / `hasMidpointDominantHold`。
 */

export function writtenBassPath(
  project: PhraseAnalysisInput,
  source: ChordRegion,
  middle: ChordRegion,
  target: ChordRegion,
  holdOuterChords: boolean,
) {
  const bass = project.satbTracks?.find((track) => track.id === "bass");
  // 和弦的低音拼写不带音区，无法排除八度跳进，所以必须读实写音符。
  if (!bass) return undefined;
  const notes = [...bass.notes].sort(
    (left, right) => left.startTick - right.startTick,
  );
  const pitchAcross = (fromTick: number, toTick: number) => {
    let coveredTo = fromTick;
    let pitch: SpelledPitch | undefined;
    for (const note of notes) {
      const endTick = note.startTick + note.durationTicks;
      if (endTick <= coveredTo) continue;
      if (
        note.startTick > coveredTo ||
        !note.pitch ||
        (pitch && !spelledPitchEquals(pitch, note.pitch))
      ) {
        return undefined;
      }
      pitch = note.pitch;
      coveredTo = endTick;
      if (coveredTo >= toTick) return pitch;
    }
    return undefined;
  };
  // 经过低音需要两端的级进；持续低音必须三个和声都用同一实写音高。
  const before = pitchAcross(
    holdOuterChords ? source.startTick : middle.startTick - 1,
    middle.startTick,
  );
  const during = pitchAcross(middle.startTick, target.startTick);
  const after = pitchAcross(
    target.startTick,
    target.startTick + (holdOuterChords ? target.durationTicks : 1),
  );
  if (
    !before ||
    !during ||
    !after ||
    !pitchClassEquals(before, source.identity.bass) ||
    !pitchClassEquals(during, middle.identity.bass) ||
    !pitchClassEquals(after, target.identity.bass)
  )
    return undefined;
  return { before, during, after };
}

export function isProlongingSixFour(
  project: PhraseAnalysisInput,
  source: ChordRegion | undefined,
  middle: ChordRegion | undefined,
  target: ChordRegion | undefined,
) {
  const role = middle?.semantics?.cadenceRole;
  if (
    (role !== "pedal64" && role !== "passing64") ||
    !source?.semantics ||
    !middle?.semantics ||
    !target?.semantics ||
    chordIdentityInversion(middle.identity) !== 2 ||
    source.startTick + source.durationTicks !== middle.startTick ||
    middle.startTick + middle.durationTicks !== target.startTick
  )
    return false;

  const family = functionalFamily(source);
  if (
    !family ||
    family !== functionalFamily(target) ||
    !functionalFamily(middle)
  )
    return false;
  const keyEvents = orderedEvents(project.keyEvents ?? []);
  const printedKey = keyEvents.length
    ? eventAtTick(keyEvents, source.startTick)
    : undefined;
  if (
    printedKey &&
    keyEvents.some(
      (event) =>
        event.tick > source.startTick &&
        event.tick <= target.startTick &&
        !sameKey(printedKey, event),
    )
  )
    return false;

  const keys = [source.semantics, middle.semantics, target.semantics].map(
    (semantics) =>
      primaryHarmonyInterpretation(semantics).localKey ?? printedKey,
  );
  const key = keys.find((candidate) => candidate !== undefined);
  if (!key || keys.some((other) => !other || !sameKey(key, other)))
    return false;

  const sourceInversion = chordIdentityInversion(source.identity);
  const targetInversion = chordIdentityInversion(target.identity);
  const sameHarmony =
    role === "pedal64"
      ? sourceInversion === 0 &&
        chordIdentityEquals(source.identity, target.identity)
      : ((sourceInversion === 0 && targetInversion === 1) ||
          (sourceInversion === 1 && targetInversion === 0)) &&
        chordIdentityEquals(source.identity, {
          ...target.identity,
          bass: source.identity.bass,
        });
  if (!sameHarmony) return false;

  const bass = writtenBassPath(
    project,
    source,
    middle,
    target,
    role === "pedal64",
  );
  if (!bass) return false;
  const { before, during, after } = bass;
  if (role === "pedal64") {
    return (
      spelledPitchEquals(before, during) && spelledPitchEquals(during, after)
    );
  }

  const into = writtenInterval(before, during);
  const out = writtenInterval(during, after);
  return (
    isWrittenStep(into) &&
    isWrittenStep(out) &&
    into.diatonicSteps === out.diatonicSteps
  );
}

export function hasMidpointDominantHold(
  project: PhraseAnalysisInput,
  regions: readonly ChordRegion[],
  terminal: ChordRegion,
  previous: ChordRegion | undefined,
  following: ChordRegion,
  beatLength: number,
  longRelease: boolean,
) {
  const tick = following.startTick;
  const followingFamily = functionalFamily(following);
  if (
    terminal.startTick + terminal.durationTicks !== tick ||
    !followingFamily ||
    followingFamily === "dominant"
  )
    return false;

  const keyEvents = orderedEvents(project.keyEvents ?? []);
  const localKeyOf = (region: ChordRegion) =>
    (region.semantics &&
      primaryHarmonyInterpretation(region.semantics).localKey) ??
    (keyEvents.length ? eventAtTick(keyEvents, region.startTick) : undefined);
  const key = localKeyOf(terminal);
  const followingKey = localKeyOf(following);
  if (!key || !followingKey || !sameKey(key, followingKey)) return false;

  const inversion = chordIdentityInversion(terminal.identity);
  if (inversion !== 0 && inversion !== 3) return false;
  if (inversion === 0 && terminal.durationTicks >= beatLength * 2) return true;
  if (inversion === 3) {
    const followingInversion = chordIdentityInversion(following.identity);
    if (
      !previous ||
      followingFamily !== "tonic" ||
      !following.semantics ||
      primaryHarmonyInterpretation(following.semantics).degree !== 1 ||
      followingInversion > 1
    )
      return false;
    const preparation = previousRegion(regions, previous);
    if (
      isProlongingSixFour(
        project,
        previousRegion(regions, preparation),
        preparation,
        previous,
      )
    )
      return false;

    const bass = writtenBassPath(project, previous, terminal, following, false);
    if (!bass) return false;
    const into = writtenInterval(bass.before, bass.during);
    const out = writtenInterval(bass.during, bass.after);
    if (
      !isWrittenStep(into) ||
      into.diatonicSteps !== -1 ||
      (followingInversion === 1 &&
        (!isWrittenStep(out) || out.diatonicSteps !== -1))
    )
      return false;
  }

  let start = terminal;
  for (
    let preceding = previous;
    preceding;
    preceding = previousRegion(regions, start)
  ) {
    if (
      preceding.startTick >= start.startTick ||
      !preceding.semantics ||
      functionalFamily(preceding) !== "dominant" ||
      primaryHarmonyInterpretation(preceding.semantics).degree !== 5 ||
      chordIdentityInversion(preceding.identity) !== 0 ||
      !pitchClassEquals(preceding.identity.root, terminal.identity.root)
    )
      break;
    const previousKey = localKeyOf(preceding);
    if (!previousKey || !sameKey(key, previousKey)) break;
    start = preceding;
    if (tick - start.startTick >= beatLength * 2) return true;
  }
  return inversion === 3 && start !== terminal && longRelease;
}
