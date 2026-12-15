import type { RuleDependencyScope, RuleGroup, RuleSeverity } from "../types";

/**
 * 规则定义与配置的契约。
 * 来源：SATB-Master `harmony/rules/types.ts`。
 *
 * 与源的差别：源从 `shared/external-rules.ts` 取例外语境/模式/时长单位常量
 * （那是为外置规则准备的可序列化边界）。V1 不跑外置规则（ADR 0032），
 * 这里把这三个常量收进本文件，语义不变。
 */

export type DiagnosticSeverity = Exclude<RuleSeverity, "off">;
export type HarmonyRuleSeverity = RuleSeverity;
export type HarmonyRuleGroupId = RuleGroup;

export type RuleRequirement =
  | "written-pitches"
  | "chords"
  | "chords-or-complete-satb"
  | "semantics"
  | "complete-satb"
  | "meter";

export const RULE_EXCEPTION_CONTEXTS = [
  "same-harmony",
  "arpeggiation",
  "voice-exchange",
  "inner-voices",
  "bass-step-up",
  "sequence",
  "pedal-point",
  "nonchord-tone",
  "cadence",
  "modulation",
  "ambiguous-semantics",
  "insufficient-context",
] as const;
export type RuleExceptionContext = (typeof RULE_EXCEPTION_CONTEXTS)[number];

export const RULE_EXCEPTION_MODES = ["exempt", "downgrade", "strict"] as const;
export type RuleExceptionMode = (typeof RULE_EXCEPTION_MODES)[number];
export type RuleExceptionPolicy = Partial<
  Record<RuleExceptionContext, RuleExceptionMode>
>;

export const RULE_DURATION_UNITS = ["ticks", "beats", "measures"] as const;
export type RuleDurationUnit = (typeof RULE_DURATION_UNITS)[number];

export type RuleConfigValue =
  | string
  | number
  | boolean
  | { minMidi: number; maxMidi: number }
  | { value: number; unit: RuleDurationUnit };
export type RuleConfig = Record<string, RuleConfigValue>;

interface RuleOptionBase {
  key: string;
  label: string;
  description: string;
  section: "general" | "threshold" | "exceptions";
  required: boolean;
}

export type RuleOptionDefinition =
  | (RuleOptionBase & {
      kind: "boolean";
      defaultValue: boolean;
    })
  | (RuleOptionBase & {
      kind: "integer" | "number" | "pitch";
      defaultValue: number;
      min?: number;
      max?: number;
      step?: number;
      unit?: string;
    })
  | (RuleOptionBase & {
      kind: "enum";
      defaultValue: string;
      values: readonly { value: string; label: string }[];
    })
  | (RuleOptionBase & {
      kind: "pitch-range";
      defaultValue: { minMidi: number; maxMidi: number };
    })
  | (RuleOptionBase & {
      kind: "duration";
      defaultValue: { value: number; unit: RuleDurationUnit };
      min?: number;
      max?: number;
      step?: number;
    });

export interface HarmonyRuleDefinition {
  id: string;
  catalogNumber: string;
  coveredRuleIds: readonly string[];
  label: string;
  description: string;
  rationale: string;
  group: HarmonyRuleGroupId;
  defaultSeverity: HarmonyRuleSeverity;
  requires: readonly RuleRequirement[];
  dependencyScope: RuleDependencyScope;
  configVersion: number;
  defaultConfig: RuleConfig;
  options: readonly RuleOptionDefinition[];
  supportedExceptionContexts: readonly RuleExceptionContext[];
  defaultExceptionPolicies: RuleExceptionPolicy;
  /** 评估时继承；已保存的特例选择仍然优先。 */
  contextualDefaultExceptionPolicies?: RuleExceptionPolicy;
}

/** 运行时交给规则的实例设置：严重度已在配置档案里，这里只带配置与特例。 */
export interface RuleEvaluationSettings {
  config: RuleConfig;
  exceptions: RuleExceptionPolicy;
}

export interface RuleConfigRepair {
  key: string;
  reason: "missing" | "type" | "range" | "enum" | "unknown" | "relation";
  previous?: unknown;
  replacement?: RuleConfigValue;
}

export interface RuleConfigNormalizationResult {
  config: RuleConfig;
  repairs: RuleConfigRepair[];
}
