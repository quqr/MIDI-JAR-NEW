import type { MetricTimeline } from "../../model/metric";
import type { PhraseAnalysisInput } from "./types";

/**
 * 从分析输入里做“整曲扫描”：有效区间、候选时间点、跨点持续与最近起音。
 * 来源：SATB-Master `harmony/phrase/analyze.ts` 的 `regionsOf` / `effectiveRange` /
 * `eventTicks` / `hasSoundAcross` / `nextAttackAfter` / `longestEndingDuration`。
 */

export function regionsOf(project: PhraseAnalysisInput) {
  return [...(project.chordRegions ?? project.chordTrack?.regions ?? [])].sort(
    (left, right) => left.startTick - right.startTick,
  );
}

export function effectiveRange(project: PhraseAnalysisInput) {
  const starts: number[] = [];
  const ends: number[] = [];
  project.satbTracks?.forEach((track) =>
    track.notes.forEach((note) => {
      starts.push(note.startTick);
      ends.push(note.startTick + note.durationTicks);
    }),
  );
  regionsOf(project).forEach((region) => {
    starts.push(region.startTick);
    ends.push(region.startTick + region.durationTicks);
  });
  if (starts.length === 0)
    return { startTick: 0, endTick: project.lengthTicks };
  return {
    startTick: Math.max(0, Math.min(...starts)),
    endTick: Math.min(project.lengthTicks, Math.max(...ends)),
  };
}

export type EffectiveRange = ReturnType<typeof effectiveRange>;

export function eventTicks(
  project: PhraseAnalysisInput,
  timeline: MetricTimeline,
) {
  const ticks = new Set<number>();
  timeline.measures.forEach((measure) => {
    ticks.add(measure.startTick);
    ticks.add(measure.endTick);
    measure.beatTicks.forEach((tick) => ticks.add(tick));
  });
  project.satbTracks?.forEach((track) =>
    track.notes.forEach((note) => {
      ticks.add(note.startTick);
      ticks.add(note.startTick + note.durationTicks);
    }),
  );
  regionsOf(project).forEach((region) => {
    ticks.add(region.startTick);
    ticks.add(region.startTick + region.durationTicks);
  });
  return [...ticks].filter(
    (tick) => Number.isInteger(tick) && tick > 0 && tick < project.lengthTicks,
  );
}

export function hasSoundAcross(project: PhraseAnalysisInput, tick: number) {
  return (
    project.satbTracks?.some((track) =>
      track.notes.some(
        (note) =>
          note.startTick < tick && note.startTick + note.durationTicks > tick,
      ),
    ) ?? false
  );
}

export function nextAttackAfter(project: PhraseAnalysisInput, tick: number) {
  const attacks =
    project.satbTracks?.flatMap((track) =>
      track.notes
        .filter((note) => note.startTick >= tick)
        .map((note) => note.startTick),
    ) ?? [];
  return attacks.length ? Math.min(...attacks) : undefined;
}

export function longestEndingDuration(
  project: PhraseAnalysisInput,
  tick: number,
) {
  return Math.max(
    0,
    ...(project.satbTracks?.flatMap((track) =>
      track.notes
        .filter((note) => note.startTick + note.durationTicks === tick)
        .map((note) => note.durationTicks),
    ) ?? []),
  );
}
