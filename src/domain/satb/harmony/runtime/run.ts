import type { RuleProfile } from "../../model/ruleProfile";
import type { SatbSession } from "../../model/session";
import { RULE_CATALOG } from "../catalog/entries";
import type { RuleRunResult, RuleSkip } from "../types";

/**
 * 规则执行入口（V1 骨架）。
 *
 * 目录里 67 条规则全部标记 `not-ported`，因此这里只产出结构化 skip，不产出诊断。
 * 这样「没有诊断」与「规则没跑」在调试面板里可以区分，后续按组移植时把
 * `status` 翻成 `ported` 并接上执行器即可，无需改 UI 语义。
 */

export interface RunHarmonyOptions {
  session: SatbSession;
  profile: RuleProfile;
  revision: number;
}

export function runHarmonyRules({
  profile,
  revision,
}: RunHarmonyOptions): RuleRunResult {
  const skips: RuleSkip[] = [];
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
    }
  }
  return { diagnostics: [], skips, revision };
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
