import { createId, type TrackId } from "../model/ids";
import { toMidi, transposeSpelledPitch, type KeyLike } from "../model/pitch";
import {
  cloneSession,
  getTrack,
  touchSession,
  type NoteEvent,
  type SatbSession,
} from "../model/session";
import {
  canEditNote,
  exactDuplicateOverlap,
  hasValidNoteValues,
  isNoteRangeLocked,
  overlaps,
} from "./locks";
import { editFailure, editSuccess, type EditResult } from "./result";

/**
 * 音符编辑命令。
 * 语义对齐 SATB-Master `src/domain/editing.ts`；仅把 `ProjectDocument`
 * 换成 `SatbSession`，并去掉尚未移植的终止式重算。
 */

export type NotePatch = Partial<
  Pick<
    NoteEvent,
    | "startTick"
    | "durationTicks"
    | "pitch"
    | "velocity"
    | "locked"
    | "spellingSource"
    | "nonChordToneRole"
  >
>;

function conflictDetector(trackMonophonic: boolean) {
  return trackMonophonic ? overlaps : exactDuplicateOverlap;
}

export function addNote(
  session: SatbSession,
  trackId: TrackId,
  note: NoteEvent,
): EditResult {
  const track = getTrack(session, trackId);
  if (!track) return editFailure(session, "not-found");
  if (!canEditNote(session, trackId, note))
    return editFailure(session, "locked");
  if (!hasValidNoteValues(note)) return editFailure(session, "invalid-params");
  if (
    note.startTick < 0 ||
    note.startTick + note.durationTicks > session.lengthTicks
  ) {
    return editFailure(session, "out-of-range");
  }
  const conflicts = conflictDetector(track.monophonic);
  if (track.notes.some((candidate) => conflicts(candidate, note))) {
    return editFailure(session, track.monophonic ? "overlap" : "duplicate");
  }

  const next = cloneSession(session);
  const nextTrack = getTrack(next, trackId);
  if (!nextTrack) return editFailure(session, "not-found");
  nextTrack.notes.push(note);
  nextTrack.notes.sort((a, b) => a.startTick - b.startTick);
  touchSession(next);
  return editSuccess(next);
}

export function updateNote(
  session: SatbSession,
  trackId: TrackId,
  noteId: string,
  patch: NotePatch,
): EditResult {
  const track = getTrack(session, trackId);
  if (!track) return editFailure(session, "not-found");
  const current = track.notes.find((note) => note.id === noteId);
  if (!current) return editFailure(session, "not-found");
  if (track.locked) return editFailure(session, "locked");
  if (current.locked && patch.locked !== false)
    return editFailure(session, "locked");
  if (isNoteRangeLocked(session, trackId, current))
    return editFailure(session, "locked");

  const updated: NoteEvent = { ...current, ...patch };
  if (!hasValidNoteValues(updated))
    return editFailure(session, "invalid-params");
  if (
    updated.startTick < 0 ||
    updated.durationTicks <= 0 ||
    updated.startTick + updated.durationTicks > session.lengthTicks
  ) {
    return editFailure(session, "out-of-range");
  }
  const conflicts = conflictDetector(track.monophonic);
  if (
    track.notes.some(
      (candidate) => candidate.id !== noteId && conflicts(candidate, updated),
    )
  ) {
    return editFailure(session, track.monophonic ? "overlap" : "duplicate");
  }
  if (isNoteRangeLocked(session, trackId, updated))
    return editFailure(session, "locked");

  const next = cloneSession(session);
  const nextTrack = getTrack(next, trackId);
  if (!nextTrack) return editFailure(session, "not-found");
  nextTrack.notes = nextTrack.notes.map((note) =>
    note.id === noteId ? updated : note,
  );
  nextTrack.notes.sort((a, b) => a.startTick - b.startTick);
  touchSession(next);
  return editSuccess(next);
}

