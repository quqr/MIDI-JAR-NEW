import { describe, expect, it } from "vitest";
import {
  CLOSED_PHRASE_SYNCOPATION,
  MAX_RULE_CONFIG_ENTRIES,
  defaultConfigFromOptions,
  normalizeExceptionPolicy,
  normalizeRuleConfig,
  parseRuleConfig,
  parseRuleExceptionPolicy,
} from "@/domain/satb/harmony/rules/configSchema";
import { compareDiagnosticSeverity } from "@/domain/satb/harmony/rules/severity";
import { RULE_RUNTIME_LIMITS } from "@/domain/satb/harmony/rules/limits";
import type { RuleOptionDefinition } from "@/domain/satb/harmony/rules/types";

/**
 * 规则基座：配置 schema 与严重度顺序。
 * 来源：SATB-Master `harmony/rules/configSchema.ts` 与 `policy/severity.ts` 的契约。
 */

const options: readonly RuleOptionDefinition[] = [
  {
    kind: "integer",
    key: "maxLeap",
    label: "最大跳进",
    description: "旋律允许的最大音程",
    section: "threshold",
    required: false,
    defaultValue: 12,
    min: 1,
    max: 24,
  },
  {
    kind: "enum",
    key: "mode",
    label: "检查模式",
    description: "严格或放松",
    section: "general",
    required: false,
    defaultValue: "strict",
    values: [
      { value: "strict", label: "严格" },
      { value: "relaxed", label: "放松" },
    ],
  },
  {
    kind: "pitch-range",
    key: "range",
    label: "音域",
    description: "允许的音域",
    section: "threshold",
    required: false,
    defaultValue: { minMidi: 60, maxMidi: 81 },
  },
  CLOSED_PHRASE_SYNCOPATION,
];

describe("规则配置 schema", () => {
  it("默认配置由选项默认值推导，包含教学开关", () => {
    expect(defaultConfigFromOptions(options)).toEqual({
      maxLeap: 12,
      mode: "strict",
      range: { minMidi: 60, maxMidi: 81 },
      "check-closed-ending": false,
    });
  });

  it("缺省项补默认值，非法值按原因记录修复", () => {
    const { config, repairs } = normalizeRuleConfig(
      { options, defaultConfig: defaultConfigFromOptions(options) },
      {
        maxLeap: 99,
        mode: "unknown",
        range: { minMidi: 80, maxMidi: 60 },
        extra: 1,
      },
    );

    expect(config).toMatchObject({
      maxLeap: 12,
      mode: "strict",
      range: { minMidi: 60, maxMidi: 81 },
    });
    expect(repairs.map((repair) => [repair.key, repair.reason])).toEqual([
      ["extra", "unknown"],
      ["maxLeap", "range"],
      ["mode", "enum"],
      ["range", "relation"],
    ]);
  });

  it("未提供输入时不产生修复记录，只回默认值", () => {
    const { config, repairs } = normalizeRuleConfig(
      { options, defaultConfig: defaultConfigFromOptions(options) },
      undefined,
    );
    expect(repairs).toEqual([]);
    expect(config.maxLeap).toBe(12);
  });

  it("持久化边界拒绝越界值与超量条目", () => {
    expect(parseRuleConfig({ maxLeap: 12, mode: "strict" })).toEqual({
      maxLeap: 12,
      mode: "strict",
    });
    expect(
      parseRuleConfig({ range: { minMidi: 40, maxMidi: 200 } }),
    ).toBeUndefined();
    expect(parseRuleConfig({ duration: { value: 2, unit: "beats" } })).toEqual({
      duration: { value: 2, unit: "beats" },
    });
    const tooMany = Object.fromEntries(
      Array.from({ length: MAX_RULE_CONFIG_ENTRIES + 1 }, (_, index) => [
        `k${index}`,
        0,
      ]),
    );
    expect(parseRuleConfig(tooMany)).toBeUndefined();
  });

  it("例外策略只保留已声明且模式合法的语境", () => {
    const raw = { cadence: "exempt", sequence: "downgrade", bogus: "exempt" };
    expect(parseRuleExceptionPolicy(raw)).toBeUndefined();
    expect(normalizeExceptionPolicy(["cadence"], raw)).toEqual({
      cadence: "exempt",
    });
    expect(
      normalizeExceptionPolicy(["cadence"], { cadence: "nonsense" }),
    ).toEqual({});
  });
});

describe("诊断严重度", () => {
  it("按 error > warning > suggestion 排序", () => {
    const values = ["suggestion", "error", "warning"] as const;
    expect([...values].sort(compareDiagnosticSeverity)).toEqual([
      "error",
      "warning",
      "suggestion",
    ]);
  });

  it("运行时上限是冻结常量", () => {
    expect(Object.isFrozen(RULE_RUNTIME_LIMITS)).toBe(true);
    expect(RULE_RUNTIME_LIMITS.diagnosticsPerRule).toBeGreaterThan(0);
  });
});
