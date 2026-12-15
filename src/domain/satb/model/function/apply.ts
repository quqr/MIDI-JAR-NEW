import { isSeventhChord, maximumInversionForDraft } from "../chord";
import type {
  ChordDraft,
  FunctionalTarget,
  HarmonySemantics,
} from "../chord/types";
import type { KeyMode } from "../pitch";
import { functionalDefinition, functionalScopeForForm } from "./definitions";
import type { FunctionalBaseDefinition, FunctionalChordForm } from "./types";

/** 功能定义 → 和弦草稿的应用逻辑。来源：SATB-Master `functionalHarmonyCatalog.ts`。 */

export function chordFormFromDraft(draft: ChordDraft): FunctionalChordForm {
  if (draft.extensions?.includes(9)) return "ninth";
  return isSeventhChord(draft.quality) ? "seventh" : "triad";
}

/** 把功能定义落到草稿上：级数、性质、转位上限、目标与语义一起重写。 */
export function applyFunctionalDefinition(
  draft: ChordDraft,
  definition: FunctionalBaseDefinition,
  mode: KeyMode,
): ChordDraft {
  const form = definition.forms.includes(chordFormFromDraft(draft))
    ? chordFormFromDraft(draft)
    : definition.forms[0];
  const quality = definition.quality(mode, form);
  const extensions = form === "ninth" ? ([9] as const) : ([] as const);
  return {
    ...draft,
    degree: definition.degree,
    degreeAlteration:
      mode === "minor"
        ? (definition.minorDegreeAlteration ?? definition.degreeAlteration)
        : definition.degreeAlteration,
    quality,
    extensions: [...extensions],
    alterations: [],
    augmentedSixthVariant: definition.augmentedSixthVariant,
    inversion: (definition.fixedInversion ??
      Math.min(
        draft.inversion,
        maximumInversionForDraft({
          ...draft,
          quality,
          extensions: [...extensions],
          augmentedSixthVariant: definition.augmentedSixthVariant,
        }),
      )) as ChordDraft["inversion"],
    appliedTarget: definition.fixedTarget?.degree,
    appliedTargetFunction: definition.fixedTarget
      ? {
          primaryFunction: definition.fixedTarget.primaryFunction,
          secondaryFunction: definition.fixedTarget.secondaryFunction,
        }
      : undefined,
    designation: definition.designation,
    cadenceRole:
      definition.designation.kind === "cadential64" ? "cadential64" : undefined,
    mixture: undefined,
    secondaryInterpretation: undefined,
    alternatives: undefined,
  };
}

export function applyCadenceRole(
  draft: ChordDraft,
  cadenceRole: HarmonySemantics["cadenceRole"],
  mode: KeyMode,
): ChordDraft {
  if (cadenceRole === "cadential64")
    return applyFunctionalDefinition(draft, functionalDefinition("K46"), mode);

  if (
    draft.cadenceRole === "cadential64" ||
    draft.designation?.kind === "cadential64"
  ) {
    const tonic = applyFunctionalDefinition(
      draft,
      functionalDefinition(mode === "major" ? "T" : "t"),
      mode,
    );
    return { ...tonic, cadenceRole };
  }

  return {
    ...draft,
    cadenceRole,
    secondaryInterpretation: undefined,
    alternatives: undefined,
  };
}

export function applyFunctionalForm(
  draft: ChordDraft,
  definition: FunctionalBaseDefinition,
  form: FunctionalChordForm,
  mode: KeyMode,
): ChordDraft {
  if (!definition.forms.includes(form)) return draft;
  const quality = definition.quality(mode, form);
  const extensions = form === "ninth" ? ([9] as const) : ([] as const);
  return {
    ...draft,
    quality,
    extensions: [...extensions],
    secondaryInterpretation: undefined,
    alternatives: undefined,
    inversion: (definition.fixedInversion ??
      Math.min(
        draft.inversion,
        maximumInversionForDraft({
          ...draft,
          quality,
          extensions: [...extensions],
          augmentedSixthVariant: definition.augmentedSixthVariant,
        }),
      )) as ChordDraft["inversion"],
  };
}

export function applyFunctionalTarget(
  draft: ChordDraft,
  target: FunctionalTarget | undefined,
  functionalMode?: KeyMode,
): ChordDraft {
  const designation = draft.designation;
  if (!designation) return draft;
  const leadingTone = draft.degree === 7;
  // 应用目标以目标调的（大）音阶定位根音；显式罗马数字输入自带变音。
  let degreeAlteration = draft.degreeAlteration;
  if (leadingTone && functionalMode)
    degreeAlteration = !target && functionalMode === "minor" ? 1 : 0;
  if (!target) {
    const nextKind =
      draft.degree === 7
        ? "side-degree"
        : draft.degree === 5
          ? "primary"
          : designation.kind;
    return {
      ...draft,
      degreeAlteration,
      appliedTarget: undefined,
      appliedTargetFunction: undefined,
      designation: { ...designation, kind: nextKind },
      secondaryInterpretation: undefined,
      alternatives: undefined,
    };
  }
  return {
    ...draft,
    degreeAlteration,
    appliedTarget: target.degree,
    appliedTargetFunction: {
      primaryFunction: target.primaryFunction,
      secondaryFunction: target.secondaryFunction,
    },
    designation: {
      ...designation,
      kind: leadingTone ? "applied-leading-tone" : "applied-dominant",
      primaryFunction: "dominant",
      secondaryFunction: undefined,
    },
    secondaryInterpretation: undefined,
    alternatives: undefined,
  };
}

export { functionalScopeForForm };
