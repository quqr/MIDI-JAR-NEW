import { SATB_PPQ } from "@/domain/satb/model/constants";
import type {
  NoteEvent,
  SatbSession,
  Track,
} from "@/domain/satb/model/session";
import { voiceTracks } from "@/domain/satb/model/session";
import type { Rect } from "./geometry";
import { ROW_HEIGHT, durationToWidth, midiToY, tickToX } from "./viewport";

/** 卷帘布局：把会话里的音符换算成画布矩形，供绘制与命中测试共用。 */

export interface NoteLayout {
  note: NoteEvent;
  track: Track;
  midi: number;
  rect: Rect;
}

export interface RollLayout {
  notes: NoteLayout[];
  timelineWidth: number;
  totalHeight: number;
  ppq: number;
  pixelsPerBeat: number;
}

export function noteMidi(note: NoteEvent) {
  const { step, alter, octave } = note.pitch;
  const steps = ["C", "D", "E", "F", "G", "A", "B"];
  const naturals = [0, 2, 4, 5, 7, 9, 11];
  return (octave + 1) * 12 + naturals[steps.indexOf(step)] + alter;
}

export function computeNoteRects(
  session: SatbSession,
  pixelsPerBeat: number,
  ppq: number = SATB_PPQ,
): NoteLayout[] {
  const layouts: NoteLayout[] = [];
  for (const track of voiceTracks(session)) {
    for (const note of track.notes) {
      const midi = noteMidi(note);
      layouts.push({
        note,
        track,
        midi,
        rect: {
          x: tickToX(note.startTick, ppq, pixelsPerBeat),
          y: midiToY(midi) - ROW_HEIGHT + 3,
          width: durationToWidth(note.durationTicks, ppq, pixelsPerBeat, 2),
          height: ROW_HEIGHT - 6,
        },
      });
    }
  }
  return layouts;
}

export function isVoiceNoteLocked(
  session: SatbSession,
  trackId: string,
  note: NoteEvent,
) {
  const track = session.tracks.find((item) => item.id === trackId);
  if (!track || track.kind !== "voice") return false;
  return session.editableRanges.some(
    (range) =>
      range.editable === false &&
      range.voiceIds.includes(track.voice) &&
      note.startTick < range.toTick &&
      note.startTick + note.durationTicks > range.fromTick,
  );
}
