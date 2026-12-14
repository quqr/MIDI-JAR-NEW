import { defineStore } from "pinia";
import { computed, shallowRef } from "vue";
import { createPersisted } from "@/helpers/persist";
import { createLogger } from "@/utils/logger";
import {
  createDefaultRuleProfile,
  exportPortableProfile,
  importPortableProfile,
  normalizeRuleProfile,
  setRuleSeverity,
  setSharedSettings,
  type RuleProfile,
  type SharedHarmonySettings,
} from "@/domain/satb/model/ruleProfile";
import type { RuleSeverity } from "@/domain/satb/harmony/types";

const logger = createLogger("SatbRuleProfile");
const STORAGE_KEY = "midi-jar-satb-rule-profile";
const PROFILE_VERSION = 2;

const persisted = createPersisted<RuleProfile>({
  key: STORAGE_KEY,
  version: PROFILE_VERSION,
  defaults: () => createDefaultRuleProfile(),
  merge: (_defaults, data) => normalizeRuleProfile(data),
});

export type ProfileImportError = {
  reason: "kind" | "format" | "shape" | "json";
};

export const useSatbRuleProfileStore = defineStore("satbRuleProfile", () => {
  const loaded = persisted.load();
  if (loaded.source === "reset")
    logger.warn("规则档案无法迁移，已回落默认档案");

  const profile = shallowRef<RuleProfile>(loaded.value);
  if (loaded.source === "empty") {
    persisted.save(loaded.value);
    persisted.flush();
  }

  const severityOf = computed(
    () => (ruleId: string) => profile.value.builtin[ruleId]?.severity ?? "off",
  );

  function persist(next: RuleProfile) {
    profile.value = next;
    persisted.save(next);
  }

  function setSeverity(ruleId: string, severity: RuleSeverity): void {
    persist(setRuleSeverity(profile.value, ruleId, severity));
  }

  function updateShared(patch: Partial<SharedHarmonySettings>): void {
    persist(setSharedSettings(profile.value, patch));
  }

  function replaceProfile(next: RuleProfile): void {
    persist(normalizeRuleProfile(next));
  }

  function resetProfile(): void {
    persist(createDefaultRuleProfile());
  }

  function exportJson(): string {
    return JSON.stringify(exportPortableProfile(profile.value), null, 2);
  }

  function importJson(
    text: string,
  ): { ok: true } | { ok: false; error: ProfileImportError } {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, error: { reason: "json" } };
    }
    const result = importPortableProfile(parsed);
    if (!result.ok) return { ok: false, error: { reason: result.reason } };
    persist(result.profile);
    return { ok: true };
  }

  function flush(): void {
    persisted.flush();
  }

  return {
    profile,
    severityOf,
    setSeverity,
    updateShared,
    replaceProfile,
    resetProfile,
    exportJson,
    importJson,
    flush,
  };
});
