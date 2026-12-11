import { RULE_CATALOG } from "../harmony/catalog/entries";
import type { RuleSeverity } from "../harmony/types";
import { defaultVoiceRanges } from "./session";
import { VOICE_ORDER, type VoiceId } from "./ids";

/**
 * 规则配置档案。
 * 与源项目 `RuleProfile` 的差别：去掉 `external[]` 与 `catalogRevision`（V1 不跑外置规则），
 * 保留 `profileVersion: 2`、逐条严重度、四声部音域、严格四部织体开关。
 */

export const RULE_PROFILE_VERSION = 2;
export const PORTABLE_PROFILE_KIND = "mj-satb-rule-profile";
export const PORTABLE_PROFILE_FORMAT_VERSION = 1;

export interface RuleInstanceSettings {
  severity: RuleSeverity;
  enabled: boolean;
}

export interface SharedHarmonySettings {
  voiceRanges: Record<VoiceId, { minMidi: number; maxMidi: number }>;
  strictFourPartTexture: boolean;
}

export interface RuleProfile {
  profileVersion: typeof RULE_PROFILE_VERSION;
  title: string;
  updatedAt: string;
  shared: SharedHarmonySettings;
  builtin: Record<string, RuleInstanceSettings>;
}

export interface PortableRuleProfile {
  kind: typeof PORTABLE_PROFILE_KIND;
  formatVersion: typeof PORTABLE_PROFILE_FORMAT_VERSION;
  profile: RuleProfile;
}

export function defaultRuleSettings(
  severity: RuleSeverity,
): RuleInstanceSettings {
  return { severity, enabled: severity !== "off" };
}

export function createDefaultRuleProfile(now: Date = new Date()): RuleProfile {
  return {
    profileVersion: RULE_PROFILE_VERSION,
    title: "Default",
    updatedAt: now.toISOString(),
    shared: {
      voiceRanges: defaultVoiceRanges(),
      strictFourPartTexture: true,
    },
    builtin: Object.fromEntries(
      RULE_CATALOG.map((entry) => [
        entry.id,
        defaultRuleSettings(entry.defaultSeverity),
      ]),
    ),
  };
}

const SEVERITIES: readonly RuleSeverity[] = [
  "error",
  "warning",
  "suggestion",
  "off",
];

function isSeverity(value: unknown): value is RuleSeverity {
  return (
    typeof value === "string" &&
    (SEVERITIES as readonly string[]).includes(value)
  );
}

function normalizeRanges(value: unknown): SharedHarmonySettings["voiceRanges"] {
  const ranges = defaultVoiceRanges();
  if (!value || typeof value !== "object") return ranges;
  for (const voice of VOICE_ORDER) {
    const candidate = (value as Record<string, unknown>)[voice];
    if (!candidate || typeof candidate !== "object") continue;
    const minMidi = (candidate as { minMidi?: unknown }).minMidi;
    const maxMidi = (candidate as { maxMidi?: unknown }).maxMidi;
    if (
      typeof minMidi === "number" &&
      typeof maxMidi === "number" &&
      Number.isInteger(minMidi) &&
      Number.isInteger(maxMidi) &&
      minMidi >= 0 &&
      maxMidi <= 127 &&
      maxMidi > minMidi
    ) {
      ranges[voice] = { minMidi, maxMidi };
    }
  }
  return ranges;
}

/** 合并磁盘数据/导入档案：未知规则 id 丢弃，缺失规则按目录默认值补齐。 */
export function normalizeRuleProfile(
  value: unknown,
  now: Date = new Date(),
): RuleProfile {
  const base = createDefaultRuleProfile(now);
  if (!value || typeof value !== "object") return base;
  const raw = value as Partial<RuleProfile>;
  const builtin: Record<string, RuleInstanceSettings> = { ...base.builtin };
  if (raw.builtin && typeof raw.builtin === "object") {
    for (const entry of RULE_CATALOG) {
      const candidate = raw.builtin[entry.id];
      if (!candidate || typeof candidate !== "object") continue;
      const severity = (candidate as RuleInstanceSettings).severity;
      if (!isSeverity(severity)) continue;
      builtin[entry.id] = {
        severity,
        enabled:
          typeof (candidate as RuleInstanceSettings).enabled === "boolean"
            ? (candidate as RuleInstanceSettings).enabled && severity !== "off"
            : severity !== "off",
      };
    }
  }
  return {
    profileVersion: RULE_PROFILE_VERSION,
    title:
      typeof raw.title === "string" && raw.title.trim()
        ? raw.title
        : base.title,
    updatedAt: now.toISOString(),
    shared: {
      voiceRanges: normalizeRanges(
        (raw.shared as SharedHarmonySettings | undefined)?.voiceRanges,
      ),
      strictFourPartTexture:
        typeof raw.shared?.strictFourPartTexture === "boolean"
          ? raw.shared.strictFourPartTexture
          : base.shared.strictFourPartTexture,
    },
    builtin,
  };
}

export function setRuleSeverity(
  profile: RuleProfile,
  ruleId: string,
  severity: RuleSeverity,
): RuleProfile {
  const current = profile.builtin[ruleId];
  if (!current) return profile;
  return {
    ...profile,
    updatedAt: new Date().toISOString(),
    builtin: {
      ...profile.builtin,
      [ruleId]: { severity, enabled: severity !== "off" },
    },
  };
}

export function setSharedSettings(
  profile: RuleProfile,
  patch: Partial<SharedHarmonySettings>,
): RuleProfile {
  return {
    ...profile,
    updatedAt: new Date().toISOString(),
    shared: {
      ...profile.shared,
      ...patch,
      voiceRanges: patch.voiceRanges
        ? normalizeRanges(patch.voiceRanges)
        : profile.shared.voiceRanges,
    },
  };
}

export function exportPortableProfile(
  profile: RuleProfile,
): PortableRuleProfile {
  return {
    kind: PORTABLE_PROFILE_KIND,
    formatVersion: PORTABLE_PROFILE_FORMAT_VERSION,
    profile,
  };
}

export type ProfileImportResult =
  | { ok: true; profile: RuleProfile }
  | { ok: false; reason: "kind" | "format" | "shape" };

export function importPortableProfile(
  value: unknown,
  now: Date = new Date(),
): ProfileImportResult {
  if (!value || typeof value !== "object")
    return { ok: false, reason: "shape" };
  const portable = value as Partial<PortableRuleProfile>;
  if (portable.kind !== PORTABLE_PROFILE_KIND)
    return { ok: false, reason: "kind" };
  if (portable.formatVersion !== PORTABLE_PROFILE_FORMAT_VERSION)
    return { ok: false, reason: "format" };
  if (!portable.profile || typeof portable.profile !== "object")
    return { ok: false, reason: "shape" };
  return { ok: true, profile: normalizeRuleProfile(portable.profile, now) };
}
