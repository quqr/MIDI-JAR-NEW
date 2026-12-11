import type { Alteration, KeyMode, SpelledPitchClass } from "../pitch";

/**
 * 和弦模型类型与常量。
 * 来源：SATB-Master `src/domain/chordModel.ts`（逐项移植，未改语义）。
 * 拆分为 types / spelling / resolve 三个文件以满足单文件 500 行上限。
 */

export type ChordQuality =
  | "major"
  | "minor"
  | "diminished"
  | "augmented"
  | "dominant7"
  | "major7"
  | "minor7"
  | "halfDiminished7"
  | "diminished7";

export type ChordExtension = 6 | 7 | 9 | 11 | 13;
export type ChordToneDegree = 1 | 3 | 5 | 7 | 9 | 11 | 13;
export type AugmentedSixthVariant =
  | "italian"
  | "french"
  | "german"
  | "doubleAugmented43";

export interface ChordToneAlteration {
  degree: 5 | 9 | 11 | 13;
  alter: Alteration;
  /** 由编辑语义明确声明，规则检查器不得只根据升降号猜测解决方向。 */
  tendency?: "up" | "down";
}

export interface TertianChordStructure {
  kind: "tertian";
  quality: ChordQuality;
  extensions: readonly ChordExtension[];
  alterations: readonly ChordToneAlteration[];
}

export interface AugmentedSixthChordStructure {
  kind: "augmented-sixth";
  variant: AugmentedSixthVariant;
}

export type ChordStructure =
  | TertianChordStructure
  | AugmentedSixthChordStructure;

export interface KeyReference {
  tonic: SpelledPitchClass;
  mode: KeyMode;
}

export type ScaleDegree = 1 | 2 | 3 | 4 | 5 | 6 | 7;

const ROMAN_DEGREE_LABELS: Readonly<Record<ScaleDegree, string>> =
  Object.freeze({
    1: "I",
    2: "II",
    3: "III",
    4: "IV",
    5: "V",
    6: "VI",
    7: "VII",
  });

export function romanDegreeLabel(degree: ScaleDegree) {
  return ROMAN_DEGREE_LABELS[degree];
}

export type SemanticConfidence =
  | "certain"
  | "probable"
  | "ambiguous"
  | "unknown";

export type FunctionalFamily = "tonic" | "subdominant" | "dominant";

export type FunctionalDesignationKind =
  | "primary"
  | "side-degree"
  | "applied-dominant"
  | "applied-leading-tone"
  | "double-dominant"
  | "double-dominant-leading-tone"
  | "cadential64"
  | "neapolitan"
  | "augmented-sixth"
  | "altered-dominant";

export interface FunctionalTarget {
  degree: ScaleDegree;
  primaryFunction: FunctionalFamily;
  secondaryFunction?: FunctionalFamily;
}

export interface FunctionalDesignation {
  notationSystem: "spasobin";
  kind: FunctionalDesignationKind;
  primaryFunction?: FunctionalFamily;
  secondaryFunction?: FunctionalFamily;
  specialRole?:
    | "neapolitan"
    | "italian6"
    | "french6"
    | "german6"
    | "doubleAugmented43";
}

export interface HarmonyInterpretation {
  id: string;
  localKey?: KeyReference;
  degree: ScaleDegree;
  degreeAlteration: Alteration;
  appliedTarget?: FunctionalTarget;
  designation?: FunctionalDesignation;
  source: "manual" | "inferred" | "confirmed";
  confidence: SemanticConfidence;
}

export interface HarmonySemantics {
  interpretations: readonly HarmonyInterpretation[];
  primaryInterpretationId: string;
  alternatives?: readonly HarmonyInterpretation[];
  mixture?: "parallel-major" | "parallel-minor" | "modal";
  cadenceRole?: "cadential64" | "passing64" | "pedal64" | "deceptive";
  pedalContext?: {
    pitch: SpelledPitchClass;
    role: "start" | "continue" | "end";
  };
}

export interface ChordIdentity {
  root: SpelledPitchClass;
  structure: ChordStructure;
  bass: SpelledPitchClass;
}

/** 调色盘草稿是编辑态配方；持久化时必须拆为 identity + semantics。 */
export interface ChordDraft {
  degree: ScaleDegree;
  degreeAlteration: Alteration;
  quality: ChordQuality;
  extensions?: ChordExtension[];
  alterations?: ChordToneAlteration[];
  augmentedSixthVariant?: AugmentedSixthVariant;
  inversion: 0 | 1 | 2 | 3;
  appliedTarget?: ScaleDegree;
  appliedTargetFunction?: Pick<
    FunctionalTarget,
    "primaryFunction" | "secondaryFunction"
  >;
  designation?: FunctionalDesignation;
  interpretationId?: string;
  localKey?: KeyReference;
  secondaryInterpretation?: HarmonyInterpretation;
  alternatives?: readonly HarmonyInterpretation[];
  mixture?: HarmonySemantics["mixture"];
  cadenceRole?: HarmonySemantics["cadenceRole"];
  pedalContext?: HarmonySemantics["pedalContext"];
  source: HarmonyInterpretation["source"];
  confidence: SemanticConfidence;
}

