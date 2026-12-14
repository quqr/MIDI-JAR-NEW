import type {
  AnalysisChord,
  AnalysisSlice,
  HarmonyAnalysis,
} from "../../analysis/types";
import { clipHarmonySpan, sliceWithinSpan } from "../../facts/span";
import type { SpanView } from "./views";

/**
 * 区段视图索引与裁剪。
 * 来源：SATB-Master `harmony/rules/context/indexes.ts` 的区段段落。
 *
 * 裁剪（`clipSpanView`）用于「把区段限制在一段 tick 内」的查询：
 * 终止式视图、`phrases()` 与规则里的局部窗口都依赖它。
 */

/** 二分查找第一个满足条件的下标。 */
export function firstIndex<T>(
  items: readonly T[],
  predicate: (item: T) => boolean,
) {
  let low = 0;
  let high = items.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (predicate(items[middle])) high = middle;
    else low = middle + 1;
  }
  return low;
}

export interface SpanViewIndex {
  readonly spanViews: readonly SpanView[];
  readonly spanViewById: ReadonlyMap<string, SpanView>;
  readonly spanIndexById: ReadonlyMap<string, number>;
  clipSpanView(
    view: SpanView,
    fromTick: number,
    toTick: number,
  ): SpanView | undefined;
  spanViewsInRange(fromTick: number, toTick: number): readonly SpanView[];
  chordViewsInRange(fromTick: number, toTick: number): readonly AnalysisChord[];
}

export function buildSpanViewIndex(analysis: HarmonyAnalysis): SpanViewIndex {
  const spanViewById = new Map<string, SpanView>();
  const spanViews = analysis.harmonySpans.flatMap((span) => {
    const slices = span.sliceIndices.flatMap((index) => {
      const slice = analysis.slices[index];
      return slice ? [slice] : [];
    });
    const firstSlice = slices[0];
    const lastSlice = slices[slices.length - 1];
    if (!firstSlice || !lastSlice) return [];
    const chords = span.regionIds.flatMap((id) => {
      const chord = analysis.chordById.get(id);
      return chord ? [chord] : [];
    });
    const view: SpanView = Object.freeze({
      span,
      slices: Object.freeze(slices),
      firstSlice,
      lastSlice,
      chords: Object.freeze(chords),
    });
    spanViewById.set(span.id, view);
    return [view];
  });
  const frozenSpanViews = Object.freeze(spanViews);
  const spanIndexById = new Map(
    frozenSpanViews.map((view, index) => [view.span.id, index] as const),
  );

  function clipSpanView(
    view: SpanView,
    fromTick: number,
    toTick: number,
  ): SpanView | undefined {
    const span = clipHarmonySpan(view.span, analysis.slices, fromTick, toTick);
    if (!span) return undefined;
    if (span === view.span) return view;
    const slices = span.sliceIndices.map((index) =>
      sliceWithinSpan(analysis.slices[index], span),
    );
    return Object.freeze({
      span,
      slices: Object.freeze(slices),
      firstSlice: slices[0],
      lastSlice: slices[slices.length - 1],
      chords: Object.freeze(
        view.chords.filter((chord) => span.regionIds.includes(chord.id)),
      ),
    });
  }

  return Object.freeze({
    spanViews: frozenSpanViews,
    spanViewById,
    spanIndexById,
    clipSpanView,
    spanViewsInRange(fromTick: number, toTick: number) {
      const start = firstIndex(
        frozenSpanViews,
        (view) => view.span.toTick > fromTick,
      );
      const end = firstIndex(
        frozenSpanViews,
        (view) => view.span.fromTick >= toTick,
      );
      return frozenSpanViews
        .slice(start, end)
        .flatMap((view) => clipSpanView(view, fromTick, toTick) ?? []);
    },
    chordViewsInRange(fromTick: number, toTick: number) {
      return analysis.project.chordTrack.regions.filter(
        (chord) =>
          chord.startTick < toTick &&
          chord.startTick + chord.durationTicks > fromTick,
      );
    },
  });
}

/** 切片与区段视图共用的定位工具。 */
export function spanAtTick(spanViews: readonly SpanView[], tick: number) {
  if (!Number.isFinite(tick) || tick < 0) return undefined;
  const index = firstIndex(spanViews, (view) => view.span.toTick > tick);
  const view = spanViews[index];
  return view && view.span.fromTick <= tick ? view : undefined;
}

export function sliceAtTick(slices: readonly AnalysisSlice[], tick: number) {
  if (!Number.isFinite(tick) || tick < 0) return undefined;
  const index = firstIndex(slices, (slice) => slice.endTick > tick);
  const slice = slices[index];
  return slice && slice.tick <= tick ? slice : undefined;
}
