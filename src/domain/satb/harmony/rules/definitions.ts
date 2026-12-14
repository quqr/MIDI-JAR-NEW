import type { VoiceId } from "../../model/ids";
import type {
  AnalysisInvalidationRange,
  AnalysisSlice,
  HarmonyAnalysis,
  HarmonySpan,
  SliceTransition,
} from "../analysis/types";
import type { HarmonyRuleContext } from "./context/createRuleContext";
import type {
  DiagnosticSeverity,
  HarmonyRuleDefinition,
  HarmonyRuleSeverity,
  RuleConfig,
  RuleExceptionContext,
  RuleExceptionPolicy,
} from "./types";

/**
 * 规则运行的公共契约：诊断、跳过、状态信封与执行上下文。
 * 来源：SATB-Master `harmony/runtime.ts` 的类型段落。
 *
 * 与源的差别：源把这些类型与 842 行的执行循环放在同一个模块里；目标侧
 * 拆成「契约（本文件）+ 执行（`runtime/run.ts`）」，避免规则定义反向依赖运行时。
 * 调试快照（`DiagnosticDebug*`）随诊断仲裁一起在 M2c 移植。
 */

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue =
  | JsonPrimitive
  | JsonValue[]
  | { [key: string]: JsonValue };

export type DiagnosticEvidenceKind =
  | "note"
  | "chord"
  | "interval"
  | "key"
  | "function";

export interface DiagnosticEvidence {
  kind: DiagnosticEvidenceKind;
  id?: string;
  label: string;
  value: string;
}

export interface DiagnosticSubjectRefs {
  voiceIds?: VoiceId[];
  noteIds?: string[];
  chordIds?: string[];
  spanIds?: string[];
}

export interface DiagnosticSubjects {
  origin?: DiagnosticSubjectRefs;
  failure?: DiagnosticSubjectRefs;
  context?: DiagnosticSubjectRefs;
}

export interface DiagnosticTraceEntry {
  tick: number;
  outcome: "continue" | "resolve" | "violate" | "cancel" | "indeterminate";
  reason: string;
}

export interface HarmonyDiagnostic {
  id: string;
  ruleId: string;
  source: "builtin" | "external";
  severity: DiagnosticSeverity;
  tick: number;
  endTick: number;
  voiceIds: VoiceId[];
  noteIds: string[];
  chordIds: string[];
  title: string;
  message: string;
  messageKey: string;
  /** 同一音乐学根因跨切片重复出现时使用的稳定键；省略时退回 messageKey。 */
  rootCauseKey?: string;
  /** 规则产生诊断所依据的稳定音乐学根因。 */
  causeRefs?: string[];
  /** 专用规则声明本条诊断能够覆盖的通用根因。 */
  coverageRefs?: string[];
  params: Record<string, string | number | boolean>;
  evidence: DiagnosticEvidence[];
  confidence: number;
  exceptionContexts?: RuleExceptionContext[];
  subjects?: DiagnosticSubjects;
  trace?: DiagnosticTraceEntry[];
  /** 同一处已证实可随主因修正的原始诊断。 */
  consequences?: HarmonyDiagnostic[];
}

export type RuleDiagnostic = Omit<
  HarmonyDiagnostic,
  "id" | "severity" | "exceptionContexts" | "consequences"
> & {
  /** 在产生声部对诊断的同一连接上观测到的进行事实。 */
  pairMotion?: {
    voiceExchange?: boolean;
    bassStepUp?: boolean;
    cadence?: boolean;
    innerVoices?: boolean;
  };
  /** 教材认可的例外可限制诊断等级。 */
  severityCap?: DiagnosticSeverity;
  /** 同和声例外在本条诊断所指的连接上是否成立。 */
  motionSameHarmony?: boolean;
  /** 确知诊断对应的旋律连接时，例外只使用本次起奏的证据。 */
  melodyTransitionId?: string;
  /** 确知诊断对应的切片连接时，不通过共享音符扩展例外范围。 */
  sliceTransitionId?: string;
  /** 已确证的发现可以在语境默认策略内要求从严处理。 */
  strictDefaultContext?: RuleExceptionContext;
};

export type RuleSkipReason =
  | "no-chords"
  | "missing-semantics"
  | "ambiguous-semantics"
  | "insufficient-context"
  | "rule-error";

export interface SkippedRule {
  ruleId: string;
  reason: RuleSkipReason;
  message: string;
  partial: boolean;
}

/** 一次规则运行的完整结果。`superseded` 为真时诊断列表被清空。 */
export interface HarmonyCheckResult {
  diagnostics: HarmonyDiagnostic[];
  skippedRules: SkippedRule[];
  skippedRuleIds: string[];
  revision: number;
  superseded: boolean;
  invalidationRanges: readonly AnalysisInvalidationRange[];
}

/** 规则严重度：`off` 表示该规则关闭。 */
export type RuntimeRuleSeverities = Record<string, HarmonyRuleSeverity>;

export type ReadonlyRuleContext = HarmonyRuleContext;

/**
 * 规则之间不共享可变状态。每条有状态规则只能把自己的 JSON 信封沿切片链
 * 传给下一步；信封只是时间上下文的传递容器，生命周期与判定语义由规则自己决定。
 */
export interface RuleStateEnvelope<T extends JsonValue = JsonValue> {
  readonly id: string;
  readonly ownerRuleId: string;
  readonly createdAt: { readonly tick: number; readonly sliceIndex: number };
  readonly subjectRefs?: {
    readonly voiceIds?: readonly VoiceId[];
    readonly noteIds?: readonly string[];
    readonly chordIds?: readonly string[];
    readonly spanIds?: readonly string[];
  };
  readonly payload: T;
}

export interface RuleStepContext {
  readonly analysis: HarmonyAnalysis;
  readonly rules: HarmonyRuleContext;
  readonly slice: AnalysisSlice;
  readonly sliceIndex: number;
  readonly previous?: AnalysisSlice;
  readonly transitionFromPrevious?: SliceTransition;
  readonly span?: HarmonySpan;
  readonly isSpanStart: boolean;
  readonly isSpanEnd: boolean;
}

export interface RuleEvaluation {
  readonly diagnostics: readonly RuleDiagnostic[];
  readonly skipped?: readonly Omit<SkippedRule, "ruleId">[];
}

export interface StatelessRuleDefinition extends Omit<
  HarmonyRuleDefinition,
  "id"
> {
  readonly id: string;
  readonly evaluate: (
    context: ReadonlyRuleContext,
    config: RuleConfig,
    exceptionPolicy?: RuleExceptionPolicy,
  ) => RuleEvaluation | Promise<RuleEvaluation>;
}

export interface RuleStepResult<
  T extends JsonValue = JsonValue,
> extends RuleEvaluation {
  readonly outgoing: readonly RuleStateEnvelope<T>[];
}

export interface StatefulRuleDefinition<
  T extends JsonValue = JsonValue,
> extends Omit<HarmonyRuleDefinition, "id"> {
  readonly id: string;
  readonly process: (
    context: RuleStepContext,
    incoming: readonly RuleStateEnvelope<T>[],
    config: RuleConfig,
  ) => RuleStepResult<T> | Promise<RuleStepResult<T>>;
  readonly finalize?: (
    context: RuleStepContext | undefined,
    remaining: readonly RuleStateEnvelope<T>[],
    config: RuleConfig,
  ) => RuleEvaluation | Promise<RuleEvaluation>;
}

export type RuleDefinition = StatelessRuleDefinition | StatefulRuleDefinition;

export function isStatefulRule(
  definition: RuleDefinition,
): definition is StatefulRuleDefinition {
  return "process" in definition;
}
