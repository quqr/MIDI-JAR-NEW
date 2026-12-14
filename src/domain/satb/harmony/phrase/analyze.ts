import { SATB_PPQ } from "../../model/constants";
import { buildMetricTimeline } from "../../model/metric";
import { buildSegments, normalizeBoundaries } from "./boundaries";
import { eventCandidates } from "./eventCandidates";
import { phraseInferenceFingerprint } from "./fingerprint";
import { candidateAtRatio, selectTemplate } from "./ratioCandidates";
import { effectiveRange, regionsOf } from "./projectScan";
import { phraseTemplate, selectEventDivisions } from "./segmentation";
import type {
  PhraseAnalysis,
  PhraseAnalysisInput,
  PhraseAnalysisOptions,
  PhraseBoundary,
  PhraseBoundaryCandidate,
  PhraseEventRejection,
  PhraseSegment,
  PhraseStructureTemplate,
} from "./types";

/**
 * 乐句分析入口。来源：SATB-Master `harmony/phrase/analyze.ts` 的
 * `inferStructure` / `analyzePhrases` / `inferPhrases` / `phraseAtTick`。
 */

function inferStructure(
  project: PhraseAnalysisInput,
  anchors: readonly number[],
  rejections?: PhraseEventRejection[],
) {
  if (!project.ppq || !project.meterEvents?.length)
    return { candidates: [], template: phraseTemplate([]) };
  const timeline = buildMetricTimeline(
    { meterEvents: project.meterEvents, lengthTicks: project.lengthTicks },
    project.ppq ?? SATB_PPQ,
  );
  const candidates = (["half", "third", "two-thirds"] as const)
    .map((ratio) => candidateAtRatio(project, timeline, ratio))
    .filter((candidate): candidate is PhraseBoundaryCandidate =>
      Boolean(candidate),
    );
  const regular = selectTemplate(project, timeline, candidates);
  const regions = regionsOf(project);
  if (regions.length === 0) return { candidates, template: regular };
  const range = effectiveRange(project);
  const scored = eventCandidates(
    project,
    timeline,
    regions,
    range,
    regular.boundaries,
    rejections,
  );
  return {
    candidates: scored,
    template: selectEventDivisions(timeline, range, anchors, scored),
  };
}

function inferredBoundaryFromCandidate(
  candidate: PhraseBoundaryCandidate,
  inferenceFingerprint: string,
): PhraseBoundary {
  return {
    id: "phrase-boundary-" + candidate.tick,
    tick: candidate.tick,
    source: "inferred",
    confidence: candidate.confidence,
    inferenceFingerprint,
    stale: false,
  };
}

export function analyzePhrases(
  project: PhraseAnalysisInput,
  options: PhraseAnalysisOptions = {},
): PhraseAnalysis {
  const boundaries = normalizeBoundaries(project, options);
  const rejections: PhraseEventRejection[] | undefined =
    options.includeEventRejections ? [] : undefined;
  const generated =
    (options.generateCandidates ?? true)
      ? inferStructure(
          project,
          boundaries
            .filter(
              (boundary) =>
                boundary.source === "manual" ||
                boundary.locked ||
                boundary.tick === 0 ||
                boundary.tick === project.lengthTicks,
            )
            .map((boundary) => boundary.tick),
          rejections,
        )
      : {
          candidates: [] as PhraseBoundaryCandidate[],
          template: {
            kind: "single",
            boundaries: [],
          } as PhraseStructureTemplate,
        };
  const knownTicks = new Set(boundaries.map((boundary) => boundary.tick));
  const candidates = generated.candidates.filter(
    (candidate) => !knownTicks.has(candidate.tick),
  );
  const selected = options.includeInferredBoundaries
    ? generated.template.boundaries.filter(
        (candidate) => !knownTicks.has(candidate.tick),
      )
    : [];
  const inferred = selected.map((candidate) => {
    const usesReprise = candidate.evidence.some(
      (item) =>
        item.code === "soprano-opening-reprise" ||
        item.code === "periodic-opening-return" ||
        item.code === "articulated-release",
    );
    return inferredBoundaryFromCandidate(
      candidate,
      phraseInferenceFingerprint(project, usesReprise),
    );
  });
  const merged = inferred.length
    ? normalizeBoundaries(
        {
          ...project,
          structure: { phraseBoundaries: [...boundaries, ...inferred] },
        },
        { replaceInferredBoundaries: false },
      )
    : boundaries;
  return {
    ...(rejections && { eventRejections: Object.freeze(rejections) }),
    boundaries: Object.freeze(merged),
    candidates: Object.freeze(candidates),
    segments: Object.freeze(buildSegments(merged, project.lengthTicks)),
    template: generated.template,
  };
}

export function inferPhrases(project: PhraseAnalysisInput): PhraseAnalysis {
  return analyzePhrases(project, {
    generateCandidates: true,
    includeInferredBoundaries: true,
    replaceInferredBoundaries: true,
  });
}

export function phraseAtTick(segments: readonly PhraseSegment[], tick: number) {
  return segments.find(
    (segment) => segment.fromTick <= tick && tick < segment.toTick,
  );
}
