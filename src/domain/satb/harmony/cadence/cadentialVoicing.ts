import {
  chordIdentityInversion,
  chordIdentityToneSpellings,
  type ChordIdentity,
  type ChordQuality,
} from "../../model/chord";
import { pitchClassEquals, scaleDegreePitchClass } from "../../model/pitch";
import { VOICE_ORDER } from "../../model/ids";
import { toMidi, writtenInterval } from "../../model/pitch";
import type { MetricPosition } from "../../model/metric";
import type { AnalysisSlice } from "../analysis/types";
import { soundsCompleteWrittenChord } from "../facts/writtenVoicing";
import { resolvesInVoice } from "../facts/tendencyResolution";
import { leadingToneDescendsToTonicFifth } from "../facts/dominantMotion";
import type { CadenceEvidence, CadenceSpanFacts } from "./model";

/**
 * 终止式的实写音位前提：结构落点、原位属与主、完整实写音位。
 * 来源：SATB-Master `harmony/cadence/authenticEndings.ts` 第 32–121、868–882 行。
 *
 * 源文件 882 行，格式化后必然越过 500 行上限，因此按「前提 → 到达 → 收束」
 * 拆为四个文件；`authenticEndings` 保留为统一入口，导入路径与源工程一致。
 */

export const upperVoices = ["soprano", "alto", "tenor"] as const;
export const endOf = (note: { startTick: number; durationTicks: number }) =>
  note.startTick + note.durationTicks;

/** 装饰性到达只有在实写解决音落回本和声区段内部时才算证据；
 * 横向离去的投影不构成终止到达。 */
export function structuralCadentialArrival(facts: CadenceSpanFacts) {
  const voicing = facts.structuralArrival;
  if (
    !voicing?.bass ||
    voicing.unresolved.length ||
    voicing.missing.length ||
    !voicing.voices.every(
      (item) =>
        !item.ornament ||
        (item.ornament.arrival.note.id === item.structural.id &&
          item.ornament.arrival.tick < facts.span.toTick),
    )
  )
    return;
  return voicing;
}

export function structuralCadentialBass(facts: CadenceSpanFacts) {
  return (
    structuralCadentialArrival(facts)?.bass?.structural ??
    facts.boundarySlice?.notes.bass
  );
}

export function structuralCadentialEvidence(
  facts: CadenceSpanFacts,
): CadenceEvidence | undefined {
  const voicing = structuralCadentialArrival(facts);
  if (!voicing) return;
  return {
    code: "written-structural-arrival",
    value: "终止和声由原声部内的实写解决音确认",
    refs: [
      ...new Set(
        voicing.voices.flatMap(({ ornament }) =>
          ornament
            ? [
                ornament.departure.note.id,
                ...ornament.ornaments.map((note) => note.id),
                ornament.arrival.note.id,
              ]
            : [],
        ),
      ),
    ],
  };
}

export function isPlainTertian(identity: ChordIdentity, quality: ChordQuality) {
  const structure = identity.structure;
  return (
    structure.kind === "tertian" &&
    structure.quality === quality &&
    !structure.extensions.length &&
    !structure.alterations.length
  );
}

/** 无附加语义的普通原位根和弦；调用方给出要求的级数。 */
export function ordinaryRootChord(
  facts: CadenceSpanFacts,
  degree: 1 | 5,
  quality: ChordQuality,
) {
  const identity = facts.chord?.identity;
  const semantics = facts.span.semantics;
  return facts.degree === degree &&
    facts.interpretationStatus === "resolved" &&
    !!identity &&
    isPlainTertian(identity, quality) &&
    !semantics?.cadenceRole &&
    !semantics?.pedalContext &&
    !semantics?.mixture &&
    pitchClassEquals(identity.root, scaleDegreePitchClass(facts.key, degree)) &&
    chordIdentityInversion(identity) === 0
    ? identity
    : undefined;
}

export function isRootDominantBassMotion(
  motion: ReturnType<typeof writtenInterval>,
) {
  return (
    (motion.diatonicSteps === 3 && motion.semitones === 5) ||
    (motion.diatonicSteps === -4 && motion.semitones === -7)
  );
}

