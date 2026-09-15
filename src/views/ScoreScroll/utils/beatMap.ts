import type { ScoreNoteInfo, ScoreSystemInfo } from "../types";
export interface TempoSegment {
  startBeat: number;
  startTime: number;
  bpm: number;
}
export const DEFAULT_BPM = 120;
export function buildTempoMap(
  tempos: { ticks: number; bpm: number; time: number }[],
  ppq: number,
): TempoSegment[] {
  if (tempos.length === 0) {
    return [{ startBeat: 0, startTime: 0, bpm: DEFAULT_BPM }];
  }
  return tempos.map((t) => ({
    startBeat: ppq > 0 ? t.ticks / ppq : 0,
    startTime: t.time,
    bpm: t.bpm > 0 ? t.bpm : DEFAULT_BPM,
  }));
}
export function buildTempoMapFromMeasures(
  measures: { startBeat: number; bpm: number }[],
  defaultBpm = DEFAULT_BPM,
): TempoSegment[] {
  if (measures.length === 0) {
    return [{ startBeat: 0, startTime: 0, bpm: defaultBpm }];
  }
  const byBeat = new Map<number, number>();
  for (const m of measures) {
    byBeat.set(m.startBeat, m.bpm);
  }
  const sorted = [...byBeat.entries()].sort((a, b) => a[0] - b[0]);
  const segments: TempoSegment[] = [];
  for (const [startBeat, bpmRaw] of sorted) {
    const prev = segments[segments.length - 1];
    const bpm = bpmRaw > 0 ? bpmRaw : prev ? prev.bpm : defaultBpm;
    const startTime =
      prev === undefined
        ? 0
        : prev.startTime + ((startBeat - prev.startBeat) * 60) / prev.bpm;
    if (prev && Math.abs(prev.bpm - bpm) < 1e-9) continue;
    segments.push({ startBeat, startTime, bpm });
  }
  return segments;
}
function findSegmentIndex(
  segments: TempoSegment[],
  value: number,
  field: "startBeat" | "startTime",
): number {
  let idx = 0;
  for (let i = 0; i < segments.length; i++) {
    if (segments[i][field] <= value) {
      idx = i;
    } else {
      break;
    }
  }
  return idx;
}
export function secondsToBeat(
  segments: TempoSegment[],
  seconds: number,
): number {
  if (segments.length === 0) return 0;
  const s = Math.max(0, seconds);
  const idx = findSegmentIndex(segments, s, "startTime");
  const seg = segments[idx];
  return seg.startBeat + ((s - seg.startTime) * seg.bpm) / 60;
}
export function beatToSeconds(segments: TempoSegment[], beat: number): number {
  if (segments.length === 0) return 0;
  const b = Math.max(0, beat);
  const idx = findSegmentIndex(segments, b, "startBeat");
  const seg = segments[idx];
  return seg.startTime + ((b - seg.startBeat) * 60) / seg.bpm;
}
export function findCurrentSystem(
  systems: ScoreSystemInfo[],
  beat: number,
): ScoreSystemInfo | null {
  let current: ScoreSystemInfo | null = null;
  for (const sys of systems) {
    if (sys.startBeat <= beat) {
      current = sys;
    } else {
      break;
    }
  }
  return current ?? (systems.length > 0 ? systems[0] : null);
}
export function systemYAtBeat(
  systems: ScoreSystemInfo[],
  beat: number,
): number | null {
  if (systems.length === 0) return null;
  if (beat <= systems[0].startBeat) return systems[0].topY;
  for (let i = 0; i < systems.length - 1; i++) {
    const cur = systems[i];
    const next = systems[i + 1];
    if (beat < next.startBeat) {
      const span = next.startBeat - cur.startBeat;
      if (span <= 0) return cur.topY;
      const t = (beat - cur.startBeat) / span;
      return cur.topY + (next.topY - cur.topY) * t;
    }
  }
  const last = systems[systems.length - 1];
  const span = last.endBeat - last.startBeat;
  if (span <= 0 || beat >= last.endBeat) return last.topY;
  const t = (beat - last.startBeat) / span;
  return last.topY + (last.bottomY - last.topY) * t;
}
export function findCurrentMeasureIndex(
  measureStarts: { index: number; startBeat: number }[],
  beat: number,
): number {
  let current = -1;
  for (const m of measureStarts) {
    if (m.startBeat <= beat) {
      current = m.index;
    } else {
      break;
    }
  }
  return current;
}
export interface BeatXPoint {
  beat: number;
  x: number;
}
export function buildBeatXMap(
  notes: ScoreNoteInfo[],
  measures?: { startBeat: number; x?: number }[],
): BeatXPoint[] {
  if (measures && measures.length > 0) {
    const anchored = measures
      .filter((m) => m.x != null && Number.isFinite(m.x))
      .map((m) => ({ beat: m.startBeat, x: m.x as number }))
      .sort((a, b) => a.beat - b.beat);
    const points: BeatXPoint[] = [];
    for (const p of anchored) {
      const last = points[points.length - 1];
      if (last && (p.beat <= last.beat || p.x < last.x)) continue;
      points.push(p);
    }
    if (points.length >= 2) return points;
  }
  if (notes.length === 0) return [];
  const sorted = [...notes].sort((a, b) => a.beat - b.beat || a.x - b.x);
  const points: BeatXPoint[] = [];
  let lastBeat = -Infinity;
  for (const n of sorted) {
    const cx = n.x + n.width / 2;
    if (n.beat === lastBeat) {
      const tail = points[points.length - 1];
      if (cx < tail.x) tail.x = cx;
      continue;
    }
    points.push({ beat: n.beat, x: cx });
    lastBeat = n.beat;
  }
  return points;
}
export function xAtBeat(map: BeatXPoint[], beat: number): number {
  if (map.length === 0) return 0;
  if (beat <= map[0].beat) return map[0].x;
  for (let i = 0; i < map.length - 1; i++) {
    const cur = map[i];
    const next = map[i + 1];
    if (beat < next.beat) {
      const span = next.beat - cur.beat;
      if (span <= 0) return cur.x;
      const t = (beat - cur.beat) / span;
      return cur.x + (next.x - cur.x) * t;
    }
  }
  const last = map[map.length - 1];
  const prev = map.length >= 2 ? map[map.length - 2] : null;
  const slope =
    prev && last.beat > prev.beat
      ? (last.x - prev.x) / (last.beat - prev.beat)
      : 0;
  return last.x + (beat - last.beat) * slope;
}
