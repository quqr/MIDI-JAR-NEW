/** 规则目录与运行结果的公共类型。 */

export type RuleGroup =
  | "voice"
  | "melody"
  | "voiceLeading"
  | "chord"
  | "resolution"
  | "nonchord"
  | "function"
  | "connection"
  | "rhythm"
  | "cadence"
  | "tonality";

export type RuleSeverity = "error" | "warning" | "suggestion" | "off";

/** 规则依赖的分析粒度；增量失效范围靠它标注「哪些层需要重算」。 */
export type RuleDependencyScope =
  | "note"
  | "slice"
  | "chord"
  | "phrase"
  | "project";

/** `not-ported` 表示目录可见但运行时只产生 skip，不产生诊断。 */
export type RuleStatus = "ported" | "not-ported";

export interface RuleCatalogEntry {
  catalogNumber: string;
  id: string;
  group: RuleGroup;
  defaultSeverity: RuleSeverity;
  /** 指向 i18n：`satb.catalog.<A_1>.name`。 */
  labelKey: string;
  status: RuleStatus;
}

export type RuleSkipReason = "not-ported" | "disabled" | "missing-context";

export interface RuleSkip {
  ruleId: string;
  catalogNumber: string;
  reason: RuleSkipReason;
}

export interface RuleDiagnostic {
  id: string;
  ruleId: string;
  catalogNumber: string;
  severity: Exclude<RuleSeverity, "off">;
  tick: number;
  endTick: number;
  noteIds: string[];
  /** 规则消息 key；文案与参数由 UI 渲染。 */
  messageKey: string;
  params?: Record<string, string | number>;
}

export interface RuleRunResult {
  diagnostics: RuleDiagnostic[];
  skips: RuleSkip[];
  /** 本次执行使用的会话修订号，防止旧结果覆盖新状态。 */
  revision: number;
}
