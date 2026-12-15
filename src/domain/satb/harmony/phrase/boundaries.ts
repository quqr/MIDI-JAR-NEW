import { isCurrentPhraseBoundary } from "./fingerprint";
import { confidenceRank } from "./policy";
import type {
  PhraseAnalysisInput,
  PhraseAnalysisOptions,
  PhraseBoundary,
  PhraseEvidence,
  PhraseSegment,
} from "./types";

/**
 * 结构边界归一与乐句段构建。
 * 来源：SATB-Master `harmony/phrase/analyze.ts` 的 `normalizeBoundaries` /
 * `boundaryEvidence` / `buildSegments`。
 */

function boundaryId(tick: number) {
  return "phrase-boundary-" + tick;
}

function endpointBoundary(tick: number): PhraseBoundary {
  return {
    id: boundaryId(tick),
    tick,
    source: "inferred",
    confidence: "certain",
  };
}

export function normalizeBoundaries(
  project: PhraseAnalysisInput,
  options: PhraseAnalysisOptions = {},
): PhraseBoundary[] {
  const supplied = (project.structure?.phraseBoundaries ?? []).filter(
    (boundary) =>
      (!options.replaceInferredBoundaries ||
        boundary.source === "manual" ||
        boundary.locked) &&
      isCurrentPhraseBoundary(project, boundary),
  );
  const byTick = new Map<number, PhraseBoundary>();
  for (const boundary of supplied) {
    if (!Number.isInteger(boundary.tick)) continue;
    const tick = Math.max(0, Math.min(project.lengthTicks, boundary.tick));
    if (tick === 0 || tick === project.lengthTicks) continue;
    const previous = byTick.get(tick);
    const fixed = (item: PhraseBoundary) =>
      Number(item.source === "manual") * 2 + Number(Boolean(item.locked));
    if (
      !previous ||
      fixed(boundary) > fixed(previous) ||
      (fixed(boundary) === fixed(previous) &&
        confidenceRank[boundary.confidence] >
          confidenceRank[previous.confidence])
    )
      byTick.set(tick, { ...boundary, tick });
  }
  return [
    endpointBoundary(0),
    ...[...byTick.values()].sort((left, right) => left.tick - right.tick),
    endpointBoundary(project.lengthTicks),
  ];
}

function boundaryEvidence(
  boundary: PhraseBoundary,
  projectLength: number,
): PhraseEvidence[] {
  if (boundary.tick === 0)
    return [{ code: "project-start", value: "工程起点" }];
  if (boundary.tick === projectLength)
    return [{ code: "project-end", value: "工程终点" }];
  if (boundary.source === "manual")
    return [
      {
        code: "manual-boundary",
        value: "用户确认的乐句边界",
        refs: [boundary.id],
      },
    ];
  return [
    {
      code: "regular-template-boundary",
      value: "自动推导的乐句边界",
      refs: [boundary.id],
    },
  ];
}

export function buildSegments(
  boundaries: readonly PhraseBoundary[],
  projectLength: number,
): PhraseSegment[] {
  return boundaries.slice(0, -1).flatMap((startBoundary, index) => {
    const endBoundary = boundaries[index + 1];
    if (endBoundary.tick <= startBoundary.tick) return [];
    const sources = new Set([startBoundary.source, endBoundary.source]);
    const source: PhraseSegment["source"] =
      sources.size === 1 ? [...sources][0] : "mixed";
    const confidence =
      confidenceRank[startBoundary.confidence] <=
      confidenceRank[endBoundary.confidence]
        ? startBoundary.confidence
        : endBoundary.confidence;
    return [
      {
        id: "phrase-" + startBoundary.tick + "-" + endBoundary.tick,
        fromTick: startBoundary.tick,
        toTick: endBoundary.tick,
        startBoundary,
        endBoundary,
        source,
        confidence,
        evidence: [
          ...boundaryEvidence(startBoundary, projectLength),
          ...boundaryEvidence(endBoundary, projectLength),
        ],
      },
    ];
  });
}
