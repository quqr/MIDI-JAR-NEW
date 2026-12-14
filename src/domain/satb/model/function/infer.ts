import {
  chordIdentityEquals,
  chordIdentityInversion,
  chordStructureQuality,
  resolveChordIdentity,
  semanticsFromChordDraft,
} from "../chord";
import {
  primaryHarmonyInterpretation,
  type ChordDraft,
  type ChordIdentity,
  type ChordQuality,
  type FunctionalDesignation,
  type FunctionalFamily,
  type FunctionalTarget,
  type HarmonyInterpretation,
  type HarmonySemantics,
} from "../chord/types";
import { keyTonicOptions, serializePitchClass, type KeyMode } from "../pitch";
import {
  AUGMENTED_SIXTH_DEFINITIONS,
  FUNCTIONAL_BASE_DEFINITIONS,
  functionalDefinition,
  functionalDefinitionSupportsMode,
} from "./definitions";
import { applyFunctionalDefinition, applyFunctionalForm } from "./apply";
import type {
  FunctionalBaseDefinition,
  FunctionalBaseId,
  FunctionalChordForm,
} from "./types";

/** 由和弦反推功能定义。来源：SATB-Master `functionalHarmonyCatalog.ts`。 */

export function functionalBaseIdFromDraft(
  draft: ChordDraft,
  keyMode?: KeyMode,
): FunctionalBaseId | undefined {
  if (draft.augmentedSixthVariant)
    return AUGMENTED_SIXTH_DEFINITIONS.find(
      (item) => item.variant === draft.augmentedSixthVariant,
    )?.id;
  switch (draft.designation?.kind) {
    case "cadential64":
      return "K46";
    case "neapolitan":
      return "N6";
    case "double-dominant":
      return "DD";
    case "double-dominant-leading-tone":
      return "DDVII";
  }
  const primary = draft.designation?.primaryFunction;
  const secondary = draft.designation?.secondaryFunction;
  const mode = draft.localKey?.mode ?? keyMode;
  const naturalMinorTriad =
    draft.quality === "major" &&
    !draft.appliedTarget &&
    ((mode === "minor" && draft.degreeAlteration === 0) ||
      (mode !== "minor" && draft.degreeAlteration === -1) ||
      (!mode &&
        draft.degreeAlteration === 0 &&
        /^inferred:(dtIII|dVII):/.test(draft.interpretationId ?? "")));
  if (draft.degree === 2 && primary === "subdominant") return "SII";
  if (draft.degree === 3 && primary === "dominant" && secondary === "tonic")
    return naturalMinorTriad ? "dtIII" : "DTIII";
  if (draft.degree === 6 && primary === "tonic" && secondary === "subdominant")
    return "TSVI";
  if (draft.degree === 7 && primary === "dominant")
    return naturalMinorTriad ? "dVII" : "DVII";
  if (draft.degree === 1 && primary === "tonic")
    return draft.quality === "minor" ? "t" : "T";
  if (draft.degree === 4 && primary === "subdominant")
    return ["minor", "minor7"].includes(draft.quality) ? "s" : "S";
  if (draft.degree === 5 && primary === "dominant")
    return draft.quality === "minor" ? "d" : "D";
  return undefined;
}

export function inferredFunctionalDefinition(
  semantics: HarmonySemantics,
  quality: ChordQuality | undefined,
  keyMode?: KeyMode,
): FunctionalBaseDefinition | undefined {
  if (semantics.cadenceRole === "cadential64")
    return functionalDefinition("K46");

  const primary = primaryHarmonyInterpretation(semantics);
  const explicitDraft: ChordDraft = {
    degree: primary.degree,
    degreeAlteration: primary.degreeAlteration,
    interpretationId: primary.id,
    localKey: primary.localKey,
    appliedTarget: primary.appliedTarget?.degree,
    quality: quality ?? "major",
    inversion: 0,
    designation: primary.designation,
    augmentedSixthVariant: AUGMENTED_SIXTH_DEFINITIONS.find(
      (item) => item.specialRole === primary.designation?.specialRole,
    )?.variant,
    source: primary.source,
    confidence: primary.confidence,
  };
  const explicitId = functionalBaseIdFromDraft(explicitDraft, keyMode);
  if (explicitId) return functionalDefinition(explicitId);

  if (primary.degreeAlteration === -1 && primary.degree === 2)
    return functionalDefinition("N6");
  if (primary.appliedTarget?.degree === 5)
    return functionalDefinition(primary.degree === 7 ? "DDVII" : "DD");
  if (primary.appliedTarget)
    return functionalDefinition(primary.degree === 7 ? "DVII" : "D");
  if (primary.degree === 1)
    return functionalDefinition(quality === "minor" ? "t" : "T");
  if (primary.degree === 2) return functionalDefinition("SII");
  if (primary.degree === 3) return functionalDefinition("DTIII");
  if (primary.degree === 4)
    return functionalDefinition(
      quality === "minor" || quality === "minor7" ? "s" : "S",
    );
  if (primary.degree === 5)
    return functionalDefinition(quality === "minor" ? "d" : "D");
  if (primary.degree === 6) return functionalDefinition("TSVI");
  if (primary.degree === 7) return functionalDefinition("DVII");
  return undefined;
}

