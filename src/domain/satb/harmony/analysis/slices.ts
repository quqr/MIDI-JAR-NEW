import { canonicalJson } from "../../model/canonicalJson";
import type { HarmonySemantics } from "../../model/chord/types";
import {
  chordIdentityEqualsWithoutBass,
  chordIdentityKeyWithoutBass,
  harmonySemanticsConfidence,
} from "../../model/chord";
import { VOICE_ORDER, type VoiceId } from "../../model/ids";
import { keyEquals } from "../../model/pitch";
import type {
  AnalysisKey,
  AnalysisNote,
  AnalysisSlice,
  DeepReadonly,
  HarmonySpan,
  ProjectSnapshot,
  SliceBuildResult,
  SpanBuildResult,
} from "./types";

/**
 * 分析切片与和声区段。
 * 来源：SATB-Master `src/domain/harmony/segments.ts`；
 * 差异只有一处：`project.satbTracks` 换成目标模型的 `voiceTracks(session)`。
 */

export function keyAtTick(events: readonly AnalysisKey[], tick: number) {
  let current = events[0];
  for (const event of events) {
    if (event.tick > tick) break;
    current = event;
  }
  if (!current) throw new Error("和声分析至少需要一个位于起点的调号事件");
  return current;
}

export const sameKey = keyEquals;

/** 两个和弦的语义上下文是否相同（目标、双重解释、持续低音变化都会切断 span）。 */
export function sameSemanticContext(
  left: DeepReadonly<HarmonySemantics> | undefined,
  right: DeepReadonly<HarmonySemantics> | undefined,
) {
  if (!left || !right) return left === right;
  if (
    left.primaryInterpretationId !== right.primaryInterpretationId ||
    left.interpretations.length !== right.interpretations.length ||
    (left.alternatives?.length ?? 0) !== (right.alternatives?.length ?? 0)
  )
    return false;
  // Span 合并依赖完整语义而非粗粒度功能类别。
  return canonicalJson(left) === canonicalJson(right);
}

export { chordIdentityEqualsWithoutBass as sameChordIdentityWithoutBass };

/** 按音符、和弦、调号的变更点把时间轴切成 [tick, endTick) 切片。 */
export function buildSlices(project: ProjectSnapshot): SliceBuildResult {
  const tracks = project.tracks.filter((track) => track.kind === "voice");

  const boundaries = new Set<number>([0, project.lengthTicks]);
  tracks.forEach((track) =>
    track.notes.forEach((note) => {
      boundaries.add(note.startTick);
      boundaries.add(note.startTick + note.durationTicks);
    }),
  );
  project.chordTrack.regions.forEach((region) => {
    boundaries.add(region.startTick);
    boundaries.add(region.startTick + region.durationTicks);
  });
  project.keyEvents.forEach((event) => boundaries.add(event.tick));

  const ordered = [...boundaries]
    .filter((tick) => tick >= 0 && tick <= project.lengthTicks)
    .sort((left, right) => left - right);
  const notesByVoice = Object.fromEntries(
    tracks.map((track) => [
      track.voice,
      [...track.notes].sort(
        (left, right) =>
          left.startTick - right.startTick || left.id.localeCompare(right.id),
      ),
    ]),
  ) as Record<VoiceId, AnalysisNote[]>;
  const noteIndexes: Record<VoiceId, number> = {
    soprano: 0,
    alto: 0,
    tenor: 0,
    bass: 0,
  };
  const chords = [...project.chordTrack.regions].sort(
    (left, right) => left.startTick - right.startTick,
  );
  let chordIndex = 0;
  let keyIndex = 0;
  const slices: AnalysisSlice[] = [];

  for (let index = 0; index < ordered.length - 1; index += 1) {
    const tick = ordered[index];
    while (
      chordIndex < chords.length &&
      chords[chordIndex].startTick + chords[chordIndex].durationTicks <= tick
    )
      chordIndex += 1;
    while (
      keyIndex + 1 < project.keyEvents.length &&
      project.keyEvents[keyIndex + 1].tick <= tick
    )
      keyIndex += 1;

    const notes: Partial<Record<VoiceId, AnalysisNote>> = {};
    const attackVoiceIds: VoiceId[] = [];
    VOICE_ORDER.forEach((voiceId) => {
      const source = notesByVoice[voiceId] ?? [];
      let noteIndex = noteIndexes[voiceId];
      while (
        noteIndex < source.length &&
        source[noteIndex].startTick + source[noteIndex].durationTicks <= tick
      )
        noteIndex += 1;
      noteIndexes[voiceId] = noteIndex;
      const note = source[noteIndex];
      if (
        note &&
        note.startTick <= tick &&
        note.startTick + note.durationTicks > tick
      ) {
        notes[voiceId] = note;
        if (note.startTick === tick) attackVoiceIds.push(voiceId);
      }
    });

    const chord = chords[chordIndex];
    slices.push({
      index,
      tick,
      endTick: ordered[index + 1],
      notes: Object.freeze(notes),
      attackVoiceIds: Object.freeze(attackVoiceIds),
      key: project.keyEvents[keyIndex],
      chord:
        chord &&
        chord.startTick <= tick &&
        chord.startTick + chord.durationTicks > tick
          ? chord
          : undefined,
      completeSatb: VOICE_ORDER.every((voiceId) => Boolean(notes[voiceId])),
      continuity: index === 0 ? "project-start" : "continuous",
    });
  }

  return { slices: Object.freeze(slices), notesByVoice };
}

