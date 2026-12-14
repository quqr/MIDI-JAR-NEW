import { describe, expect, it } from "vitest";
import {
  FUNCTIONAL_BASE_DEFINITIONS,
  FUNCTIONAL_TARGET_OPTIONS,
  applyCadenceRole,
  applyFunctionalDefinition,
  applyFunctionalForm,
  chordFormFromDraft,
  effectiveFunctionalDesignation,
  functionalBaseIdFromDraft,
  functionalDefinition,
  functionalDefinitionSupportsMode,
  functionalScopeForForm,
  inferredFunctionalDefinition,
  inversionFigures,
  targetFunctionalLabel,
} from "@/domain/satb/model/function";
import {
  functionalTargetForDegree,
  semanticsFromChordDraft,
  type ChordDraft,
} from "@/domain/satb/model/chord";

const C_MAJOR = { tonic: { step: "C", alter: 0 }, mode: "major" } as const;
const A_MINOR = { tonic: { step: "A", alter: 0 }, mode: "minor" } as const;

function draft(overrides: Partial<ChordDraft> = {}): ChordDraft {
  return {
    degree: 1,
    degreeAlteration: 0,
    quality: "major",
    inversion: 0,
    localKey: C_MAJOR,
    source: "manual",
    confidence: "certain",
    ...overrides,
  };
}

describe("功能定义表", () => {
  it("包含 20 条基础功能（含四个增六和弦）", () => {
    expect(FUNCTIONAL_BASE_DEFINITIONS).toHaveLength(20);
    const ids = FUNCTIONAL_BASE_DEFINITIONS.map((item) => item.id);
    expect(ids).toContain("K46");
    expect(ids).toContain("Ger+6");
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("终止四六固定第二转位且标记为 cadential64", () => {
    const k46 = functionalDefinition("K46");
    expect(k46.fixedInversion).toBe(2);
    expect(k46.designation.kind).toBe("cadential64");
    expect(k46.quality("major", "triad")).toBe("major");
    expect(k46.quality("minor", "triad")).toBe("minor");
  });

  it("DD++43 只在大调成立", () => {
    const definition = functionalDefinition("DD++43");
    expect(functionalDefinitionSupportsMode(definition, "major")).toBe(true);
    expect(functionalDefinitionSupportsMode(definition, "minor")).toBe(false);
  });

  it("形态可以覆盖作用域：S7 属 C 类，S 三和弦属 A 类", () => {
    const s = functionalDefinition("S");
    expect(functionalScopeForForm(s, "triad")).toBe("A");
    expect(functionalScopeForForm(s, "seventh")).toBe("C");
  });

  it("目标选项覆盖 II/III/IV/VI 级", () => {
    expect(FUNCTIONAL_TARGET_OPTIONS.map((item) => item.id)).toEqual([
      "SII",
      "DTIII",
      "S",
      "TSVI",
    ]);
  });
});

describe("草稿与功能定义互转", () => {
  it("按七音/九音识别形态", () => {
    expect(chordFormFromDraft(draft())).toBe("triad");
    expect(chordFormFromDraft(draft({ quality: "dominant7" }))).toBe("seventh");
    expect(chordFormFromDraft(draft({ extensions: [9] }))).toBe("ninth");
  });

  it("应用 K46 会重写级数、转位与语义角色", () => {
    const applied = applyFunctionalDefinition(
      draft({ degree: 5, inversion: 3 }),
      functionalDefinition("K46"),
      "major",
    );
    expect(applied.degree).toBe(1);
    expect(applied.inversion).toBe(2);
    expect(applied.cadenceRole).toBe("cadential64");
    expect(applied.designation?.kind).toBe("cadential64");
  });

  it("小调使用 minorDegreeAlteration（导音级升号）", () => {
    const applied = applyFunctionalDefinition(
      draft({ localKey: A_MINOR }),
      functionalDefinition("DVII"),
      "minor",
    );
    expect(applied.degree).toBe(7);
    expect(applied.degreeAlteration).toBe(1);
    expect(applied.quality).toBe("diminished");
  });

  it("反向识别：应用后的草稿能回到原来的功能 id", () => {
    for (const id of ["T", "t", "SII", "D", "K46", "N6", "DD"] as const) {
      const mode = id === "t" ? "minor" : "major";
      const applied = applyFunctionalDefinition(
        draft({ localKey: mode === "minor" ? A_MINOR : C_MAJOR }),
        functionalDefinition(id),
        mode,
      );
      expect(functionalBaseIdFromDraft(applied, mode)).toBe(id);
    }
  });

  it("切换形态只改性质与转位上限，不动级数", () => {
    const seventh = applyFunctionalForm(
      draft(),
      functionalDefinition("D"),
      "seventh",
      "major",
    );
    expect(seventh.quality).toBe("dominant7");
    // 形态只改性质与转位上限；级数由 applyFunctionalDefinition 负责
    expect(seventh.degree).toBe(1);
    const ninth = applyFunctionalForm(
      draft({ inversion: 3 }),
      functionalDefinition("D"),
      "ninth",
      "major",
    );
    expect(ninth.extensions).toEqual([9]);
    expect(ninth.inversion).toBe(0);
  });

  it("终止式角色从 cadential64 撤回时回到主和弦", () => {
    const k46 = applyCadenceRole(draft(), "cadential64", "major");
    expect(k46.designation?.kind).toBe("cadential64");
    const tonic = applyCadenceRole(k46, undefined, "major");
    expect(tonic.degree).toBe(1);
    expect(tonic.designation?.kind).toBe("primary");
  });
});

describe("有效功能标记", () => {
  it("显式标记优先，缺失时按写法推断", () => {
    const explicit = semanticsFromChordDraft(
      applyFunctionalDefinition(draft(), functionalDefinition("SII"), "major"),
    );
    expect(
      effectiveFunctionalDesignation(explicit, "minor")?.primaryFunction,
    ).toBe("subdominant");

    const assertion = semanticsFromChordDraft(
      draft({ degree: 5, quality: "dominant7" }),
    );
    expect(
      effectiveFunctionalDesignation(assertion, "dominant7")?.primaryFunction,
    ).toBe("dominant");
  });

  it("cadential64 语义直接视为 K46", () => {
    const semantics = semanticsFromChordDraft({
      ...draft(),
      cadenceRole: "cadential64",
    });
    const designation = effectiveFunctionalDesignation(semantics, "major");
    expect(designation?.kind).toBe("cadential64");
    expect(inferredFunctionalDefinition(semantics, "major")?.id).toBe("K46");
  });

  it("目标标签与转位数字", () => {
    expect(targetFunctionalLabel(functionalTargetForDegree(5))).toBe("D");
    expect(targetFunctionalLabel(functionalTargetForDegree(2))).toBe("SII");
    expect(inversionFigures("triad", 0)).toBe("");
    expect(inversionFigures("triad", 2)).toBe("46");
    expect(inversionFigures("seventh", 1)).toBe("56");
    expect(inversionFigures("ninth", 0)).toBe("9");
  });
});