/** 规则与乐句分析使用的「有效功能标记」：显式优先，缺失时按写法推断。 */
export function effectiveFunctionalDesignation(
  semantics: HarmonySemantics,
  quality: ChordQuality | undefined,
): FunctionalDesignation | undefined {
  if (semantics.cadenceRole === "cadential64")
    return functionalDefinition("K46").designation;
  const primary = primaryHarmonyInterpretation(semantics);
  return (
    primary.designation ??
    inferredFunctionalDefinition(semantics, quality)?.designation
  );
}

export function targetFunctionalLabel(target: FunctionalTarget) {
  const familyLetter = (family: FunctionalFamily) =>
    family === "tonic" ? "T" : family === "subdominant" ? "S" : "D";
  const prefix = `${familyLetter(target.primaryFunction)}${
    target.secondaryFunction ? familyLetter(target.secondaryFunction) : ""
  }`;
  if (
    (target.degree === 1 && prefix === "T") ||
    (target.degree === 4 && prefix === "S") ||
    (target.degree === 5 && prefix === "D")
  )
    return prefix;
  return `${prefix}${["I", "II", "III", "IV", "V", "VI", "VII"][target.degree - 1]}`;
}

export function inversionFigures(
  form: FunctionalChordForm,
  inversion: ReturnType<typeof chordIdentityInversion>,
) {
  if (form === "ninth") return "9";
  return form === "seventh"
    ? ["7", "56", "34", "2"][inversion]
    : ["", "6", "46"][inversion];
}

export interface CompatibleFunctionalInterpretation {
  id: string;
  baseId: FunctionalBaseId;
  form: FunctionalChordForm;
  localKey: NonNullable<HarmonyInterpretation["localKey"]>;
  interpretation: HarmonyInterpretation;
}

/** 枚举所有能把该书写和弦解释成功能定义「调性 × 功能 × 形态」组合。 */
export function compatibleFunctionalInterpretations(
  identity: ChordIdentity,
): readonly CompatibleFunctionalInterpretation[] {
  const inversion = chordIdentityInversion(identity);
  const candidates: CompatibleFunctionalInterpretation[] = [];
  for (const mode of ["major", "minor"] as const) {
    for (const tonic of keyTonicOptions(mode)) {
      const localKey = { tonic, mode };
      for (const definition of FUNCTIONAL_BASE_DEFINITIONS) {
        if (!functionalDefinitionSupportsMode(definition, mode)) continue;
        for (const form of definition.forms) {
          if (
            (definition.fixedInversion !== undefined &&
              definition.fixedInversion !== inversion) ||
            (form === "ninth" && inversion !== 0) ||
            (form === "triad" && inversion > 2)
          )
            continue;
          let draft = applyFunctionalDefinition(
            {
              degree: 1,
              degreeAlteration: 0,
              quality: chordStructureQuality(identity) ?? "major",
              extensions: [],
              alterations: [],
              inversion,
              localKey,
              source: "confirmed",
              confidence: "ambiguous",
            },
            definition,
            mode,
          );
          draft = {
            ...applyFunctionalForm(draft, definition, form, mode),
            inversion,
          };
          if (
            !chordIdentityEquals(
              resolveChordIdentity(draft, localKey),
              identity,
            )
          )
            continue;
          const interpretation = primaryHarmonyInterpretation(
            semanticsFromChordDraft(draft),
          );
          const id = `${serializePitchClass(tonic)}:${mode}:${definition.id}:${form}`;
          candidates.push({
            id,
            baseId: definition.id,
            form,
            localKey,
            interpretation: {
              ...interpretation,
              id,
              localKey,
              source: "confirmed",
              confidence: "ambiguous",
            },
          });
        }
      }
    }
  }
  return candidates;
}
