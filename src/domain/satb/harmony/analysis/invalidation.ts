import type { RuleDependencyScope } from "../types";
import type { AnalysisInvalidationRange, ProjectSnapshot } from "./types";

/**
 * 增量重检的失效范围计算。
 * 来源：SATB-Master `harmony/analysis.ts` 的 `changeRange` / `entitySignature` /
 * `computeAnalysisInvalidationRanges`。
 *
 * 与源实现的唯一差异是会话字段映射：`satbTracks` → `voiceTracks(session)`，
 * `structure.phraseBoundaries` → `session.phraseBoundaries`（目标模型把乐句边界
 * 放在会话根上），其余判定与作用域组合逐条照抄。
 */

function changeRange(
  fromTick: number,
  toTick: number,
  scopes: RuleDependencyScope[],
): AnalysisInvalidationRange {
  return {
    fromTick: Math.max(0, fromTick),
    toTick: Math.max(fromTick + 1, toTick),
    scopes,
  };
}

function entitySignature(value: unknown) {
  return JSON.stringify(value);
}

/** 只读音符：快照已深冻结，这里按声部取出音符表。 */
function notesByVoiceOf(snapshot: ProjectSnapshot) {
  return snapshot.tracks
    .filter((track) => track.kind === "voice")
    .map((track) => ({ voiceId: track.voice, notes: track.notes }));
}

export function computeAnalysisInvalidationRanges(
  previous: ProjectSnapshot | undefined,
  current: ProjectSnapshot,
): AnalysisInvalidationRange[] {
  if (!previous) {
    return [
      changeRange(0, current.lengthTicks, [
        "note",
        "slice",
        "chord",
        "phrase",
        "project",
      ]),
    ];
  }

  const ranges: AnalysisInvalidationRange[] = [];
  const previousTracks = notesByVoiceOf(previous);
  const currentTracks = notesByVoiceOf(current);
  const previousByVoice = new Map(
    previousTracks.map((track) => [track.voiceId, track.notes] as const),
  );
  const currentByVoice = new Map(
    currentTracks.map((track) => [track.voiceId, track.notes] as const),
  );
  const previousNotes = new Map(
    previousTracks.flatMap((track) =>
      track.notes.map(
        (note) => [note.id, { note, voiceId: track.voiceId }] as const,
      ),
    ),
  );
  const currentNotes = new Map(
    currentTracks.flatMap((track) =>
      track.notes.map(
        (note) => [note.id, { note, voiceId: track.voiceId }] as const,
      ),
    ),
  );
  new Set([...previousNotes.keys(), ...currentNotes.keys()]).forEach((id) => {
    const beforeEntry = previousNotes.get(id);
    const afterEntry = currentNotes.get(id);
    const before = beforeEntry?.note;
    const after = afterEntry?.note;
    if (entitySignature(before) === entitySignature(after)) return;
    const starts = [before?.startTick, after?.startTick].filter(
      (tick): tick is number => tick !== undefined,
    );
    const ends = [
      before && before.startTick + before.durationTicks,
      after && after.startTick + after.durationTicks,
    ].filter((tick): tick is number => typeof tick === "number");
    const voiceId = afterEntry?.voiceId ?? beforeEntry!.voiceId;
    const contextNotes = [
      ...(previousByVoice.get(voiceId) ?? []),
      ...(currentByVoice.get(voiceId) ?? []),
    ]
      .filter((note) => note.id !== id)
      .sort((left, right) => left.startTick - right.startTick);
    const changedStart = Math.min(...starts);
    const changedEnd = Math.max(...ends);
    const earlier = contextNotes.filter(
      (note) => note.startTick < changedStart,
    );
    const previousContext = earlier[earlier.length - 1];
    const nextContext = contextNotes.find(
      (note) => note.startTick >= changedEnd,
    );
    ranges.push(
      changeRange(
        Math.min(changedStart, previousContext?.startTick ?? changedStart),
        Math.max(
          changedEnd,
          nextContext
            ? nextContext.startTick + nextContext.durationTicks
            : changedEnd,
        ),
        ["note", "slice", "phrase"],
      ),
    );
  });

  const previousChords = new Map(
    previous.chordTrack.regions.map((region) => [region.id, region] as const),
  );
  const currentChords = new Map(
    current.chordTrack.regions.map((region) => [region.id, region] as const),
  );
  new Set([...previousChords.keys(), ...currentChords.keys()]).forEach((id) => {
    const before = previousChords.get(id);
    const after = currentChords.get(id);
    if (entitySignature(before) === entitySignature(after)) return;
    const starts = [before?.startTick, after?.startTick].filter(
      (tick): tick is number => tick !== undefined,
    );
    const ends = [
      before && before.startTick + before.durationTicks,
      after && after.startTick + after.durationTicks,
    ].filter((tick): tick is number => typeof tick === "number");
    const changedStart = Math.min(...starts);
    const changedEnd = Math.max(...ends);
    const contextChords = [
      ...previous.chordTrack.regions,
      ...current.chordTrack.regions,
    ]
      .filter((region) => region.id !== id)
      .sort((left, right) => left.startTick - right.startTick);
    const earlierChords = contextChords.filter(
      (region) => region.startTick < changedStart,
    );
    const previousContext = earlierChords[earlierChords.length - 1];
    const nextContext = contextChords.find(
      (region) => region.startTick >= changedEnd,
    );
    ranges.push(
      changeRange(
        Math.min(changedStart, previousContext?.startTick ?? changedStart),
        Math.max(
          changedEnd,
          nextContext
            ? nextContext.startTick + nextContext.durationTicks
            : changedEnd,
        ),
        ["slice", "chord", "phrase"],
      ),
    );
  });

  if (
    entitySignature(previous.keyEvents) !== entitySignature(current.keyEvents)
  ) {
    ranges.push(
      changeRange(0, current.lengthTicks, [
        "slice",
        "chord",
        "phrase",
        "project",
      ]),
    );
  }
  if (
    entitySignature(previous.meterEvents) !==
    entitySignature(current.meterEvents)
  ) {
    ranges.push(changeRange(0, current.lengthTicks, ["phrase", "project"]));
  }
  if (
    entitySignature(previous.phraseBoundaries) !==
    entitySignature(current.phraseBoundaries)
  ) {
    ranges.push(changeRange(0, current.lengthTicks, ["phrase", "project"]));
  }
  if (previous.lengthTicks !== current.lengthTicks) {
    ranges.push(
      changeRange(
        Math.min(previous.lengthTicks, current.lengthTicks),
        Math.max(previous.lengthTicks, current.lengthTicks),
        ["slice", "phrase", "project"],
      ),
    );
  }

  if (ranges.length === 0) return [];
  const ordered = [...ranges].sort(
    (left, right) => left.fromTick - right.fromTick,
  );
  const merged: AnalysisInvalidationRange[] = [];
  ordered.forEach((range) => {
    const previousRange = merged[merged.length - 1];
    if (!previousRange || range.fromTick > previousRange.toTick) {
      merged.push(range);
      return;
    }
    merged[merged.length - 1] = {
      fromTick: previousRange.fromTick,
      toTick: Math.max(previousRange.toTick, range.toTick),
      scopes: [...new Set([...previousRange.scopes, ...range.scopes])],
    };
  });
  return merged;
}
