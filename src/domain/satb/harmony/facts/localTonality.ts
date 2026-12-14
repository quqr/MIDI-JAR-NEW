import {
  harmonySemanticsConfidence,
  primaryHarmonyInterpretation,
} from "../../model/chord";
import type {
  HarmonyInterpretation,
  HarmonySemantics,
  KeyReference,
  SemanticConfidence,
} from "../../model/chord/types";
import { keyEquals } from "../../model/pitch";
import type { ProjectSnapshot } from "../analysis/types";

/**
 * 目的地调性只认「已解析」的读法，不认副属和弦的应用目标。
 * 实写调号要独立保留：相同的推断中心也不能跨越新的调号或人工乐句边界。
 *
 * 来源：SATB-Master `harmony/facts/localTonality.ts`。这里带出乐句与终止式
 * 分析用到的三个读法；`resolvesDominantOverTonicPedal` / `isDiminishedRotation` /
 * `provesDiminishedPivotArrival` 依赖更多切片事实，随规则批次移植。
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

/** 局部调性读法：未解析时退回实写调号。 */
export function tonalReading(
  semantics: HarmonySemantics | undefined,
  writtenKey: KeyReference,
) {
  const { confidence, interpretation } = resolvedTonalInterpretation(semantics);
  const key = interpretation?.localKey ?? writtenKey;
  return {
    key,
    confidence,
    interpretation,
    local: !keyEquals(key, writtenKey),
  };
}

/**
 * 区间内是否跨越调号声明或人工乐句边界。
 * 源实现读 `project.structure.phraseBoundaries`；目标会话把 `phraseBoundaries`
 * 放在根上（ADR 0033 / 计划 §4），语义不变。
 */
export function crossesTonalBoundary(
  project: Pick<ProjectSnapshot, "keyEvents" | "phraseBoundaries">,
  from: number,
  through: number,
) {
  const earlier = project.keyEvents.filter((event) => event.tick <= from);
  const before = earlier[earlier.length - 1];
  return (
    project.keyEvents.some(
      (event) =>
        from < event.tick &&
        event.tick <= through &&
        (!before || !keyEquals(before, event)),
    ) ||
    project.phraseBoundaries.some(
      (boundary) =>
        boundary.source === "manual" &&
        from < boundary.tick &&
        boundary.tick <= through,
    )
  );
}
