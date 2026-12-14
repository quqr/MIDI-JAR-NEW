import type { AnalysisChord, ProjectSnapshot } from "./types";

/** 指定 tick 处的有效和弦区段。来源：SATB-Master `harmony/analysis.ts` 的 `analysisChordAtTick`。 */
export function analysisChordAtTick(
  analysis: { readonly project: Pick<ProjectSnapshot, "chordTrack"> },
  tick: number,
): AnalysisChord | undefined {
  return analysis.project.chordTrack.regions.find(
    (region) =>
      region.startTick <= tick &&
      region.startTick + region.durationTicks > tick,
  );
}
