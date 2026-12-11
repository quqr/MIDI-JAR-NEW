import {
  pitchClassEquals,
  scaleDegreePitchClass,
  type KeyLike,
} from "../pitch";
import { chordIdentityToneSpellings, chordToneSpellings } from "./spelling";
import {
  appliedTargetOf,
  isSeventhChord,
  maximumInversionForStructure,
  primaryHarmonyInterpretation,
  type ChordDraft,
  type ChordIdentity,
  type ChordStructure,
  type ChordToneDegree,
  type ChordVoicingPolicy,
  type HarmonyInterpretation,
  type HarmonySemantics,
  type TertianChordStructure,
} from "./types";

/**
 * 和弦身份解析、语义投影与等值判断。
 * 来源：SATB-Master `src/domain/chordModel.ts`（逐项移植，未改语义）。
 */

function appliedContext(draft: ChordDraft, key: KeyLike): KeyLike {
  const baseKey = draft.localKey ?? key;
  const target = appliedTargetOf(draft);
  if (!target) return baseKey;
  return {
    tonic: scaleDegreePitchClass(baseKey, target.degree),
    mode: "major",
  };
}

export function chordVoicingPolicy(
  identity: ChordIdentity,
): ChordVoicingPolicy {
  if (
    identity.structure.kind === "tertian" &&
    identity.structure.quality === "dominant7" &&
    identity.structure.extensions.includes(9)
  ) {
    return {
      requiredDegrees: [1, 3, 7, 9],
      permittedDegrees: [1, 3, 7, 9],
      forbiddenDegrees: [5],
      doublingHints: [],
    };
  }
  if (
    identity.structure.kind === "tertian" &&
    identity.structure.quality === "dominant7" &&
    chordIdentityInversion(identity) === 0
  ) {
    return {
      requiredDegrees: [1, 3, 7],
      permittedDegrees: [1, 3, 5, 7],
      forbiddenDegrees: [],
      doublingHints: [],
    };
  }
  if (identity.structure.kind === "augmented-sixth") {
    return {
      requiredDegrees: [],
      permittedDegrees: [],
      forbiddenDegrees: [],
      doublingHints: [],
    };
  }
  const degrees = [1, 3, 5] as ChordToneDegree[];
  if (isSeventhChord(identity.structure.quality)) degrees.push(7);
  for (const extension of identity.structure.extensions) {
    if (extension !== 6 && !degrees.includes(extension))
      degrees.push(extension);
  }
  return {
    requiredDegrees: degrees,
    permittedDegrees: degrees,
    forbiddenDegrees: [],
    doublingHints: [],
  };
}

export function resolveChordIdentity(
  draft: ChordDraft,
  key: KeyLike,
): ChordIdentity {
  if (draft.augmentedSixthVariant) {
    const baseKey = draft.localKey ?? key;
    const root = scaleDegreePitchClass(
      baseKey,
      6,
      baseKey.mode === "minor" ? 0 : -1,
    );
    return {
      root,
      structure: {
        kind: "augmented-sixth",
        variant: draft.augmentedSixthVariant,
      },
      bass: root,
    };
  }

  const context = appliedContext(draft, key);
  const root = scaleDegreePitchClass(
    context,
    draft.degree,
    draft.degreeAlteration,
  );
  const structure: TertianChordStructure = {
    kind: "tertian",
    quality: draft.quality,
    extensions: [...(draft.extensions ?? [])],
    alterations: [...(draft.alterations ?? [])],
  };
  const tones = chordToneSpellings(root, structure.quality);
  return {
    root,
    structure,
    bass: tones[Math.min(draft.inversion, tones.length - 1)],
  };
}

export function semanticsFromChordDraft(draft: ChordDraft): HarmonySemantics {
  const primaryId = draft.interpretationId ?? "primary";
  const primary: HarmonyInterpretation = {
    id: primaryId,
    localKey: draft.localKey,
    degree: draft.degree,
    degreeAlteration: draft.degreeAlteration,
    appliedTarget: appliedTargetOf(draft),
    designation: draft.designation,
    source: draft.source,
    confidence: draft.confidence,
  };
  return {
    interpretations: [
      primary,
      ...(draft.secondaryInterpretation ? [draft.secondaryInterpretation] : []),
    ],
    primaryInterpretationId: primaryId,
    alternatives: draft.alternatives,
    mixture: draft.mixture,
    cadenceRole: draft.cadenceRole,
    pedalContext: draft.pedalContext,
  };
}

export function inversionBassOptions(identity: ChordIdentity) {
  return chordIdentityToneSpellings(identity).slice(
    0,
    maximumInversionForStructure(identity.structure) + 1,
  );
}

