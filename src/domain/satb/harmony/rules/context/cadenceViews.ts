import {
  matchingObservedCadence,
  observedCadenceLandingTick,
} from "../../cadence/model";
import type { HarmonyAnalysis } from "../../analysis/types";
import type { CadenceView } from "./views";
import { firstIndex, type SpanViewIndex } from "./spanViews";
import type { SpanView } from "./views";

/**
 * 终止式视图：把「候选」与「人工标注」合并成规则可查询的同一层。
 * 来源：SATB-master `harmony/rules/context/indexes.ts` 的终止式段落。
 *
 * 合并规则：
 * - 人工标注优先，候选只在标注未覆盖的区间补位；
 * - 抵达点（`landingSpan`）默认取区段末尾，只有候选证明了延长才上移；
 * - 过期（`stale`）标注不参与 `cadenceAt`，但仍保留在 `cadenceViews` 里，
 *   便于设置面板解释「为什么这条标注不再生效」。
 */

export interface CadenceViewIndex {
  readonly cadenceViews: readonly CadenceView[];
  readonly cadenceViewById: ReadonlyMap<string, CadenceView>;
  readonly annotationViews: readonly CadenceView[];
  cadenceAt(tick: number): CadenceView | undefined;
}

export function buildCadenceViewIndex(
  analysis: HarmonyAnalysis,
  spans: SpanViewIndex,
): CadenceViewIndex {
  const phraseById = new Map(
    analysis.phraseSegments.map((phrase) => [phrase.id, phrase] as const),
  );

  function cadenceEndpoints(
    views: readonly SpanView[],
    toTick: number,
    observedTick?: number,
  ) {
    if (observedTick === undefined) {
      const last = views[views.length - 1];
      return last?.span.toTick === toTick
        ? { landingSpan: last, precedingSpan: views[views.length - 2] }
        : {};
    }
    const index = firstIndex(views, (view) => view.span.toTick > observedTick);
    const sounding = views[index];
    return {
      landingSpan:
        sounding && sounding.span.fromTick <= observedTick
          ? spans.clipSpanView(sounding, observedTick, toTick)
          : undefined,
      precedingSpan: views[index - 1],
    };
  }

  const candidateViews: readonly CadenceView[] = analysis.cadenceCandidates.map(
    (candidate) => {
      const cadenceSpans = spans.spanViewsInRange(
        candidate.fromTick,
        candidate.toTick,
      );
      const observedLandingTick = observedCadenceLandingTick(candidate);
      return Object.freeze({
        id: candidate.id,
        fromTick: candidate.fromTick,
        toTick: candidate.toTick,
        phraseId: candidate.phraseId,
        kind: candidate.kind,
        form: candidate.form,
        completion: candidate.completion,
        confidence: candidate.confidence,
        source: "candidate" as const,
        candidate,
        phrase: phraseById.get(candidate.phraseId),
        spans: Object.freeze(cadenceSpans),
        ...cadenceEndpoints(
          cadenceSpans,
          candidate.toTick,
          candidate.landingTick,
        ),
        observedLandingTick,
        chords: Object.freeze(
          spans.chordViewsInRange(candidate.fromTick, candidate.toTick),
        ),
        evidence: candidate.evidence,
      });
    },
  );

  const annotationViews: readonly CadenceView[] =
    analysis.cadenceAnnotations.map((annotation) => {
      const cadenceSpans = spans.spanViewsInRange(
        annotation.fromTick,
        annotation.toTick,
      );
      const candidate = annotation.stale
        ? undefined
        : matchingObservedCadence(annotation, analysis.cadenceCandidates);
      // 只有候选证明了延长，才把人工标注的抵达点从末尾上移。
      const structural =
        !annotation.stale && annotation.observedLandingTick === undefined
          ? analysis.cadenceCandidates.find(
              (item) =>
                item.confidence !== "ambiguous" &&
                item.phraseId === annotation.phraseId &&
                item.toTick === annotation.toTick &&
                item.kind === annotation.kind &&
                (!annotation.form || item.form === annotation.form) &&
                (!annotation.completion ||
                  item.completion === annotation.completion) &&
                item.fromTick >= annotation.fromTick &&
                item.observedLandingTick !== undefined &&
                cadenceSpans.some(
                  (view) => view.span.fromTick > item.landingTick,
                ),
            )
          : undefined;
      return Object.freeze({
        id: annotation.id,
        fromTick: annotation.fromTick,
        toTick: annotation.toTick,
        phraseId: annotation.phraseId,
        kind: annotation.kind,
        form: annotation.form,
        completion: annotation.completion,
        confidence: annotation.confidence,
        source: annotation.source,
        annotation,
        ...(candidate && { candidate }),
        phrase: phraseById.get(annotation.phraseId),
        spans: Object.freeze(cadenceSpans),
        ...(!annotation.stale &&
          cadenceEndpoints(
            cadenceSpans,
            annotation.toTick,
            annotation.observedLandingTick ?? structural?.landingTick,
          )),
        observedLandingTick: annotation.observedLandingTick,
        chords: Object.freeze(
          spans.chordViewsInRange(annotation.fromTick, annotation.toTick),
        ),
        evidence: candidate?.evidence ?? Object.freeze([]),
      });
    });

  const annotatedRangeKeys = new Set(
    annotationViews
      .filter(
        (view) =>
          view.observedLandingTick === undefined || !view.annotation?.stale,
      )
      .map((view) => `${view.phraseId}:${view.fromTick}:${view.toTick}`),
  );
  const cadenceViews: readonly CadenceView[] = Object.freeze([
    ...annotationViews,
    ...candidateViews.filter(
      (view) =>
        !annotatedRangeKeys.has(
          `${view.phraseId}:${view.fromTick}:${view.toTick}`,
        ),
    ),
  ]);
  const cadenceViewById = new Map(
    cadenceViews.map((view) => [view.id, view] as const),
  );

  return Object.freeze({
    cadenceViews,
    cadenceViewById,
    annotationViews,
    cadenceAt(tick: number) {
      const overlaps = (view: CadenceView) =>
        view.fromTick <= tick && tick < view.toTick;
      return (
        cadenceViews.find(
          (view) =>
            overlaps(view) &&
            !(view.observedLandingTick !== undefined && view.annotation?.stale),
        ) ?? annotationViews.find(overlaps)
      );
    },
  });
}
