import {
  chordStructureQuality,
  harmonySemanticsConfidence,
  primaryHarmonyInterpretation,
  type FunctionalFamily,
} from "../../model/chord";
import type { MetricTimeline } from "../../model/metric";
import type { ChordRegion } from "../../model/session";
import { effectiveFunctionalDesignation } from "../../model/function";
import { measureAt } from "./timelineEvidence";

/**
 * 「这一段和声属于哪个功能家族」与「该处小节有多长」。
 * 来源：SATB-Master `harmony/phrase/analyze.ts` 的 `functionalFamily` /
 * `measureLengthAt`。
 */

export function functionalFamily(
  region: ChordRegion | undefined,
): FunctionalFamily | undefined {
  if (!region?.semantics) return undefined;
  const confidence = harmonySemanticsConfidence(region.semantics);
  const interpretation = primaryHarmonyInterpretation(region.semantics);
  if (
    confidence === "ambiguous" ||
    confidence === "unknown" ||
    Boolean(interpretation.appliedTarget)
  )
    return undefined;
  return effectiveFunctionalDesignation(
    region.semantics,
    chordStructureQuality(region.identity),
  )?.primaryFunction;
}

export function measureLengthAt(timeline: MetricTimeline, tick: number) {
  const measure = measureAt(timeline, tick);
  return measure ? measure.endTick - measure.startTick : timeline.ppq * 4;
}
