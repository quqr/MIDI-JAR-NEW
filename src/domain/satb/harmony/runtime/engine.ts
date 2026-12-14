import type { SatbSession } from "../../model/session";
import type { HarmonyAnalysis, ProjectSnapshot } from "../analysis/types";
import { buildHarmonyAnalysis } from "../analysis/analyze";
import { computeAnalysisInvalidationRanges } from "../analysis/invalidation";
import type { HarmonyRuleContext } from "../rules/context/createRuleContext";
import { createHarmonyRuleContext } from "../rules/context/createRuleContext";
import type {
  HarmonyCheckResult,
  RuleDefinition,
  RuntimeRuleSeverities,
} from "../rules/definitions";
import type { RuleConfig, RuleExceptionPolicy } from "../rules/types";
import {
  completeResult,
  collectEvaluation,
  requirementSkips,
} from "./requirements";
import { runRule, runStatefulRuleSynchronously } from "./stateful";

/**
 * 规则执行入口。
 * 来源：SATB-Master `harmony/runtime.ts` 的 `runRulesSynchronously` 与
 * `RuleScheduler`。
 *
 * 与源的差别：`ProjectDocument` 换成目标原生 `SatbSession`；撤销/重做与
 * 配置变更都通过 `revision` 表达，调度器据此丢弃过期结果。
 */

export interface RuleRunRequest {
  session: SatbSession;
  analysis?: HarmonyAnalysis;
  severities: RuntimeRuleSeverities;
  revision: number;
  signal?: AbortSignal;
  configs?: Partial<Record<string, RuleConfig>>;
  exceptions?: Partial<Record<string, RuleExceptionPolicy>>;
}

/** 同步兼容入口：规则若返回 Promise 直接报错。 */
export function runRulesSynchronously(
  definitions: readonly RuleDefinition[],
  session: SatbSession,
  severities: RuntimeRuleSeverities,
  revision = 0,
  configs: Partial<Record<string, RuleConfig>> = {},
  exceptions: Partial<Record<string, RuleExceptionPolicy>> = {},
) {
  const analysis = buildHarmonyAnalysis(session, revision);
  const rules = createHarmonyRuleContext(analysis);
  const diagnostics: HarmonyCheckResult["diagnostics"] = [];
  const skippedRules: HarmonyCheckResult["skippedRules"] = [];
  for (const definition of definitions) {
    const severity = severities[definition.id];
    if (severity === "off") continue;
    const requirements = requirementSkips(definition, analysis);
    skippedRules.push(...requirements);
    if (requirements.some((item) => !item.partial)) continue;
    try {
      const evaluation =
        "process" in definition
          ? runStatefulRuleSynchronously(
              definition,
              analysis,
              rules,
              configs[definition.id] ?? {},
            )
          : definition.evaluate(
              rules,
              configs[definition.id] ?? {},
              exceptions[definition.id],
            );
      if (evaluation instanceof Promise)
        throw new Error("同步兼容入口不支持异步规则");
      const collected = collectEvaluation(
        definition,
        evaluation,
        analysis,
        severity,
        configs[definition.id] ?? {},
        exceptions[definition.id],
      );
      diagnostics.push(...collected.diagnostics);
      skippedRules.push(...collected.skipped);
    } catch {
      skippedRules.push({
        ruleId: definition.id,
        reason: "rule-error",
        message: `规则“${definition.label}”本次执行失败，其他规则仍继续运行。`,
        partial: false,
      });
    }
  }
  return completeResult(
    analysis,
    diagnostics,
    skippedRules,
    false,
    definitions,
  );
}

/** 参与分析签名的字段：只列真正影响切片/连接/阶段判定的输入。 */
function musicalSignature(session: SatbSession) {
  return JSON.stringify({
    lengthTicks: session.lengthTicks,
    tempoEvents: session.tempoEvents,
    meterEvents: session.meterEvents,
    keyEvents: session.keyEvents,
    tracks: session.tracks,
    chordTrack: session.chordTrack,
    phraseBoundaries: session.phraseBoundaries,
  });
}

/**
 * 增量调度器：缓存分析快照与上一轮每条规则的结果。
 *
 * 复用条件有两条：音乐输入未变（`invalidationRanges` 为空且与上次快照等价），
 * 且该规则的 `severity/config/exceptions` 签名未变。取消（`cancel()` 或
 * `signal.aborted`）后返回 `superseded` 结果，诊断列表为空。
 */
export class RuleScheduler {
  private runToken = 0;
  private completedRuleSnapshot?: ProjectSnapshot;
  private cachedAnalysis?: HarmonyAnalysis;
  private cachedAnalysisSignature?: string;
  private previousRuleSignatures = new Map<string, string>();
  private previousRuleDiagnostics = new Map<
    string,
    HarmonyCheckResult["diagnostics"]
  >();
  private previousRuleSkips = new Map<
    string,
    HarmonyCheckResult["skippedRules"]
  >();

