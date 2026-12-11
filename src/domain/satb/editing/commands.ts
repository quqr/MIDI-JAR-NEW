import type { MeterDenominator } from "../model/constants";
import type { KeyMode, SpelledPitchClass } from "../model/pitch";
import type { ChordRegion, NoteEvent, SatbSession } from "../model/session";
import type { VoiceId } from "../model/ids";
import {
  addNote,
  deleteNotes,
  moveNotes,
  splitNote,
  updateNote,
  type NotePatch,
} from "./notes";
import {
  addChordRegion,
  deleteChordRegions,
  setChordTrackState,
  splitChordRegion,
  updateChordRegion,
  type ChordRegionPatch,
} from "./chords";
import { addPhraseBoundary, deletePhraseBoundary } from "./phrases";
import {
  removeTimelineEvent,
  setKey,
  setLoop,
  setMeter,
  setSessionLength,
  setTempo,
} from "./timeline";
import {
  addAuxiliaryTrack,
  deleteAuxiliaryTrack,
  updateTrack,
  type AddAuxiliaryTrackOptions,
  type TrackPatch,
} from "./tracks";
import {
  removeEditableRange,
  setDiagnosticIgnored,
  setStrictFourPartTexture,
  setVoiceRange,
  upsertEditableRange,
  type EditableRangeInput,
} from "./ranges";
import type { EditResult } from "./result";
import { keyAtTick } from "../model/time";

/**
 * 会话编辑命令的单一入口。
 * UI 只负责构造命令，领域层负责校验与生成新的不可变会话帧。
 */

export type SessionCommand =
  | { type: "note.add"; trackId: string; note: NoteEvent }
  | { type: "note.update"; trackId: string; noteId: string; patch: NotePatch }
  | { type: "note.delete"; noteIds: string[] }
  | { type: "note.split"; trackId: string; noteId: string; splitTick: number }
  | {
      type: "note.move";
      noteIds: string[];
      deltaTicks: number;
      deltaMidi: number;
    }
  | { type: "track.addAuxiliary"; options?: AddAuxiliaryTrackOptions }
  | { type: "track.update"; trackId: string; patch: TrackPatch }
  | { type: "track.delete"; trackId: string }
  | { type: "chord.add"; region: ChordRegion }
  | { type: "chord.update"; chordId: string; patch: ChordRegionPatch }
  | { type: "chord.delete"; chordIds: string[] }
  | { type: "chord.split"; chordId: string; splitTick: number }
  | { type: "chord.track"; patch: Parameters<typeof setChordTrackState>[1] }
  | { type: "phrase.add"; tick: number }
  | { type: "phrase.delete"; boundaryId: string }
  | { type: "timeline.tempo"; tick: number; bpm: number }
  | {
      type: "timeline.meter";
      tick: number;
      numerator: number;
      denominator: MeterDenominator;
    }
  | {
      type: "timeline.key";
      tick: number;
      tonic: SpelledPitchClass;
      mode: KeyMode;
    }
  | { type: "timeline.length"; lengthTicks: number }
  | {
      type: "timeline.loop";
      loop: { enabled: boolean; startTick: number; endTick: number };
    }
  | {
      type: "timeline.remove";
      kind: "tempo" | "meter" | "key";
      eventId: string;
    }
  | { type: "range.upsert"; range: EditableRangeInput }
  | { type: "range.remove"; rangeId: string }
  | { type: "range.voice"; voiceId: VoiceId; minMidi: number; maxMidi: number }
  | { type: "range.strictTexture"; strict: boolean }
  | { type: "diagnostic.ignore"; diagnosticId: string; ignored: boolean };

export function applyCommand(
  session: SatbSession,
  command: SessionCommand,
): EditResult {
  switch (command.type) {
    case "note.add":
      return addNote(session, command.trackId, command.note);
    case "note.update":
      return updateNote(
        session,
        command.trackId,
        command.noteId,
        command.patch,
      );
    case "note.delete":
      return deleteNotes(session, new Set(command.noteIds));
    case "note.split":
      return splitNote(
        session,
        command.trackId,
        command.noteId,
        command.splitTick,
      );
    case "note.move": {
      const ids = new Set(command.noteIds);
      const earliest = Math.min(
        ...session.tracks.flatMap((track) =>
          track.notes
            .filter((note) => ids.has(note.id))
            .map((note) => note.startTick),
        ),
      );
      const anchor = Number.isFinite(earliest) ? earliest : 0;
      return moveNotes(
        session,
        ids,
        command.deltaTicks,
        command.deltaMidi,
        keyAtTick(session.keyEvents, anchor),
      );
    }
    case "track.addAuxiliary": {
      const result = addAuxiliaryTrack(session, command.options);
      return result.ok
        ? { ok: true, session: result.session }
        : { ok: false, session: result.session, error: result.error };
    }
    case "track.update":
      return updateTrack(session, command.trackId, command.patch);
    case "track.delete":
      return deleteAuxiliaryTrack(session, command.trackId);
    case "chord.add":
      return addChordRegion(session, command.region);
    case "chord.update":
      return updateChordRegion(session, command.chordId, command.patch);
    case "chord.delete":
      return deleteChordRegions(session, new Set(command.chordIds));
    case "chord.split":
      return splitChordRegion(session, command.chordId, command.splitTick);
    case "chord.track":
      return setChordTrackState(session, command.patch);
    case "phrase.add":
      return addPhraseBoundary(session, command.tick);
    case "phrase.delete":
      return deletePhraseBoundary(session, command.boundaryId);
    case "timeline.tempo":
      return setTempo(session, command.tick, command.bpm);
    case "timeline.meter":
      return setMeter(
        session,
        command.tick,
        command.numerator,
        command.denominator,
      );
    case "timeline.key":
      return setKey(session, command.tick, command.tonic, command.mode);
    case "timeline.length":
      return setSessionLength(session, command.lengthTicks);
    case "timeline.loop":
      return setLoop(session, command.loop);
    case "timeline.remove":
      return removeTimelineEvent(session, command.kind, command.eventId);
    case "range.upsert":
      return upsertEditableRange(session, command.range);
    case "range.remove":
      return removeEditableRange(session, command.rangeId);
    case "range.voice":
      return setVoiceRange(
        session,
        command.voiceId,
        command.minMidi,
        command.maxMidi,
      );
    case "range.strictTexture":
      return setStrictFourPartTexture(session, command.strict);
    case "diagnostic.ignore":
      return setDiagnosticIgnored(
        session,
        command.diagnosticId,
        command.ignored,
      );
    default: {
      const exhaustive: never = command;
      return exhaustive;
    }
  }
}
