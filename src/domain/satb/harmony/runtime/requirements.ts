import type {
  HarmonyCheckResult,
  HarmonyDiagnostic,
  RuleDefinition,
  RuleEvaluation,
  SkippedRule,
} from "../rules/definitions";
import type { HarmonyAnalysis } from "../analysis/types";
import type {
  DiagnosticSeverity,
  RuleConfig,
  RuleExceptionPolicy,
} from "../rules/types";
import { RULE_RUNTIME_LIMITS } from "../rules/limits";
import { planRuleApplicability } from "../rules/applicability";
import { normalizeBuiltinDiagnostic } from "../rules/diagnosticArbiter";
import { arbitrateDiagnostics } from "../rules/diagnosticArbiter";
import {
  completeHarmonyResult,
  severityAfterApplicability,
} from "../rules/policy/result";
import { compareDiagnosticSeverity } from "../rules/severity";

/**
 * 规则运行的前置判定与结果收集。
 * 来源：SATB-Master `harmony/runtime.ts` 的 `requirementSkips` /
 * `collectEvaluation` / `completeResult` 三段。
 *
 * `requires` 声明的是「规则需要的分析粒度」，不是「规则是否存在」。缺少粒度时
 * 产 `no-chords` / `missing-semantics` / `ambiguous-semantics` /
 * `insufficient-context`；部分可用时标记 `partial: true`，规则照跑但跳过项
 * 会出现在调试面板里。
 */

export function requirementSkips(
  definition: RuleDefinition,
  analysis: HarmonyAnalysis,
): SkippedRule[] {
  const skipped: SkippedRule[] = [];
  const chordCount = analysis.project.chordTrack.regions.length;
  const needsWrittenFallback = definition.requires.includes(
    "chords-or-complete-satb",
  );
  if (
    chordCount === 0 &&
    (definition.requires.includes("chords") ||
      (needsWrittenFallback &&
        !analysis.slices.some((slice) => slice.completeSatb)))
  ) {
    skipped.push({
      ruleId: definition.id,
      reason: "no-chords",
      message: needsWrittenFallback
        ? "和弦轨为空，且缺少完整的四声部实写切片。"
        : "和弦轨为空，缺少和弦上下文。",
      partial: false,
    });
    return skipped;
  }

  if (definition.requires.includes("complete-satb")) {
    const hasCompleteContext = analysis.slices.some(
      (slice) => slice.chord && slice.completeSatb,
    );
    if (!hasCompleteContext) {
      skipped.push({
        ruleId: definition.id,
        reason: "insufficient-context",
        message: "当前没有同时具备四个 SATB 声部的完整和弦切片。",
        partial: false,
      });
      return skipped;
    }
  }

  if (definition.requires.includes("semantics")) {
    const spans = analysis.harmonySpans;
    const withSemantics = spans.filter((span) => Boolean(span.semantics));
    if (withSemantics.length === 0) {
      skipped.push({
        ruleId: definition.id,
        reason: "missing-semantics",
        message: "和弦尚未提供和声语义，无法判断功能进行。",
        partial: false,
      });
      return skipped;
    }
    const analyzable = withSemantics.filter(
      (span) => span.status === "complete",
    );
    if (analyzable.length === 0) {
      skipped.push({
        ruleId: definition.id,
        reason: "ambiguous-semantics",
        message: "现有和声语义均存在歧义，未将推断当作确定结论。",
        partial: false,
      });
      return skipped;
    }
    if (withSemantics.length < spans.length) {
      skipped.push({
        ruleId: definition.id,
        reason: "missing-semantics",
        message: "部分和弦缺少和声语义；已仅检查上下文完整的连接。",
        partial: true,
      });
    }
    if (analyzable.length < withSemantics.length) {
      skipped.push({
        ruleId: definition.id,
        reason: "ambiguous-semantics",
        message: "部分和声语义存在歧义；已仅检查能够确定的连接。",
        partial: true,
      });
    }
  }
  return skipped;
}

export interface CollectedEvaluation {
  readonly diagnostics: HarmonyDiagnostic[];
  readonly skipped: SkippedRule[];
}

export function collectEvaluation(
  definition: RuleDefinition,
  evaluation: RuleEvaluation,
  analysis: HarmonyAnalysis,
  severity: DiagnosticSeverity,
  config: RuleConfig = {},
  exceptionPolicy: RuleExceptionPolicy = {},
): CollectedEvaluation {
  const effectiveExceptionPolicy = { ...exceptionPolicy };
  const diagnostics = evaluation.diagnostics
    .slice(0, RULE_RUNTIME_LIMITS.diagnosticsPerRule)
    .map((item) => {
      const applicability = planRuleApplicability(
        definition,
        item,
        analysis,
        effectiveExceptionPolicy,
      );
      let effectiveSeverity = severityAfterApplicability(
        severity,
        applicability.policy,
      );
      if (!effectiveSeverity) return undefined;
      if (
        item.severityCap &&
        compareDiagnosticSeverity(item.severityCap, effectiveSeverity) > 0
      )
        effectiveSeverity = item.severityCap;
      return normalizeBuiltinDiagnostic(
        item,
        definition,
        analysis,
        effectiveSeverity,
        config,
        exceptionPolicy,
      );
    })
    .filter((item): item is HarmonyDiagnostic => Boolean(item));
  const skipped = (evaluation.skipped ?? []).map((item) => ({
    ...item,
    ruleId: definition.id,
  }));
  return { diagnostics, skipped };
}

export function completeResult(
  analysis: HarmonyAnalysis,
  diagnostics: HarmonyDiagnostic[],
  skippedRules: SkippedRule[],
  superseded: boolean,
  definitions: readonly RuleDefinition[],
): HarmonyCheckResult {
  return completeHarmonyResult({
    diagnostics,
    skippedRules,
    revision: analysis.revision,
    superseded,
    invalidationRanges: analysis.invalidationRanges,
    arbitrate: (source) => arbitrateDiagnostics(source, definitions),
  });
}