export function writtenArrival(
  before: AnalysisSlice,
  dominant: ChordIdentity,
  onset: AnalysisSlice,
  tonic: ChordIdentity,
) {
  if (
    !hasCadentialWrittenVoicing(before, dominant, true) ||
    !hasCadentialWrittenVoicing(onset, tonic, true) ||
    VOICE_ORDER.some((voice) => onset.notes[voice]!.startTick !== onset.tick)
  )
    return false;

  const bass = writtenInterval(
    before.notes.bass!.pitch,
    onset.notes.bass!.pitch,
  );
  if (!isRootDominantBassMotion(bass)) return false;
  const [, leading, , seventh] = chordIdentityToneSpellings(dominant);
  const [root, third, fifth] = chordIdentityToneSpellings(tonic);
  return upperVoices.every((voice) => {
    const from = before.notes[voice]!,
      to = onset.notes[voice]!;
    if (pitchClassEquals(from.pitch, leading)) {
      return (
        resolvesInVoice(before, onset, voice, root, 1) ||
        (voice !== "soprano" &&
          endOf(from) === onset.tick &&
          leadingToneDescendsToTonicFifth(from.pitch, to.pitch, leading, fifth))
      );
    }
    return (
      !seventh ||
      !pitchClassEquals(from.pitch, seventh) ||
      resolvesInVoice(before, onset, voice, third, -1)
    );
  });
}

export function hasWrittenAuthenticAnchor(
  dominant: CadenceSpanFacts,
  tonic: CadenceSpanFacts,
  slices: readonly AnalysisSlice[],
) {
  const source =
    ordinaryRootChord(dominant, 5, "dominant7") ??
    ordinaryRootChord(dominant, 5, "major");
  const landing = ordinaryRootChord(tonic, 1, tonic.key.mode);
  const index =
    dominant.span.sliceIndices[dominant.span.sliceIndices.length - 1];
  const before = index === undefined ? undefined : slices[index];
  const onset = tonic.boundarySlice;
  return (
    !!source &&
    !!landing &&
    !!before &&
    !!onset &&
    before.endTick === onset.tick &&
    writtenArrival(before, source, onset, landing)
  );
}

/** 属七 → 主三和弦这对身份都必须是普通原位和弦且语义无附加。 */
export function dominantAndTonicIdentities(
  dominant: CadenceSpanFacts,
  tonic: CadenceSpanFacts,
) {
  const source = dominant.chord?.identity;
  const target = tonic.chord?.identity;
  if (
    !source ||
    !target ||
    !isPlainTertian(source, "dominant7") ||
    !isPlainTertian(target, tonic.key.mode) ||
    !pitchClassEquals(target.root, tonic.key.tonic) ||
    tonic.span.semantics?.cadenceRole
  )
    return;
  return { source, target };
}

export function isCertainSubdivision(
  metric: MetricPosition | undefined,
): metric is MetricPosition {
  return metric?.role === "subdivision" && metric.confidence === "certain";
}

/** 实写终止音位：四声部完整、低音在音域内、允许省略五音时按加倍规则确认。 */
export function hasCadentialWrittenVoicing(
  slice: AnalysisSlice,
  identity: ChordIdentity,
  allowOmittedFifth: boolean,
) {
  if (!slice.completeSatb) return false;
  const notes = VOICE_ORDER.map((voice) => slice.notes[voice]!);
  const bass = slice.notes.bass!,
    soprano = slice.notes.soprano!;
  const floor = toMidi(bass.pitch),
    ceiling = toMidi(soprano.pitch);
  if (
    notes.some(
      (note) => toMidi(note.pitch) < floor || toMidi(note.pitch) > ceiling,
    )
  )
    return false;
  if (soundsCompleteWrittenChord(identity, notes, bass)) return true;
  if (!allowOmittedFifth) return false;
  const [root, third, , seventh] = chordIdentityToneSpellings(identity);
  return (
    pitchClassEquals(bass.pitch, identity.bass) &&
    notes.every(
      (note) =>
        !note.nonChordToneRole &&
        [root, third, seventh].some(
          (tone) => tone && pitchClassEquals(note.pitch, tone),
        ),
    ) &&
    notes.filter((note) => pitchClassEquals(note.pitch, root)).length ===
      (seventh ? 2 : 3) &&
    notes.some((note) => pitchClassEquals(note.pitch, third)) &&
    (!seventh || notes.some((note) => pitchClassEquals(note.pitch, seventh)))
  );
}
