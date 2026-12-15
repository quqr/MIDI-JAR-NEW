import type { RuleProfile } from "../../model/ruleProfile";
import { VOICE_ORDER } from "../../model/ids";
import type { SatbSession } from "../../model/session";
import { RULE_CATALOG, RULE_CATALOG_BY_ID } from "../catalog/entries";
import { normalizeRuleConfig } from "../rules/configSchema";
import { BUILTIN_HARMONY_RULES } from "../rules/groups";
import type {
  HarmonyDiagnostic as EngineDiagnostic,
  RuntimeRuleSeverities,
} from "../rules/definitions";
import type { RuleConfig } from "../rules/types";
import { runRulesSynchronously } from "./engine";
import type { RuleDiagnostic, RuleRunResult, RuleSkip } from "../types";

/**
 * 规则执行入口（UI 侧适配）。
 *
 * 目录里 `status === "not-ported"` 的条目只产结构化 skip；已移植条目交给
 * `runtime/engine` 真实执行，再把引擎结果投影成 UI 用的轻量类型：
 * 诊断只保留渲染需要的字段（`catalogNumber` 由目录补齐），
 * 引擎的跳过原因统一折叠成 `missing-context`（明细留在调试面板）。
 */

export interface RunHarmonyOptions {
  session: SatbSession;
  profile: RuleProfile;
  revision: number;
}

function voiceRangeConfigs(profile: RuleProfile): Record<string, RuleConfig> {
  const definition = BUILTIN_HARMONY_RULES.find(
    (rule) => rule.id === "voice.range",
  );
  if (!definition) return {};
  const shared = Object.fromEntries(
    VOICE_ORDER.map((voiceId) => [
      voiceId,
      { ...profile.shared.voiceRanges[voiceId] },
    ]),
  );
  // 会话共享的音域设置就是该规则的配置来源；越界值在此被规范化回默认。
  return { "voice.range": normalizeRuleConfig(definition, shared).config };
}

function toRuleDiagnostic(item: EngineDiagnostic): RuleDiagnostic {
  const params: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(item.params)) {
    params[key] = typeof value === "boolean" ? String(value) : value;
  }
  return {
    id: item.id,
    ruleId: item.ruleId,
    catalogNumber: RULE_CATALOG_BY_ID.get(item.ruleId)?.catalogNumber ?? "",
    severity: item.severity,
    tick: item.tick,
    endTick: item.endTick,
    noteIds: [...item.noteIds],
    messageKey: item.messageKey,
    params,
  };
}

export function runHarmonyRules({
  session,
  profile,
  revision,
}: RunHarmonyOptions): RuleRunResult {
  const skips: RuleSkip[] = [];
  const severities: RuntimeRuleSeverities = {};
  const enabledIds = new Set<string>();

  for (const entry of RULE_CATALOG) {
    if (entry.status === "not-ported") {
      skips.push({
        ruleId: entry.id,
        catalogNumber: entry.catalogNumber,
        reason: "not-ported",
      });
      continue;
    }
    const settings = profile.builtin[entry.id];
    if (!settings || !settings.enabled || settings.severity === "off") {
      skips.push({
        ruleId: entry.id,
        catalogNumber: entry.catalogNumber,
        reason: "disabled",
      });
      continue;
    }
    severities[entry.id] = settings.severity;
    enabledIds.add(entry.id);
  }

  if (enabledIds.size === 0) return { diagnostics: [], skips, revision };

  const definitions = BUILTIN_HARMONY_RULES.filter((rule) =>
    enabledIds.has(rule.id),
  );
  const result = runRulesSynchronously(
    definitions,
    session,
    severities,
    revision,
    voiceRangeConfigs(profile),
  );
  for (const skipped of result.skippedRules) {
    skips.push({
      ruleId: skipped.ruleId,
      catalogNumber:
        RULE_CATALOG_BY_ID.get(skipped.ruleId)?.catalogNumber ?? "",
      reason: "missing-context",
    });
  }
  return {
    diagnostics: result.diagnostics.map(toRuleDiagnostic),
    skips,
    revision: result.revision,
  };
}

export function summarizeSkips(skips: readonly RuleSkip[]) {
  const counts: Record<RuleSkip["reason"], number> = {
    "not-ported": 0,
    disabled: 0,
    "missing-context": 0,
  };
  for (const skip of skips) counts[skip.reason] += 1;
  return counts;
}
