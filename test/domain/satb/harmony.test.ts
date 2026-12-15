import { describe, expect, it } from "vitest";
import { createEmptySession } from "@/domain/satb/model/session";
import {
  CATALOG_SIZE,
  PORTED_RULE_COUNT,
  RULE_CATALOG,
  RULE_CATALOG_BY_ID,
  RULE_CATALOG_BY_NUMBER,
  groupCatalog,
  matchesCatalogQuery,
} from "@/domain/satb/harmony/catalog";
import {
  runHarmonyRules,
  summarizeSkips,
} from "@/domain/satb/harmony/runtime/run";
import {
  createDefaultRuleProfile,
  exportPortableProfile,
  importPortableProfile,
  normalizeRuleProfile,
  setRuleSeverity,
} from "@/domain/satb/model/ruleProfile";

describe("规则目录", () => {
  it("条目数量、编号与 id 唯一", () => {
    expect(CATALOG_SIZE).toBe(67);
    expect(new Set(RULE_CATALOG.map((entry) => entry.catalogNumber)).size).toBe(
      67,
    );
    expect(new Set(RULE_CATALOG.map((entry) => entry.id)).size).toBe(67);
    expect(RULE_CATALOG_BY_ID.size).toBe(67);
    expect(RULE_CATALOG_BY_NUMBER.get("C.2")?.id).toBe(
      "voice-leading.parallel-fifths",
    );
  });

  it("目录按移植进度标注状态，分组覆盖 11 个组", () => {
    // A 组（A.1–A.5）与 B 组除 B.3/B.4 外已移植，其余条目仍为 not-ported。
    expect(PORTED_RULE_COUNT).toBe(10);
    expect(
      RULE_CATALOG.filter((entry) => entry.status === "ported").map(
        (entry) => entry.catalogNumber,
      ),
    ).toEqual([
      "A.1",
      "A.2",
      "A.3",
      "A.4",
      "A.5",
      "B.1",
      "B.2",
      "B.5",
      "B.6",
      "B.7",
    ]);
    expect(groupCatalog()).toHaveLength(11);
    expect(
      groupCatalog().reduce((sum, group) => sum + group.entries.length, 0),
    ).toBe(67);
  });

  it("编号/ID/名称都可检索", () => {
    const entry = RULE_CATALOG_BY_NUMBER.get("A.1")!;
    expect(matchesCatalogQuery(entry, "A.1", "超出建议音域")).toBe(true);
    expect(matchesCatalogQuery(entry, "voice.range", "超出建议音域")).toBe(
      true,
    );
    expect(matchesCatalogQuery(entry, "音域", "超出建议音域")).toBe(true);
    expect(matchesCatalogQuery(entry, "D.9", "超出建议音域")).toBe(false);
    expect(matchesCatalogQuery(entry, "", "超出建议音域")).toBe(true);
  });
});

describe("规则档案", () => {
  it("默认档案覆盖全部规则并保留目录默认严重度", () => {
    const profile = createDefaultRuleProfile();
    expect(profile.profileVersion).toBe(2);
    expect(Object.keys(profile.builtin)).toHaveLength(67);
    expect(profile.builtin["voice.range"].severity).toBe("warning");
    expect(profile.builtin["voice.crossing"].severity).toBe("error");
    expect(profile.builtin["melody.leap-recovery"]).toMatchObject({
      severity: "off",
      enabled: false,
    });
  });

  it("归一化丢弃未知规则并补齐缺失规则", () => {
    const profile = normalizeRuleProfile({
      builtin: {
        "voice.range": { severity: "error", enabled: true },
        ghost: { severity: "error" },
      },
      shared: { strictFourPartTexture: false },
    });
    expect(profile.builtin["voice.range"].severity).toBe("error");
    expect(profile.builtin.ghost).toBeUndefined();
    expect(Object.keys(profile.builtin)).toHaveLength(67);
    expect(profile.shared.strictFourPartTexture).toBe(false);
  });

  it("设置严重度会同步开关，off 视为关闭", () => {
    const profile = setRuleSeverity(
      createDefaultRuleProfile(),
      "voice.range",
      "off",
    );
    expect(profile.builtin["voice.range"]).toMatchObject({
      severity: "off",
      enabled: false,
    });
    expect(setRuleSeverity(profile, "missing", "error")).toBe(profile);
  });

  it("便携档案可导出导入，拒绝错误 kind/format", () => {
    const exported = exportPortableProfile(createDefaultRuleProfile());
    expect(exported.kind).toBe("mj-satb-rule-profile");
    const imported = importPortableProfile(
      JSON.parse(JSON.stringify(exported)),
    );
    expect(imported.ok).toBe(true);
    if (!imported.ok) return;
    expect(Object.keys(imported.profile.builtin)).toHaveLength(67);

    expect(importPortableProfile({ ...exported, kind: "other" })).toEqual({
      ok: false,
      reason: "kind",
    });
    expect(importPortableProfile({ ...exported, formatVersion: 99 })).toEqual({
      ok: false,
      reason: "format",
    });
  });
});

describe("规则运行骨架", () => {
  it("空会话下跳过项只有未移植条目与默认关闭的规则", () => {
    const result = runHarmonyRules({
      session: createEmptySession(),
      profile: createDefaultRuleProfile(),
      revision: 3,
    });
    expect(result.diagnostics).toEqual([]);
    // B.6 默认严重度是 off：已移植但默认关闭，因此计入 disabled 而不是 not-ported。
    expect(
      result.skips
        .filter((skip) => skip.reason === "disabled")
        .map((skip) => skip.catalogNumber),
    ).toEqual(["B.6"]);
    expect(result.skips).toHaveLength(CATALOG_SIZE - PORTED_RULE_COUNT + 1);
    expect(result.revision).toBe(3);
    expect(summarizeSkips(result.skips)).toEqual({
      "not-ported": CATALOG_SIZE - PORTED_RULE_COUNT,
      disabled: 1,
      "missing-context": 0,
    });
  });
});
