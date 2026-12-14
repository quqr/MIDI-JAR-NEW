import {
  pitchClassEquals,
  pitchClassValue,
  spellPitchClassForStep,
  stepIndex,
  type SpelledPitchClass,
} from "../pitch";
import {
  EXTENSION_INTERVALS,
  QUALITY_INTERVALS,
  type AugmentedSixthVariant,
  type ChordIdentity,
  type ChordQuality,
  type ChordToneDegree,
  type TertianChordStructure,
} from "./types";

/**
 * 和弦构成音拼写。
 * 来源：SATB-Master `src/domain/chordModel.ts`（逐项移植，未改语义）。
 */

export function chordToneSpellings(
  root: SpelledPitchClass,
  quality: ChordQuality,
) {
  const rootPitchClass = pitchClassValue(root);
  const rootStep = stepIndex(root.step);
  return QUALITY_INTERVALS[quality].map((interval, index) =>
    spellPitchClassForStep(rootPitchClass + interval, rootStep + index * 2),
  );
}

function tertianToneSpellings(
  root: SpelledPitchClass,
  structure: TertianChordStructure,
) {
  const rootPitchClass = pitchClassValue(root);
  const rootStep = stepIndex(root.step);
  const tones = chordToneSpellings(root, structure.quality);
  const degreeByToneIndex = [1, 3, 5, 7] as const;
  const alteredBase = tones.map((tone, index) => {
    const degree = degreeByToneIndex[index];
    const alteration = structure.alterations.find(
      (candidate) => candidate.degree === degree,
    );
    if (!alteration) return tone;
    return spellPitchClassForStep(
      pitchClassValue(tone) + alteration.alter,
      stepIndex(tone.step),
    );
  });

  for (const extension of structure.extensions) {
    const existingIndex = degreeByToneIndex.indexOf(
      extension as (typeof degreeByToneIndex)[number],
    );
    if (existingIndex >= 0) continue;
    const alteration = structure.alterations.find(
      (candidate) => candidate.degree === extension,
    );
    alteredBase.push(
      spellPitchClassForStep(
        rootPitchClass +
          EXTENSION_INTERVALS[extension] +
          (alteration?.alter ?? 0),
        rootStep + extension - 1,
      ),
    );
  }

  return alteredBase.filter(
    (tone, index, source) =>
      source.findIndex((candidate) => pitchClassEquals(candidate, tone)) ===
      index,
  );
}

function augmentedSixthToneSpellings(
  root: SpelledPitchClass,
  variant: AugmentedSixthVariant,
) {
  const rootPitchClass = pitchClassValue(root);
  const rootStep = stepIndex(root.step);
  const specifications =
    variant === "italian"
      ? [
          { semitones: 0, steps: 0 },
          { semitones: 4, steps: 2 },
          { semitones: 10, steps: 5 },
        ]
      : variant === "french"
        ? [
            { semitones: 0, steps: 0 },
            { semitones: 4, steps: 2 },
            { semitones: 6, steps: 3 },
            { semitones: 10, steps: 5 },
          ]
        : [
            { semitones: 0, steps: 0 },
            { semitones: 4, steps: 2 },
            { semitones: 7, steps: variant === "doubleAugmented43" ? 3 : 4 },
            { semitones: 10, steps: 5 },
          ];
  return specifications.map((item) =>
    spellPitchClassForStep(
      rootPitchClass + item.semitones,
      rootStep + item.steps,
    ),
  );
}

export function chordIdentityToneSpellings(identity: ChordIdentity) {
  return identity.structure.kind === "tertian"
    ? tertianToneSpellings(identity.root, identity.structure)
    : augmentedSixthToneSpellings(identity.root, identity.structure.variant);
}

/** 判断某音是否使用了和弦的书写拼写（区分等音）。 */
export function identityContainsWrittenPitchClass(
  identity: ChordIdentity,
  pitch: SpelledPitchClass,
) {
  return chordIdentityToneSpellings(identity).some((tone) =>
    pitchClassEquals(pitch, tone),
  );
}

/** 判断某音是否属于和弦的实际音高集合（不区分等音）。 */
export function identityContainsPitchClass(
  identity: ChordIdentity,
  pitch: SpelledPitchClass,
) {
  const pitchClass = pitchClassValue(pitch);
  return chordIdentityToneSpellings(identity).some(
    (tone) => pitchClassValue(tone) === pitchClass,
  );
}

export function chordIdentityToneSpellingForDegree(
  identity: ChordIdentity,
  degree: ChordToneDegree,
) {
  if (identity.structure.kind !== "tertian") return undefined;
  const targetStep = (stepIndex(identity.root.step) + degree - 1) % 7;
  return chordIdentityToneSpellings(identity).find(
    (tone) => stepIndex(tone.step) === targetStep,
  );
}

export function chordStructureQuality(
  identity: ChordIdentity,
): ChordQuality | undefined {
  return identity.structure.kind === "tertian"
    ? identity.structure.quality
    : undefined;
}
