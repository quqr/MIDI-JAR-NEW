import { describe, expect, it } from "vitest";
import { getChord } from "@tonaljs/chord";
import {
  ALL_CATALOG_TYPES,
  CHORD_CATALOG,
  catalogTypesFor,
  constructionTierOf,
  getCatalogEntry,
} from "@/utils/chordQuiz/catalog";
import {
  AVOID_REASON_KEYS,
  CHORD_RULES,
  DEGREE_SEMITONE,
  pitchClassesForDegrees,
  prettyDegree,
  resolveChordRule,
  typesWithAvoid,
} from "@/utils/chordQuiz/chordRules";
import { getDifficultyTypes } from "@/utils/chordQuiz/difficulties";

describe("CHORD_CATALOG", () => {
  it("43 类且 type / nameKey 唯一", () => {
    expect(CHORD_CATALOG).toHaveLength(43);
    const types = new Set(CHORD_CATALOG.map((e) => e.type));
    const keys = new Set(CHORD_CATALOG.map((e) => e.nameKey));
    expect(types.size).toBe(43);
    expect(keys.size).toBe(43);
  });

  it("每类都能被 tonal 解析，且实际音数与 degrees 一致", () => {
    for (const entry of CHORD_CATALOG) {
      const chord = getChord(entry.type, "C");
      expect(chord.empty, entry.type).toBe(false);
      expect(chord.notes.length, entry.type).toBe(entry.degrees.length);
      expect(getCatalogEntry(entry.type)?.nameKey).toBe(entry.nameKey);
    }
  });

  it("识别题三档数量为 8 / 13 / 22", () => {
    expect(catalogTypesFor("recognition", "easy")).toHaveLength(8);
    expect(catalogTypesFor("recognition", "intermediate")).toHaveLength(13);
    expect(catalogTypesFor("recognition", "expert")).toHaveLength(22);
  });

  it("构成题按实际音数分档，三档互斥且并集为全目录", () => {
    const union = new Set<string>();
    for (const difficulty of ["easy", "intermediate", "expert"] as const) {
      const list = catalogTypesFor("construction", difficulty);
      expect(list.length, difficulty).toBeGreaterThan(0);
      for (const type of list) {
        expect(constructionTierOf(type), type).toBe(difficulty);
        expect(union.has(type), type).toBe(false);
        union.add(type);
      }
    }
    expect(union.size).toBe(ALL_CATALOG_TYPES.length);
    expect(getDifficultyTypes("construction", "easy")).toEqual(
      catalogTypesFor("construction", "easy"),
    );
  });
});

describe("CHORD_RULES 不变量", () => {
  it("目录每类都有规则，且规则没有多余项", () => {
    const ruleTypes = Object.keys(CHORD_RULES);
    expect(ruleTypes).toHaveLength(43);
    for (const type of ALL_CATALOG_TYPES) {
      expect(resolveChordRule(type), type).toBeTruthy();
    }
    expect(new Set(ruleTypes)).toEqual(new Set(ALL_CATALOG_TYPES));
  });

  it("keep / omit 不交且并集恰为非根音构成音", () => {
    for (const entry of CHORD_CATALOG) {
      const rule = resolveChordRule(entry.type)!;
      const nonRoot = entry.degrees.filter((d) => d !== "1");
      const keep = new Set(rule.keep);
      const omit = new Set(rule.omit);
      for (const degree of keep) {
        expect(omit.has(degree), `${entry.type}:${degree}`).toBe(false);
        expect(nonRoot, `${entry.type}:${degree}`).toContain(degree);
      }
      for (const degree of omit) {
        expect(nonRoot, `${entry.type}:${degree}`).toContain(degree);
      }
      expect(keep.size + omit.size, entry.type).toBe(nonRoot.length);
    }
  });

  it("avoid 与构成音不相交，且有 avoid 时带原因", () => {
    for (const entry of CHORD_CATALOG) {
      const rule = resolveChordRule(entry.type)!;
      const degrees = new Set(entry.degrees);
      for (const degree of rule.avoid) {
        expect(degrees.has(degree), `${entry.type}:${degree}`).toBe(false);
        expect(
          DEGREE_SEMITONE[degree],
          `${entry.type}:${degree}`,
        ).toBeDefined();
      }
      if (rule.avoid.length > 0) {
        expect(rule.avoidReason, entry.type).toBeTruthy();
        expect(AVOID_REASON_KEYS[rule.avoidReason!]).toContain("quiz.rules.");
      } else {
        expect(rule.avoidReason, entry.type).toBeUndefined();
      }
    }
    expect(typesWithAvoid().length).toBeGreaterThan(0);
  });

  it("rootOmittable：仅音数 > 3 时为 true", () => {
    for (const entry of CHORD_CATALOG) {
      expect(resolveChordRule(entry.type)!.rootOmittable, entry.type).toBe(
        entry.degrees.length > 3,
      );
    }
  });
});

describe("音级工具", () => {
  it("pitchClassesForDegrees 按半音偏移并升序去重", () => {
    expect(pitchClassesForDegrees(0, ["1", "3", "5"])).toEqual([0, 4, 7]);
    expect(pitchClassesForDegrees(2, ["1", "b3", "b5", "b7"])).toEqual([
      0, 2, 5, 8,
    ]);
    expect(pitchClassesForDegrees(0, ["b3", "#9"])).toEqual([3]);
  });

  it("prettyDegree 转换升降号", () => {
    expect(prettyDegree("b3")).toBe("♭3");
    expect(prettyDegree("#11")).toBe("♯11");
    expect(prettyDegree("5")).toBe("5");
  });
});
