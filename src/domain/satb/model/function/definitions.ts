import {
  functionalTargetForDegree,
  type AugmentedSixthVariant,
  type ChordQuality,
  type FunctionalDesignation,
  type FunctionalFamily,
  type FunctionalTarget,
} from "../chord/types";
import type { KeyMode } from "../pitch";
import type {
  FunctionalBaseDefinition,
  FunctionalBaseId,
  FunctionalChordForm,
  FunctionalScope,
} from "./types";

/** 斯波索宾功能定义表。来源：SATB-Master `functionalHarmonyCatalog.ts` 数据段，逐项照抄。 */

const AUGMENTED_SIXTH_DEFINITIONS = [
  {
    variant: "italian",
    id: "It+6",
    title: "意大利增六和弦",
    specialRole: "italian6",
  },
  {
    variant: "french",
    id: "Fr+6",
    title: "法国增六和弦",
    specialRole: "french6",
  },
  {
    variant: "german",
    id: "Ger+6",
    title: "德国增六和弦",
    specialRole: "german6",
  },
  {
    variant: "doubleAugmented43",
    id: "DD++43",
    title: "重属倍增三四和弦",
    specialRole: "doubleAugmented43",
  },
] as const satisfies readonly {
  variant: AugmentedSixthVariant;
  id: FunctionalBaseId;
  title: string;
  specialRole: NonNullable<FunctionalDesignation["specialRole"]>;
}[];

function primary(family: FunctionalFamily): FunctionalDesignation {
  return {
    notationSystem: "spasobin",
    kind: "primary",
    primaryFunction: family,
  };
}

function sideDegree(
  primaryFunction: FunctionalFamily,
  secondaryFunction?: FunctionalFamily,
): FunctionalDesignation {
  return {
    notationSystem: "spasobin",
    kind: "side-degree",
    primaryFunction,
    secondaryFunction,
  };
}

function triadOrSeventh(triad: ChordQuality, seventh: ChordQuality) {
  return (_mode: KeyMode, form: FunctionalChordForm) =>
    form === "triad" ? triad : seventh;
}

