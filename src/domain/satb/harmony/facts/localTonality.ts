import {
  harmonySemanticsConfidence,
  primaryHarmonyInterpretation,
} from "../../model/chord";
import type {
  HarmonyInterpretation,
  HarmonySemantics,
  SemanticConfidence,
} from "../../model/chord/types";

/**
 * 目的地调性只认「已解析」的读法，不认副属和弦的应用目标。
 * 实写调号要独立保留：相同的推断中心也不能跨越新的调号或人工乐句边界。
 *
 * 来源：SATB-Master `harmony/facts/localTonality.ts`。本文件先只带出乐句分析
 * 用到的 `resolvedTonalInterpretation`；`tonalReading` / `crossesTonalBoundary` /
 * 减七等音转调判定依赖切片与倾向音事实，随规则批次一并移植。
 */
export function resolvedTonalInterpretation(
  semantics: HarmonySemantics | undefined,
): {
  readonly confidence: SemanticConfidence;
  readonly interpretation?: HarmonyInterpretation;
} {
  const confidence = semantics
    ? harmonySemanticsConfidence(semantics)
    : "unknown";
  const interpretation =
    semantics && (confidence === "certain" || confidence === "probable")
      ? primaryHarmonyInterpretation(semantics)
      : undefined;
  return { confidence, interpretation };
}
