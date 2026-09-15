import {
  secondsToBeat,
  type TempoSegment,
} from "@/views/ScoreScroll/utils/beatMap";
import type { Score3dNote, TrackInfo } from "../types";
export interface MapperTrackInput {
  channel: number;
  notes: {
    midi: number;
    velocity: number;
    time: number;
    duration: number;
  }[];
}
export interface MapperOptions {
  groupBy: "track" | "channel";
  tempoMap: TempoSegment[];
}
export interface MapperResult {
  notes: Score3dNote[];
  tracks: TrackInfo[];
  duration: number;
}
function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}
function resolveGroupMap(
  tracks: MapperTrackInput[],
  groupBy: "track" | "channel",
): Map<number, number> {
  const groupMap = new Map<number, number>();
  if (groupBy === "track") {
    let next = 0;
    tracks.forEach((track, index) => {
      if (track.notes.length === 0) return;
      groupMap.set(index, next);
      next += 1;
    });
    return groupMap;
  }
  const channels = [...new Set(tracks.map((t) => t.channel))].sort(
    (a, b) => a - b,
  );
  const channelToIndex = new Map(channels.map((ch, idx) => [ch, idx]));
  tracks.forEach((track, index) => {
    if (track.notes.length === 0) return;
    const group = channelToIndex.get(track.channel);
    if (group !== undefined) groupMap.set(index, group);
  });
  return groupMap;
}
export function toScore3dNotes(
  tracks: MapperTrackInput[],
  options: MapperOptions,
): MapperResult {
  const { groupBy, tempoMap } = options;
  const groupMap = resolveGroupMap(tracks, groupBy);
  const notes: Score3dNote[] = [];
  for (const [trackIndex, group] of groupMap) {
    const track = tracks[trackIndex];
    for (const note of track.notes) {
      const timeOn = Math.max(0, note.time);
      notes.push({
        midi: note.midi,
        velocity: clamp01(note.velocity),
        timeOn,
        timeOff: Math.max(timeOn, timeOn + note.duration),
        beatOn: secondsToBeat(tempoMap, timeOn),
        trackIndex: group,
      });
    }
  }
  notes.sort((a, b) => a.timeOn - b.timeOn || a.midi - b.midi);
  const trackInfos: TrackInfo[] = [...new Set(groupMap.values())]
    .map((group) => {
      const groupNotes = notes.filter((n) => n.trackIndex === group);
      const midis = groupNotes.map((n) => n.midi);
      return {
        trackIndex: group,
        noteCount: groupNotes.length,
        minMidi: Math.min(...midis),
        maxMidi: Math.max(...midis),
      };
    })
    .filter((info) => info.noteCount > 0)
    .sort((a, b) => a.trackIndex - b.trackIndex);
  const duration = notes.reduce((max, n) => Math.max(max, n.timeOff), 0);
  return { notes, tracks: trackInfos, duration };
}
export function extractTrackInfo(
  tracks: MapperTrackInput[],
  groupBy: "track" | "channel",
): TrackInfo[] {
  return toScore3dNotes(tracks, {
    groupBy,
    tempoMap: [{ startBeat: 0, startTime: 0, bpm: 120 }],
  }).tracks;
}