export function chordIdentityInversion(identity: ChordIdentity) {
  const maximum = maximumInversionForStructure(identity.structure);
  if (maximum === 0) return 0;
  const tones = chordIdentityToneSpellings(identity);
  const index = tones.findIndex((tone) =>
    pitchClassEquals(tone, identity.bass),
  );
  return Math.max(0, Math.min(index < 0 ? 0 : index, maximum)) as 0 | 1 | 2 | 3;
}

export function chordDraftFromIdentity(
  identity: ChordIdentity,
  semantics: HarmonySemantics,
): ChordDraft {
  const primary = primaryHarmonyInterpretation(semantics);
  const quality =
    identity.structure.kind === "tertian"
      ? identity.structure.quality
      : "major";
  return {
    degree: primary.degree,
    degreeAlteration: primary.degreeAlteration,
    quality,
    extensions:
      identity.structure.kind === "tertian"
        ? [...identity.structure.extensions]
        : [],
    alterations:
      identity.structure.kind === "tertian"
        ? [...identity.structure.alterations]
        : [],
    augmentedSixthVariant:
      identity.structure.kind === "augmented-sixth"
        ? identity.structure.variant
        : undefined,
    inversion: chordIdentityInversion(identity),
    appliedTarget: primary.appliedTarget?.degree,
    appliedTargetFunction: primary.appliedTarget
      ? {
          primaryFunction: primary.appliedTarget.primaryFunction,
          secondaryFunction: primary.appliedTarget.secondaryFunction,
        }
      : undefined,
    designation: primary.designation,
    interpretationId: primary.id,
    localKey: primary.localKey,
    secondaryInterpretation: semantics.interpretations.find(
      (candidate) => candidate.id !== primary.id,
    ),
    alternatives: semantics.alternatives,
    mixture: semantics.mixture,
    cadenceRole: semantics.cadenceRole,
    pedalContext: semantics.pedalContext,
    source: primary.source,
    confidence: primary.confidence,
  };
}

/** 按显示顺序投影书写结构，保持成员数组有序。 */
function writtenChordStructure(structure: ChordStructure): ChordStructure {
  if (structure.kind === "augmented-sixth") {
    return { kind: structure.kind, variant: structure.variant };
  }
  const { kind, quality, extensions, alterations } = structure;
  return {
    kind,
    quality,
    extensions,
    alterations: alterations.map(({ degree, alter, tendency }) => ({
      degree,
      alter,
      tendency,
    })),
  };
}

export function chordIdentityEqualsWithoutBass(
  left: ChordIdentity,
  right: ChordIdentity,
) {
  return (
    pitchClassEquals(left.root, right.root) &&
    (left.structure === right.structure ||
      (left.structure.kind === right.structure.kind &&
        JSON.stringify(writtenChordStructure(left.structure)) ===
          JSON.stringify(writtenChordStructure(right.structure))))
  );
}

export function chordIdentityEquals(left: ChordIdentity, right: ChordIdentity) {
  return (
    pitchClassEquals(left.bass, right.bass) &&
    chordIdentityEqualsWithoutBass(left, right)
  );
}

/** 跨区段与连接使用的书写身份键，保留传统调试字段顺序。 */
export function chordIdentityKeyWithoutBass(identity: ChordIdentity) {
  const { step, alter } = identity.root;
  return JSON.stringify({
    root: { step, alter },
    structure: writtenChordStructure(identity.structure),
    tones: chordIdentityToneSpellings(identity),
  });
}

export function harmonySemanticsCompatibleWithIdentity(
  identity: ChordIdentity,
  semantics: HarmonySemantics,
  projectKey: KeyLike,
) {
  const signatures = new Set<string>();
  for (const interpretation of semantics.interpretations) {
    if (
      identity.structure.kind === "augmented-sixth" &&
      identity.structure.variant === "doubleAugmented43" &&
      (interpretation.localKey ?? projectKey).mode !== "major"
    )
      return false;
    const single: HarmonySemantics = {
      ...semantics,
      interpretations: [interpretation],
      primaryInterpretationId: interpretation.id,
    };
    const draft = chordDraftFromIdentity(identity, single);
    if (!chordIdentityEquals(resolveChordIdentity(draft, projectKey), identity))
      return false;
    const localKey = interpretation.localKey ?? {
      tonic: projectKey.tonic,
      mode: projectKey.mode,
    };
    const signature = JSON.stringify({
      localKey,
      degree: interpretation.degree,
      degreeAlteration: interpretation.degreeAlteration,
      appliedTarget: interpretation.appliedTarget,
      designation: interpretation.designation,
    });
    if (signatures.has(signature)) return false;
    signatures.add(signature);
  }
  return true;
}
