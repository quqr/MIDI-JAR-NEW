import type {
  HarmonyCheckResult,
  HarmonyDiagnostic,
  SkippedRule,
} from "../definitions";
import type { AnalysisInvalidationRange } from "../../analysis/types";
import type { DiagnosticSeverity } from "../types";
import { compareDiagnosticSeverity } from "../severity";

/**
 * 结果的收尾与排序。
 * 来源：SATB-Master `harmony/rules/policy/result.ts`（逐行对照）。
 *
 * 三次运行（内置同步、内置异步、外置）共享同一套收尾：`superseded` 时清空
 * 诊断、跳过去重、按「位置 → 严重度 → 规则」稳定排序。
 */

export type ApplicabilityPolicy = "strict" | "downgraded" | "skip" | "deferred";

export function severityAfterApplicability(
  severity: DiagnosticSeverity,
  policy: ApplicabilityPolicy,
): DiagnosticSeverity | undefined {
  if (policy === "skip" || policy === "deferred") return undefined;
  if (policy !== "downgraded") return severity;
  return severity === "error" ? "warning" : "suggestion";
}

export function compareHarmonyDiagnostics(
  left: HarmonyDiagnostic,
  right: HarmonyDiagnostic,
) {
  return (
    left.tick - right.tick ||
    compareDiagnosticSeverity(left.severity, right.severity) ||
    left.ruleId.localeCompare(right.ruleId)
  );
}

export function uniqueSkippedRules(source: readonly SkippedRule[]) {
  return [
    new Map(
      source.map((item) => [
        `${item.ruleId}:${item.reason}:${item.partial}`,
        item,
      ]),
    ).values(),
  ].flatMap((values) => [...values]);
}

export function skippedRulesForFailures(
  failures: readonly { ruleId: string; message: string }[],
) {
  return failures.map((failure) => ({
    ruleId: failure.ruleId,
    reason: "rule-error" as const,
    message: `外置规则“${failure.ruleId}”未执行：${failure.message}`,
    partial: false,
  }));
}

export function completeHarmonyResult(options: {
  readonly diagnostics: readonly HarmonyDiagnostic[];
  readonly skippedRules: readonly SkippedRule[];
  readonly revision: number;
  readonly superseded: boolean;
  readonly invalidationRanges?: readonly AnalysisInvalidationRange[];
  readonly arbitrate?: (
    source: readonly HarmonyDiagnostic[],
  ) => readonly HarmonyDiagnostic[];
}): HarmonyCheckResult {
  const skippedRules = uniqueSkippedRules(options.skippedRules);
  const diagnostics = options.superseded
    ? []
    : [
        ...(options.arbitrate?.(options.diagnostics) ?? options.diagnostics),
      ].sort(compareHarmonyDiagnostics);
  return {
    diagnostics,
    skippedRules,
    skippedRuleIds: [...new Set(skippedRules.map((item) => item.ruleId))],
    revision: options.revision,
    superseded: options.superseded,
    invalidationRanges: options.invalidationRanges ?? [],
  };
}