export function transformNotes(
  session: SatbSession,
  noteIds: Set<string>,
  transform: (note: NoteEvent, trackId: string) => NoteEvent,
): EditResult {
  const next = cloneSession(session);
  let transformed = 0;

  for (const track of next.tracks) {
    if (track.locked && track.notes.some((note) => noteIds.has(note.id)))
      return editFailure(session, "locked");
    const transformedNotes = new Set<NoteEvent>();
    let invalid = false;
    track.notes = track.notes.map((note) => {
      if (!noteIds.has(note.id)) return note;
      if (note.locked || isNoteRangeLocked(session, track.id, note)) {
        invalid = true;
        return note;
      }
      transformed += 1;
      const updated = transform(note, track.id);
      if (!hasValidNoteValues(updated)) invalid = true;
      if (isNoteRangeLocked(session, track.id, updated)) invalid = true;
      transformedNotes.add(updated);
      return updated;
    });
    if (invalid) return editFailure(session, "locked");

    const ordered = [...track.notes].sort((a, b) => a.startTick - b.startTick);
    const seenKeys = new Map<string, boolean>();
    for (let index = 0; index < ordered.length; index += 1) {
      const note = ordered[index];
      if (
        note.startTick < 0 ||
        note.durationTicks <= 0 ||
        note.startTick + note.durationTicks > session.lengthTicks
      ) {
        return editFailure(session, "out-of-range");
      }
      if (track.monophonic && index > 0 && overlaps(ordered[index - 1], note))
        return editFailure(session, "overlap");
      if (!track.monophonic && transformedNotes.size > 0) {
        const key = [
          note.startTick,
          note.durationTicks,
          toMidi(note.pitch),
        ].join(":");
        const seenTransformed = seenKeys.get(key);
        const isTransformed = transformedNotes.has(note);
        // 旧会话可能已有重复音符，只拦截涉及本次编辑的冲突。
        if (seenTransformed !== undefined && (isTransformed || seenTransformed))
          return editFailure(session, "duplicate");
        seenKeys.set(key, isTransformed);
      }
    }
    track.notes = ordered;
  }

  if (transformed === 0) return editFailure(session, "empty-selection");
  touchSession(next);
  return editSuccess(next);
}

/** 批量平移：先按时值平移，再按目标调性重拼音高，保持一次编辑一个会话帧。 */
export function moveNotes(
  session: SatbSession,
  noteIds: Set<string>,
  deltaTicks: number,
  deltaMidi: number,
  key?: KeyLike,
): EditResult {
  if (!Number.isInteger(deltaTicks) || !Number.isInteger(deltaMidi))
    return editFailure(session, "invalid-params");
  if (deltaTicks === 0 && deltaMidi === 0)
    return editFailure(session, "empty-selection");
  return transformNotes(session, noteIds, (note) => ({
    ...note,
    startTick: note.startTick + deltaTicks,
    pitch:
      deltaMidi === 0
        ? note.pitch
        : transposeSpelledPitch(note.pitch, deltaMidi, key),
  }));
}

export function deleteNotes(
  session: SatbSession,
  noteIds: Set<string>,
): EditResult {
  const next = cloneSession(session);
  let deleted = 0;

  for (const track of next.tracks) {
    if (track.locked) continue;
    track.notes = track.notes.filter((note) => {
      if (
        !noteIds.has(note.id) ||
        note.locked ||
        isNoteRangeLocked(session, track.id, note)
      )
        return true;
      deleted += 1;
      return false;
    });
  }

  if (deleted === 0) return editFailure(session, "empty-selection");
  touchSession(next);
  return editSuccess(next);
}

export function splitNote(
  session: SatbSession,
  trackId: TrackId,
  noteId: string,
  splitTick: number,
): EditResult {
  const track = getTrack(session, trackId);
  if (!track) return editFailure(session, "not-found");
  const current = track.notes.find((note) => note.id === noteId);
  if (!current) return editFailure(session, "not-found");
  if (!canEditNote(session, trackId, current))
    return editFailure(session, "locked");
  const endTick = current.startTick + current.durationTicks;
  if (splitTick <= current.startTick || splitTick >= endTick)
    return editFailure(session, "out-of-range");

  const left = { ...current, durationTicks: splitTick - current.startTick };
  const right = {
    ...current,
    startTick: splitTick,
    durationTicks: endTick - splitTick,
  };
  if (
    !track.monophonic &&
    track.notes.some(
      (note) =>
        note.id !== noteId &&
        (exactDuplicateOverlap(note, left) ||
          exactDuplicateOverlap(note, right)),
    )
  ) {
    return editFailure(session, "duplicate");
  }

  const next = cloneSession(session);
  const nextTrack = getTrack(next, trackId);
  if (!nextTrack) return editFailure(session, "not-found");
  nextTrack.notes = nextTrack.notes
    .flatMap((note) =>
      note.id === noteId
        ? [
            { ...note, durationTicks: left.durationTicks },
            {
              ...note,
              id: createId("note"),
              startTick: right.startTick,
              durationTicks: right.durationTicks,
            },
          ]
        : note,
    )
    .sort((a, b) => a.startTick - b.startTick);
  touchSession(next);
  return editSuccess(next);
}
