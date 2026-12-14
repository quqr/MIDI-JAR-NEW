import {
  compareMetricStrength,
  metricPositionAt,
  metricPositionsBetween,
  strongestMetricPositionBetween,
  type MetricPosition,
  type MetricRangeBoundaries,
  type MetricTimeline,
} from "../../../model/metric";

/**
 * 度量语境服务：规则判断强拍/弱拍时统一走这里。
 * 来源：SATB-Master `harmony/rules/services/metric.ts`（逐行对照）。
 */
export interface MetricAnalysisService {
  positionAt(tick: number): MetricPosition | undefined;
  positionsBetween(
    fromTick: number,
    toTick: number,
    options?: { readonly boundaries?: MetricRangeBoundaries },
  ): ReturnType<typeof metricPositionsBetween>;
  strongestBetween(
    fromTick: number,
    toTick: number,
    options?: { readonly boundaries?: MetricRangeBoundaries },
  ): ReturnType<typeof strongestMetricPositionBetween>;
  compare: typeof compareMetricStrength;
}

export function createMetricAnalysisService(
  timeline: MetricTimeline,
): MetricAnalysisService {
  const service: MetricAnalysisService = {
    positionAt: (tick) => metricPositionAt(timeline, tick),
    positionsBetween: (fromTick, toTick, options) =>
      metricPositionsBetween(timeline, fromTick, toTick, options),
    strongestBetween: (fromTick, toTick, options) =>
      strongestMetricPositionBetween(timeline, fromTick, toTick, options),
    compare: compareMetricStrength,
  };
  return Object.freeze(service);
}