export interface LegacyHarmonyProjection {
  localKey?: KeyReference;
  degree: ScaleDegree;
  degreeAlteration: Alteration;
  appliedTarget?: ScaleDegree;
  mixture?: HarmonySemantics["mixture"];
  cadenceRole?: HarmonySemantics["cadenceRole"];
  source: HarmonyInterpretation["source"];
  confidence: SemanticConfidence;
}

export interface ChordVoicingPolicy {
  requiredDegrees: ChordToneDegree[];
  permittedDegrees: ChordToneDegree[];
  forbiddenDegrees: ChordToneDegree[];
  doublingHints: Array<{
    degree: ChordToneDegree;
    policy: "allowed" | "avoid" | "required";
  }>;
}

export const QUALITY_INTERVALS: Record<ChordQuality, readonly number[]> = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  diminished: [0, 3, 6],
  augmented: [0, 4, 8],
  dominant7: [0, 4, 7, 10],
  major7: [0, 4, 7, 11],
  minor7: [0, 3, 7, 10],
  halfDiminished7: [0, 3, 6, 10],
  diminished7: [0, 3, 6, 9],
};

export const EXTENSION_INTERVALS: Record<ChordExtension, number> = {
  6: 9,
  7: 10,
  9: 14,
  11: 17,
  13: 21,
};

const DEFAULT_TARGET_FUNCTIONS: Record<
  ScaleDegree,
  Pick<FunctionalTarget, "primaryFunction" | "secondaryFunction">
> = {
  1: { primaryFunction: "tonic" },
  2: { primaryFunction: "subdominant" },
  3: { primaryFunction: "dominant", secondaryFunction: "tonic" },
  4: { primaryFunction: "subdominant" },
  5: { primaryFunction: "dominant" },
  6: { primaryFunction: "tonic", secondaryFunction: "subdominant" },
  7: { primaryFunction: "dominant" },
};

export function functionalTargetForDegree(
  degree: ScaleDegree,
  override?: ChordDraft["appliedTargetFunction"],
): FunctionalTarget {
  return { degree, ...(override ?? DEFAULT_TARGET_FUNCTIONS[degree]) };
}

export function primaryHarmonyInterpretation(
  semantics: HarmonySemantics,
): HarmonyInterpretation {
  return (
    semantics.interpretations.find(
      (candidate) => candidate.id === semantics.primaryInterpretationId,
    ) ?? semantics.interpretations[0]
  );
}

/**
 * 返回当前和声语义能否作为确定结论使用。
 * `interpretations` 可以包含已经确认的共同和弦双重解释；未决候选放在
 * `alternatives` 中，因此只要 alternatives 非空，依赖唯一解释的分析就应暂停。
 */
export function harmonySemanticsConfidence(
  semantics: HarmonySemantics,
): SemanticConfidence {
  if ((semantics.alternatives?.length ?? 0) > 0) return "ambiguous";
  return primaryHarmonyInterpretation(semantics).confidence;
}

export function legacyHarmonyProjection(
  semantics: HarmonySemantics,
): LegacyHarmonyProjection {
  const primary = primaryHarmonyInterpretation(semantics);
  return {
    localKey: primary.localKey,
    degree: primary.degree,
    degreeAlteration: primary.degreeAlteration,
    appliedTarget: primary.appliedTarget?.degree,
    mixture: semantics.mixture,
    cadenceRole: semantics.cadenceRole,
    source: primary.source,
    confidence: primary.confidence,
  };
}

export function appliedTargetOf(draft: ChordDraft) {
  return draft.appliedTarget
    ? functionalTargetForDegree(
        draft.appliedTarget,
        draft.appliedTargetFunction,
      )
    : undefined;
}

export function isSeventhChord(quality: ChordQuality) {
  return QUALITY_INTERVALS[quality].length === 4;
}

export function isSeventhStructure(structure: ChordStructure) {
  return structure.kind === "tertian" && isSeventhChord(structure.quality);
}

export function maximumInversionForDraft(draft: ChordDraft) {
  if (draft.augmentedSixthVariant || draft.extensions?.includes(9)) return 0;
  return isSeventhChord(draft.quality) ? 3 : 2;
}

export function maximumInversionForStructure(structure: ChordStructure) {
  if (structure.kind === "augmented-sixth") return 0;
  if (structure.extensions.includes(9)) return 0;
  return isSeventhChord(structure.quality) ? 3 : 2;
}