export const FUNCTIONAL_BASE_DEFINITIONS: readonly FunctionalBaseDefinition[] =
  [
    {
      id: "T",
      label: "T",
      title: "大主功能",
      scope: "A",
      degree: 1,
      degreeAlteration: 0,
      forms: ["triad"],
      designation: primary("tonic"),
      quality: () => "major",
    },
    {
      id: "t",
      label: "t",
      title: "小主功能",
      scope: "A",
      degree: 1,
      degreeAlteration: 0,
      forms: ["triad"],
      designation: primary("tonic"),
      quality: () => "minor",
    },
    {
      id: "S",
      label: "S",
      title: "大下属功能",
      scope: "A",
      degree: 4,
      degreeAlteration: 0,
      forms: ["triad", "seventh"],
      formScopes: { seventh: "C" },
      designation: primary("subdominant"),
      quality: triadOrSeventh("major", "major7"),
    },
    {
      id: "s",
      label: "s",
      title: "小下属功能",
      scope: "A",
      degree: 4,
      degreeAlteration: 0,
      forms: ["triad", "seventh"],
      formScopes: { seventh: "C" },
      designation: primary("subdominant"),
      quality: triadOrSeventh("minor", "minor7"),
    },
    {
      id: "D",
      label: "D",
      title: "大属功能",
      scope: "A",
      degree: 5,
      degreeAlteration: 0,
      forms: ["triad", "seventh", "ninth"],
      formScopes: { ninth: "C" },
      designation: primary("dominant"),
      quality: (_mode, form) => (form === "triad" ? "major" : "dominant7"),
    },
    {
      id: "d",
      label: "d",
      title: "小属功能",
      scope: "C",
      degree: 5,
      degreeAlteration: 0,
      forms: ["triad"],
      designation: primary("dominant"),
      quality: () => "minor",
    },
    {
      id: "SII",
      label: "SII",
      title: "II 级下属功能",
      scope: "A",
      degree: 2,
      degreeAlteration: 0,
      forms: ["triad", "seventh"],
      designation: sideDegree("subdominant"),
      quality: (mode, form) =>
        form === "triad"
          ? mode === "major"
            ? "minor"
            : "diminished"
          : mode === "major"
            ? "minor7"
            : "halfDiminished7",
    },
    {
      id: "DTIII",
      label: "DTIII",
      title: "III 级属-主复合功能",
      scope: "A",
      degree: 3,
      degreeAlteration: 0,
      forms: ["triad"],
      designation: sideDegree("dominant", "tonic"),
      quality: (mode) => (mode === "major" ? "minor" : "augmented"),
    },
    {
      id: "TSVI",
      label: "TSVI",
      title: "VI 级主-下属复合功能",
      scope: "A",
      degree: 6,
      degreeAlteration: 0,
      forms: ["triad"],
      designation: sideDegree("tonic", "subdominant"),
      quality: (mode) => (mode === "major" ? "minor" : "major"),
    },
    {
      id: "DVII",
      label: "DVII",
      title: "VII 级导音功能",
      scope: "A",
      degree: 7,
      degreeAlteration: 0,
      minorDegreeAlteration: 1,
      forms: ["triad", "seventh"],
      designation: sideDegree("dominant"),
      quality: (mode, form) =>
        form === "triad"
          ? "diminished"
          : mode === "major"
            ? "halfDiminished7"
            : "diminished7",
    },
    {
      id: "dtIII",
      label: "dtIII",
      title: "自然小调 III 级大三和弦",
      scope: "C",
      degree: 3,
      degreeAlteration: -1,
      minorDegreeAlteration: 0,
      forms: ["triad"],
      designation: sideDegree("dominant", "tonic"),
      quality: () => "major",
    },
    {
      id: "dVII",
      label: "dVII",
      title: "自然小调 VII 级大三和弦",
      scope: "C",
      degree: 7,
      degreeAlteration: -1,
      minorDegreeAlteration: 0,
      forms: ["triad"],
      designation: sideDegree("dominant"),
      quality: () => "major",
    },
    {
      id: "K46",
      label: "K46",
      title: "终止四六和弦",
      scope: "A",
      degree: 1,
      degreeAlteration: 0,
      forms: ["triad"],
      fixedInversion: 2,
      designation: {
        notationSystem: "spasobin",
        kind: "cadential64",
        primaryFunction: "dominant",
      },
      quality: (mode) => (mode === "major" ? "major" : "minor"),
    },
    {
      id: "DD",
      label: "DD",
      title: "重属功能",
      scope: "A",
      degree: 5,
      degreeAlteration: 0,
      forms: ["triad", "seventh"],
      designation: {
        notationSystem: "spasobin",
        kind: "double-dominant",
        primaryFunction: "dominant",
      },
      fixedTarget: functionalTargetForDegree(5),
      quality: (_mode, form) => (form === "triad" ? "major" : "dominant7"),
    },
    {
      id: "DDVII",
      label: "DDVII",
      title: "重属导音功能",
      scope: "A",
      degree: 7,
      degreeAlteration: 0,
      forms: ["triad", "seventh"],
      designation: {
        notationSystem: "spasobin",
        kind: "double-dominant-leading-tone",
        primaryFunction: "dominant",
      },
      fixedTarget: functionalTargetForDegree(5),
      quality: (_mode, form) =>
        form === "triad" ? "diminished" : "diminished7",
    },
    {
      id: "N6",
      label: "N6",
      title: "那不勒斯六和弦",
      scope: "C",
      degree: 2,
      degreeAlteration: -1,
      forms: ["triad"],
      fixedInversion: 1,
      designation: {
        notationSystem: "spasobin",
        kind: "neapolitan",
        primaryFunction: "subdominant",
        specialRole: "neapolitan",
      },
      quality: () => "major",
    },
    ...AUGMENTED_SIXTH_DEFINITIONS.map(
      ({ variant, id, title, specialRole }): FunctionalBaseDefinition => ({
        id,
        label: id,
        title,
        scope: "C",
        degree: 6,
        degreeAlteration: -1,
        minorDegreeAlteration: 0,
        forms: ["triad"],
        fixedInversion: 0,
        designation: {
          notationSystem: "spasobin",
          kind: "augmented-sixth",
          primaryFunction: "subdominant",
          specialRole,
        },
        quality: () => "major",
        augmentedSixthVariant: variant,
      }),
    ),
  ];

const DEFINITION_BY_ID = new Map(
  FUNCTIONAL_BASE_DEFINITIONS.map((definition) => [definition.id, definition]),
);

export const FUNCTIONAL_TARGET_OPTIONS: ReadonlyArray<{
  id: "SII" | "DTIII" | "S" | "TSVI";
  label: string;
  target: FunctionalTarget;
}> = [
  { id: "SII", label: "SII", target: functionalTargetForDegree(2) },
  { id: "DTIII", label: "DTIII", target: functionalTargetForDegree(3) },
  { id: "S", label: "S", target: functionalTargetForDegree(4) },
  { id: "TSVI", label: "TSVI", target: functionalTargetForDegree(6) },
];

export function functionalDefinition(id: FunctionalBaseId) {
  return DEFINITION_BY_ID.get(id)!;
}

/** DD++43 只在同名大调里成立（倍增音级在小调里不成立）。 */
export function functionalDefinitionSupportsMode(
  definition: FunctionalBaseDefinition,
  mode: KeyMode,
) {
  return definition.id !== "DD++43" || mode === "major";
}

export function functionalScopeForForm(
  definition: FunctionalBaseDefinition,
  form: FunctionalChordForm,
): FunctionalScope {
  return definition.formScopes?.[form] ?? definition.scope;
}

export { AUGMENTED_SIXTH_DEFINITIONS };
