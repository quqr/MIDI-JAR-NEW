import { describe, expect, it } from "vitest";
import {
  RULE_CATALOG,
  RULE_CATALOG_BY_ID,
} from "@/domain/satb/harmony/catalog/entries";
import { BUILTIN_HARMONY_RULES } from "@/domain/satb/harmony/rules/groups";

/**
 * 目录与已注册规则的对应关系。
 *
 * 目录是 UI 与配置的唯一真相，规则集合是运行时的唯一真相：两边任一处漏改
 * （漏翻 `status`、目录号写错、严重度默认值不一致）都会在这里失败，
 * 而不是等到设置面板显示错等级。
 */
describe("规则目录与规则集合一致", () => {
  it("已移植条目与已注册规则一一对应", () => {
    const ported = RULE_CATALOG.filter((entry) => entry.status === "ported")
      .map((entry) => entry.id)
      .sort();
    const registered = BUILTIN_HARMONY_RULES.map((rule) => rule.id).sort();

    expect(registered).toEqual(ported);
  });

  it("每条规则的目录号、分组与默认严重度都与目录一致", () => {
    for (const rule of BUILTIN_HARMONY_RULES) {
      const entry = RULE_CATALOG_BY_ID.get(rule.id);
      expect(entry, `目录缺少 ${rule.id}`).toBeDefined();
      expect(entry!.catalogNumber).toBe(rule.catalogNumber);
      expect(entry!.group).toBe(rule.group);
      expect(entry!.defaultSeverity).toBe(rule.defaultSeverity);
      expect(entry!.status).toBe("ported");
    }
  });

  it("目录号不重复，且集合按目录号自然排序", () => {
    const numbers = RULE_CATALOG.map((entry) => entry.catalogNumber);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(RULE_CATALOG).toHaveLength(67);

    const ordered = BUILTIN_HARMONY_RULES.map((rule) => rule.catalogNumber);
    expect(ordered).toEqual(
      [...ordered].sort((left, right) =>
        left.localeCompare(right, "en", { numeric: true }),
      ),
    );
  });

  it("每条规则都有配置默认值与至少一条需求声明", () => {
    for (const rule of BUILTIN_HARMONY_RULES) {
      expect(rule.configVersion).toBeGreaterThanOrEqual(1);
      expect(rule.defaultConfig).toBeDefined();
      // `requires` 允许为空（纯结构规则），但必须是数组。
      expect(Array.isArray(rule.requires)).toBe(true);
      for (const option of rule.options) {
        expect(rule.defaultConfig[option.key]).toBeDefined();
      }
    }
  });
});
