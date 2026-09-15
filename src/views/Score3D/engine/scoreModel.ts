import type { ScoreNoteInfo } from "@/views/ScoreScroll/types";
import {
  beatToSeconds,
  buildTempoMapFromMeasures,
  type TempoSegment,
} from "@/views/ScoreScroll/utils/beatMap";
import { DEFAULT_VELOCITY } from "../constants";
import type { Score3dNote, Score3dTimeRange } from "../types";
export function buildScoreTempoMap(
  tempoMarks: readonly { beat: number; bpm: number }[],
  defaultBpm = 0,
): TempoSegment[] {
  return buildTempoMapFromMeasures(
    tempoMarks.map((m) => ({ startBeat: m.beat, bpm: m.bpm })),
    defaultBpm > 0 ? defaultBpm : 120,
  );
}
export function toScore3dNotesFromScore(
  notes: readonly ScoreNoteInfo[],
  tempoMap: readonly TempoSegment[],
): Score3dNote[] {
  const trackOf = buildStaffToTrackMap(notes);
  const out: Score3dNote[] = [];
  for (const n of notes) {
    const beatOff = n.beat + Math.max(0, n.durationBeats);
    out.push({
      midi: n.midi,
      velocity: DEFAULT_VELOCITY,
      timeOn: beatToSeconds(tempoMap as TempoSegment[], n.beat),
      timeOff: beatToSeconds(tempoMap as TempoSegment[], beatOff),
      beatOn: n.beat,
      trackIndex: trackOf.get(n.staffIndex ?? 0) ?? 0,
    });
  }
  out.sort((a, b) => a.timeOn - b.timeOn || a.midi - b.midi);
  return out;
}
function buildStaffToTrackMap(
  notes: readonly ScoreNoteInfo[],
): Map<number, number> {
  const staffs = [...new Set(notes.map((n) => n.staffIndex ?? 0))].sort(
    (a, b) => a - b,
  );
  return new Map(staffs.map((staff, index) => [staff, index]));
}
export function computeTimeRange(
  notes: readonly Score3dNote[],
): Score3dTimeRange {
  let end = 0;
  for (const n of notes) {
    if (n.timeOff > end) end = n.timeOff;
  }
  return { start: 0, end };
}
