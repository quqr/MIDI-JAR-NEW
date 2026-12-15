import type {
  AnalysisChord,
  AnalysisSlice,
  HarmonySpan,
  ProjectSnapshot,
} from "../analysis/types";
import { resolvedTonalInterpretation } from "./localTonality";

/**
 * 和声区段（Span）的定位与裁剪工具。
 * 来源：SATB-Master `harmony/facts/span.ts`。
 *
 * 源实现用 `Pick<HarmonyAnalysis, …>` 取参数；`HarmonyAnalysis` 聚合类型尚未移植
 * （它挂着终止式、连接评估等未移植子类型），这里改用**结构等价且更宽松**的入参：
 * 只要对象上带 `chordById` / `project.keyEvents` 就能用。等聚合类型落地后，
 * 这些签名可以原样收紧为 `Pick<HarmonyAnalysis, …>`，调用点不需要改。
 */

interface ChordLookup {
  readonly chordById: ReadonlyMap<string, AnalysisChord>;
}

interface ProjectLookup {
  readonly project: Pick<ProjectSnapshot, "keyEvents">;
}

export function representativeChordAtSpan(
  analysis: ChordLookup,
  span: HarmonySpan,
) {
  return span.regionIds.map((id) => analysis.chordById.get(id)).find(Boolean);
}

export function writtenKeyAtTick(analysis: ProjectLookup, tick: number) {
  const events = analysis.project.keyEvents;
  const earlier = events.filter((event) => event.tick <= tick);
  return earlier[earlier.length - 1] ?? events[0];
}

/** 读原始切片；按乐句裁剪是调用方的事。 */
export function spanEndpointSlice(
  slices: readonly AnalysisSlice[] | undefined,
  span: HarmonySpan,
  side: "first" | "last",
): AnalysisSlice | undefined {
  const index =
    side === "first"
      ? span.sliceIndices[0]
      : span.sliceIndices[span.sliceIndices.length - 1];
  return index === undefined ? undefined : slices?.[index];
}

export function isCadential64Span(span: HarmonySpan) {
  const semantics = span.semantics;
  const interpretation = semantics
    ? resolvedTonalInterpretation(semantics).interpretation
    : undefined;
  return (
    interpretation?.designation?.kind === "cadential64" ||
    semantics?.cadenceRole === "cadential64"
  );
}

export function sliceWithinSpan(
  slice: AnalysisSlice,
  span: HarmonySpan,
): AnalysisSlice {
  const tick = Math.max(slice.tick, span.fromTick);
  const endTick = Math.min(slice.endTick, span.toTick);
  if (tick === slice.tick && endTick === slice.endTick) return slice;
  return {
    ...slice,
    tick,
    endTick,
    attackVoiceIds: tick === slice.tick ? slice.attackVoiceIds : [],
    continuity: tick === slice.tick ? slice.continuity : "continuous",
  };
}

/** 保留原 span ID 以便导航，只暴露落在终止式之内的部分。 */
export function clipHarmonySpan(
  span: HarmonySpan,
  slices: readonly AnalysisSlice[],
  start: number,
  end: number,
): HarmonySpan | undefined {
  const fromTick = Math.max(start, span.fromTick);
  const toTick = Math.min(end, span.toTick);
  if (fromTick >= toTick) return undefined;
  if (fromTick === span.fromTick && toTick === span.toTick) return span;
  const part = span.sliceIndices
    .map((index) => slices[index])
    .filter((slice) => slice.tick < toTick && fromTick < slice.endTick);
  if (
    !part.length ||
    part[0].tick > fromTick ||
    part[part.length - 1].endTick < toTick
  )
    return undefined;
  return {
    ...span,
    fromTick,
    toTick,
    sliceIndices: part.map((slice) => slice.index),
    regionIds: [
      ...new Set(
        part.flatMap((slice) => (slice.chord ? [slice.chord.id] : [])),
      ),
    ],
  };
}
