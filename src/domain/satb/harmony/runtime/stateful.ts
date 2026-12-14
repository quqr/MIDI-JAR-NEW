import type { HarmonyAnalysis, HarmonySpan } from "../analysis/types";
import type { HarmonyRuleContext } from "../rules/context/createRuleContext";
import type {
  RuleDefinition,
  RuleDiagnostic,
  RuleEvaluation,
  RuleStateEnvelope,
  RuleStepContext,
  RuleStepResult,
  SkippedRule,
  StatefulRuleDefinition,
} from "../rules/definitions";
import type { RuleConfig, RuleExceptionPolicy } from "../rules/types";
import { validateRuleStates } from "../rules/policy/state";

/**
 * 有状态规则沿切片链的推进。
 * 来源：SATB-Master `harmony/runtime.ts` 的状态段落。
 *
 * 每条有状态规则独立走完所有切片：上一步输出的信封成为下一步的输入，
 * `finalize` 拿到最后一个切片上下文与剩余信封。信封在每一步都重新校验，
 * 因此规则不能靠「下一步再修」绕过位置与引用约束。
 */

export function stepContextAt(
  analysis: HarmonyAnalysis,
  rules: HarmonyRuleContext,
  sliceIndex: number,
  spanById: ReadonlyMap<string, HarmonySpan>,
): RuleStepContext {
  const slice = analysis.slices[sliceIndex];
  const previous = analysis.slices[sliceIndex - 1];
  const transitionFromPrevious = analysis.sliceTransitions[sliceIndex - 1];
  const spanId = analysis.sliceSpanIds.get(sliceIndex);
  const previousSpanId = analysis.sliceSpanIds.get(sliceIndex - 1);
  const nextSpanId = analysis.sliceSpanIds.get(sliceIndex + 1);
  const span = spanId ? spanById.get(spanId) : undefined;
  return {
    analysis,
    rules,
    slice,
    sliceIndex,
    previous,
    transitionFromPrevious,
    span,
    isSpanStart: Boolean(spanId) && spanId !== previousSpanId,
    isSpanEnd: Boolean(spanId) && spanId !== nextSpanId,
  };
}

interface StatefulRuleRun {
  readonly contexts: readonly RuleStepContext[];
  readonly validSpanIds: ReadonlySet<string>;
  readonly diagnostics: RuleDiagnostic[];
  readonly skipped: Omit<SkippedRule, "ruleId">[];
  states: readonly RuleStateEnvelope[];
}

function createStatefulRuleRun(
  analysis: HarmonyAnalysis,
  rules: HarmonyRuleContext,
): StatefulRuleRun {
  const spanById = new Map(
    analysis.harmonySpans.map((span) => [span.id, span]),
  );
  return {
    contexts: analysis.slices.map((_, index) =>
      stepContextAt(analysis, rules, index, spanById),
    ),
    validSpanIds: new Set(spanById.keys()),
    diagnostics: [],
    skipped: [],
    states: [],
  };
}

function validateStatesAt(
  definition: StatefulRuleDefinition,
  states: readonly RuleStateEnvelope[],
  context: RuleStepContext,
  validSpanIds: ReadonlySet<string>,
) {
  return validateRuleStates(states, {
    ownerRuleId: definition.id,
    maximumTick: context.slice.tick,
    maximumSliceIndex: context.sliceIndex,
    knownReferences: {
      noteIds: context.analysis.noteById,
      chordIds: context.analysis.chordById,
      spanIds: validSpanIds,
    },
  });
}

function accumulateStep(
  run: StatefulRuleRun,
  definition: StatefulRuleDefinition,
  context: RuleStepContext,
  result: RuleStepResult,
) {
  run.diagnostics.push(...result.diagnostics);
  run.skipped.push(...(result.skipped ?? []));
  run.states = validateStatesAt(
    definition,
    result.outgoing,
    context,
    run.validSpanIds,
  );
}

function accumulateFinal(run: StatefulRuleRun, result: RuleEvaluation) {
  run.diagnostics.push(...result.diagnostics);
  run.skipped.push(...(result.skipped ?? []));
}

function statefulEvaluation(run: StatefulRuleRun): RuleEvaluation {
  return { diagnostics: run.diagnostics, skipped: run.skipped };
}

/** 同步入口：规则若返回 Promise 直接报错，避免静默丢结果。 */
export function runStatefulRuleSynchronously(
  definition: StatefulRuleDefinition,
  analysis: HarmonyAnalysis,
  rules: HarmonyRuleContext,
  config: RuleConfig,
): RuleEvaluation {
  const run = createStatefulRuleRun(analysis, rules);
  for (const context of run.contexts) {
    const result = definition.process(context, run.states, config);
    if (result instanceof Promise) throw new Error("同步入口不支持异步规则");
    accumulateStep(run, definition, context, result);
  }
  if (definition.finalize) {
    const last = run.contexts[run.contexts.length - 1];
    const finalResult = definition.finalize(last, run.states, config);
    if (finalResult instanceof Promise)
      throw new Error("同步入口不支持异步规则");
    accumulateFinal(run, finalResult);
  }
  return statefulEvaluation(run);
}

/** 异步入口：调度器使用，逐切片等待。 */
export async function runRule(
  definition: RuleDefinition,
  analysis: HarmonyAnalysis,
  rules: HarmonyRuleContext,
  config: RuleConfig,
  exceptionPolicy?: RuleExceptionPolicy,
) {
  if (!("process" in definition))
    return definition.evaluate(rules, config, exceptionPolicy);
  const run = createStatefulRuleRun(analysis, rules);
  for (const context of run.contexts) {
    const result = await definition.process(context, run.states, config);
    accumulateStep(run, definition, context, result);
  }
  if (definition.finalize) {
    const last = run.contexts[run.contexts.length - 1];
    const finalResult = await definition.finalize(last, run.states, config);
    accumulateFinal(run, finalResult);
  }
  return statefulEvaluation(run);
}
