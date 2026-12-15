import { toMidi, type SpelledPitch } from "../model/pitch";
import type { NoteEvent, SatbSession } from "../model/session";
import { getTrack } from "../model/session";
import type { TrackId, VoiceId } from "../model/ids";

/** 音符区间重叠与锁定判断。来源：SATB-Master `src/domain/editing.ts`。 */

export type NoteRange = Pick<NoteEvent, "startTick" | "durationTicks">;

export function overlaps(a: NoteRange, b: NoteRange) {
  return (
    a.startTick < b.startTick + b.durationTicks &&
    b.startTick < a.startTick + a.durationTicks
  );
}

export function exactDuplicateOverlap(a: NoteEvent, b: NoteEvent) {
  return (
    a.startTick === b.startTick &&
    a.durationTicks === b.durationTicks &&
    toMidi(a.pitch) === toMidi(b.pitch)
  );
}

function isInteger(value: unknown, minimum: number, maximum: number) {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= minimum &&
    value <= maximum
  );
}

export function hasValidNoteValues(
  note: Pick<NoteEvent, "startTick" | "durationTicks" | "pitch" | "velocity">,
) {
  return (
    Number.isInteger(note.startTick) &&
    note.startTick >= 0 &&
    Number.isInteger(note.durationTicks) &&
    note.durationTicks > 0 &&
    isInteger(toMidi(note.pitch as SpelledPitch), 0, 127) &&
    isInteger(note.velocity, 1, 127)
  );
}

export function isVoiceRangeLocked(
  session: SatbSession,
  voiceId: VoiceId,
  note: NoteRange,
) {
  return session.editableRanges.some(
    (range) =>
      range.editable === false &&
      range.voiceIds.includes(voiceId) &&
      note.startTick < range.toTick &&
      note.startTick + note.durationTicks > range.fromTick,
  );
}

export function isNoteRangeLocked(
  session: SatbSession,
  trackId: TrackId,
  note: NoteRange,
) {
  const track = getTrack(session, trackId);
  return (
    track?.kind === "voice" && isVoiceRangeLocked(session, track.voice, note)
  );
}

export function canEditNote(
  session: SatbSession,
  trackId: TrackId,
  note?: NoteEvent,
) {
  const track = getTrack(session, trackId);
  if (!track || track.locked) return false;
  if (note?.locked) return false;
  return note ? !isNoteRangeLocked(session, trackId, note) : true;
}

export function noteEndTick(note: NoteRange) {
  return note.startTick + note.durationTicks;
}