  constructor(private readonly definitions: readonly RuleDefinition[]) {}

  cancel() {
    this.runToken += 1;
  }

  prepareAnalysis(session: SatbSession, revision: number) {
    // 规则 profile 与界面元数据不参与切片/连接构建；只改配置时复用音乐分析快照。
    const signature = musicalSignature(session);
    if (this.cachedAnalysis && this.cachedAnalysisSignature === signature) {
      return Object.freeze({
        ...this.cachedAnalysis,
        revision,
        invalidationRanges: Object.freeze([]),
      }) satisfies HarmonyAnalysis;
    }
    const analysis = buildHarmonyAnalysis(
      session,
      revision,
      this.cachedAnalysis?.project,
    );
    this.cachedAnalysis = analysis;
    this.cachedAnalysisSignature = signature;
    return analysis;
  }

  async run(request: RuleRunRequest): Promise<HarmonyCheckResult> {
    const token = ++this.runToken;
    await Promise.resolve();
    const analysis =
      request.analysis ??
      this.prepareAnalysis(request.session, request.revision);
    const rules: HarmonyRuleContext = createHarmonyRuleContext(analysis);
    const diagnostics: HarmonyCheckResult["diagnostics"] = [];
    const skippedRules: HarmonyCheckResult["skippedRules"] = [];
    // 上次准备的分析可能已取消；规则缓存对应的是上次完成检查的快照。
    const canReuseRuleResults =
      analysis.invalidationRanges.length === 0 &&
      (this.completedRuleSnapshot === analysis.project ||
        computeAnalysisInvalidationRanges(
          this.completedRuleSnapshot,
          analysis.project,
        ).length === 0);
    const nextRuleSignatures = new Map<string, string>();
    const nextRuleDiagnostics = new Map<
      string,
      HarmonyCheckResult["diagnostics"]
    >();
    const nextRuleSkips = new Map<string, HarmonyCheckResult["skippedRules"]>();

    for (const definition of this.definitions) {
      if (token !== this.runToken || request.signal?.aborted)
        return completeResult(
          analysis,
          [],
          skippedRules,
          true,
          this.definitions,
        );
      const severity = request.severities[definition.id];
      const ruleSignature = JSON.stringify({
        severity,
        config: request.configs?.[definition.id] ?? {},
        exceptions: request.exceptions?.[definition.id] ?? {},
      });
      nextRuleSignatures.set(definition.id, ruleSignature);
      if (severity === "off") {
        nextRuleDiagnostics.set(definition.id, []);
        nextRuleSkips.set(definition.id, []);
        continue;
      }
      if (
        canReuseRuleResults &&
        this.previousRuleSignatures.get(definition.id) === ruleSignature
      ) {
        const reusedDiagnostics =
          this.previousRuleDiagnostics.get(definition.id) ?? [];
        const reusedSkips = this.previousRuleSkips.get(definition.id) ?? [];
        diagnostics.push(...reusedDiagnostics);
        skippedRules.push(...reusedSkips);
        nextRuleDiagnostics.set(definition.id, reusedDiagnostics);
        nextRuleSkips.set(definition.id, reusedSkips);
        continue;
      }
      const requirements = requirementSkips(definition, analysis);
      skippedRules.push(...requirements);
      if (requirements.some((item) => !item.partial)) {
        nextRuleDiagnostics.set(definition.id, []);
        nextRuleSkips.set(definition.id, requirements);
        continue;
      }
      let evaluation;
      try {
        evaluation = await runRule(
          definition,
          analysis,
          rules,
          request.configs?.[definition.id] ?? {},
          request.exceptions?.[definition.id],
        );
      } catch {
        const failure = {
          ruleId: definition.id,
          reason: "rule-error",
          message: `规则“${definition.label}”本次执行失败，其他规则仍继续运行。`,
          partial: false,
        } as const;
        skippedRules.push(failure);
        nextRuleDiagnostics.set(definition.id, []);
        nextRuleSkips.set(definition.id, [...requirements, failure]);
        continue;
      }
      if (token !== this.runToken || request.signal?.aborted)
        return completeResult(
          analysis,
          [],
          skippedRules,
          true,
          this.definitions,
        );
      const collected = collectEvaluation(
        definition,
        evaluation,
        analysis,
        severity,
        request.configs?.[definition.id] ?? {},
        request.exceptions?.[definition.id],
      );
      diagnostics.push(...collected.diagnostics);
      skippedRules.push(...collected.skipped);
      nextRuleDiagnostics.set(definition.id, collected.diagnostics);
      nextRuleSkips.set(definition.id, [...requirements, ...collected.skipped]);
    }

    this.completedRuleSnapshot = analysis.project;
    this.previousRuleSignatures = nextRuleSignatures;
    this.previousRuleDiagnostics = nextRuleDiagnostics;
    this.previousRuleSkips = nextRuleSkips;
    return completeResult(
      analysis,
      diagnostics,
      skippedRules,
      false,
      this.definitions,
    );
  }
}
