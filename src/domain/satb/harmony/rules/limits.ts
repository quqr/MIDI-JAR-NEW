/**
 * 规则运行时的资源与结构限制。
 * 来源：SATB-Master `harmony/rules/policy/limits.ts`。
 *
 * 所有内置规则与未来的沙箱边界都必须引用这里，避免同一概念在不同入口
 * 形成不兼容的上限。外置规则专用的 ID/版本/哈希正则随外置规则一起去掉
 * （ADR 0032：V1 不跑外置规则）。
 */
export const RULE_RUNTIME_LIMITS = Object.freeze({
  diagnosticsPerRule: 512,
  diagnosticTitleLength: 120,
  diagnosticMessageLength: 600,
  diagnosticMessageKeyLength: 120,
  diagnosticEvidenceItems: 16,
  diagnosticEvidenceIdLength: 240,
  diagnosticEvidenceLabelLength: 120,
  diagnosticEvidenceValueLength: 240,
  diagnosticTraceItems: 64,
  diagnosticTraceReasonLength: 120,
  diagnosticStructuredRefs: 32,
  diagnosticStructuredRefLength: 240,
  subjectVoiceIds: 8,
  subjectNoteIds: 32,
  subjectChordIds: 16,
  subjectSpanIds: 16,
  ruleStates: 512,
  ruleStateIdLength: 128,
  ruleStatePayloadBytes: 16 * 1024,
} as const);