/** 把连续、同调、同和弦实体、同语义的切片聚合成和声区段。 */
export function buildHarmonySpans(
  slices: readonly AnalysisSlice[],
): SpanBuildResult {
  const groups: AnalysisSlice[][] = [];
  slices.forEach((slice) => {
    if (!slice.chord) return;
    const lastGroup = groups[groups.length - 1];
    const previous = lastGroup?.[lastGroup.length - 1];
    const canJoin = Boolean(
      previous &&
      previous.chord &&
      previous.endTick === slice.tick &&
      sameKey(previous.key, slice.key) &&
      chordIdentityEqualsWithoutBass(
        previous.chord.identity,
        slice.chord.identity,
      ) &&
      sameSemanticContext(previous.chord.semantics, slice.chord.semantics),
    );
    if (canJoin) groups[groups.length - 1].push(slice);
    else groups.push([slice]);
  });

  const sliceSpanIds = new Map<number, string>();
  const chordSpanIds = new Map<string, string[]>();
  const harmonySpans = groups.map((group, groupIndex) => {
    const id = `harmony-span-${groupIndex + 1}`;
    const regionIds = [
      ...new Set(
        group.flatMap((slice) => (slice.chord ? [slice.chord.id] : [])),
      ),
    ];
    const sliceIndices = group.map((slice) => slice.index);
    sliceIndices.forEach((index) => sliceSpanIds.set(index, id));
    regionIds.forEach((regionId) => {
      const spanIds = chordSpanIds.get(regionId) ?? [];
      spanIds.push(id);
      chordSpanIds.set(regionId, spanIds);
    });
    const firstSlice = group[0];
    const lastSlice = group[group.length - 1];
    const first = firstSlice.chord!;
    const semantics = first.semantics;
    const confidence = semantics
      ? harmonySemanticsConfidence(semantics)
      : "unknown";
    return {
      id,
      fromTick: firstSlice.tick,
      toTick: lastSlice.endTick,
      regionIds: Object.freeze(regionIds),
      sliceIndices: Object.freeze(sliceIndices),
      identityKey: chordIdentityKeyWithoutBass(first.identity),
      semantics,
      status:
        confidence === "ambiguous" || confidence === "unknown"
          ? "ambiguous"
          : "complete",
      entryTransitionIndex:
        sliceIndices.length > 0 && sliceIndices[0] > 0
          ? sliceIndices[0] - 1
          : undefined,
      exitTransitionIndex:
        sliceIndices.length > 0 &&
        sliceIndices[sliceIndices.length - 1] < slices.length - 1
          ? sliceIndices[sliceIndices.length - 1]
          : undefined,
    } satisfies HarmonySpan;
  });

  return {
    harmonySpans: Object.freeze(harmonySpans),
    sliceSpanIds,
    chordSpanIds: new Map(
      [...chordSpanIds].map(([regionId, spanIds]) => [
        regionId,
        Object.freeze([...spanIds]),
      ]),
    ),
  };
}
