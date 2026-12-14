import {
  chordIdentityInversion,
  chordIdentityToneSpellings,
} from "../../model/chord";
import {
  keyEquals,
  pitchClassEquals,
  scaleDegreePitchClass,
  spelledPitchEquals,
  writtenInterval,
} from "../../model/pitch";
import { VOICE_ORDER } from "../../model/ids";
import { ticksPerBeat, type MeasureInfo } from "../../model/time";
import type { AnalysisSlice, ProjectSnapshot } from "../analysis/types";
import type { PhraseSegment } from "../phrase";
import { SATB_PPQ } from "../../model/constants";
import { sameDetachedRhythm, writtenAttack } from "./authenticEndings";
import { bassStepsUpToSubmediant } from "./writtenFrame";
import { candidate } from "./candidate";
import { isFifthDegreeDominant } from "./context";
import type { CadenceEvidence, CadenceSpanFacts } from "./model";

/**
 * 前段顿奏欺骗终止 + 原材料重奏的确认。
 * 来源：SATB-Master `harmony/cadence/phraseEndings.ts` 第 268–371 行。
 */

export type Score = {
  readonly project: Pick<ProjectSnapshot, "tracks" | "meterEvents">;
  readonly slices: readonly AnalysisSlice[];
};

// 比较到终止准备为止的实写声部。两次陈述里，和弦标记可以把相同音符切成不同的区段。
function reprisesOpening(
  { project }: Score,
  start: number,
  end: number,
  offset: number,
) {
  return project.tracks
    .filter((track) => track.kind === "voice")
    .every((track) => {
      const window = (left: number, right: number) =>
        track.notes
          .filter(
            (n) => n.startTick < right && left < n.startTick + n.durationTicks,
          )
          .sort((a, b) => a.startTick - b.startTick);
      const original = window(start, end),
        reprise = window(start + offset, end + offset);
      const outer = track.voice === "soprano" || track.voice === "bass";
      return (
        original.length > 0 &&
        original.length === reprise.length &&
        (!outer ||
          original.some(
            (n) => !spelledPitchEquals(n.pitch, original[0].pitch),
          )) &&
        original.every(
          (n, i) =>
            n.startTick >= start &&
            n.startTick + n.durationTicks <= end &&
            reprise[i].startTick === n.startTick + offset &&
            reprise[i].durationTicks === n.durationTicks &&
            spelledPitchEquals(reprise[i].pitch, n.pitch),
        )
      );
    });
}

export interface ConfirmedEnding {
  readonly preparation: CadenceSpanFacts;
  readonly dominant: CadenceSpanFacts;
  readonly arrival: AnalysisSlice;
  readonly tonic?: CadenceSpanFacts;
  readonly proof: CadenceEvidence;
}

// 模板边界可能落在被复制材料内部的休止上，也可能落在首个准备的释放点。
// 落在 V、VI 或新乐句起点上的切分仍然成立。
function isInternalRest(
  score: Pick<Score, "slices">,
  tick: number,
  opening: number,
  pre: AnalysisSlice,
  offset: number,
) {
  if (
    !(
      tick === pre.endTick ||
      (opening < tick && tick < pre.tick) ||
      (opening + offset < tick && tick < pre.tick + offset)
    )
  )
    return false;
  const rest = score.slices.find((s) => s.tick === tick);
  const attack = rest && score.slices[rest.index - 1];
  return (
    !!rest &&
    !rest.chord &&
    !Object.keys(rest.notes).length &&
    !!attack?.notes.soprano &&
    !!attack.notes.bass &&
    Object.values(attack.notes).length >= 3 &&
    Object.values(attack.notes).every(
      (n) => n.startTick + n.durationTicks === tick,
    )
  );
}

/** 斯波索宾 §20.7：同一开头到达两个终止准备，只有较早的属避开预期主音。
 * 调用方已经确立第二个顿奏正格收束。 */
export function precedingDetachedDeception(
  score: Score,
  openingTick: number,
  facts: readonly CadenceSpanFacts[],
  ending: ConfirmedEnding,
  measureFor: (tick: number) => MeasureInfo | undefined,
  inferredCuts: readonly number[] = [],
) {
  const {
    preparation: laterPre,
    dominant: laterV,
    arrival: finalOnset,
    tonic,
  } = ending;
  const key = tonic?.key ?? laterV.key;
  const opening = measureFor(openingTick);
  if (
    !opening ||
    opening.startTick !== openingTick ||
    !laterPre.chord ||
    key.mode !== "major" ||
    score.project.meterEvents.some(
      (e) => openingTick < e.tick && e.tick < finalOnset.endTick,
    ) ||
    score.slices.some(
      (s) =>
        openingTick <= s.tick &&
        s.tick < finalOnset.endTick &&
        s.key.id !== finalOnset.key.id,
    )
  )
    return;
  const inKey = (f: CadenceSpanFacts) =>
    f.interpretationStatus === "resolved" &&
    keyEquals(f.key, key) &&
    f.span.semantics?.interpretations.length === 1 &&
    !f.span.semantics.alternatives?.length &&
    !f.span.semantics?.mixture &&
    !f.span.semantics?.cadenceRole &&
    !f.span.semantics?.pedalContext;
  if (!inKey(laterPre) || !inKey(laterV) || (tonic && !inKey(tonic))) return;
  let found:
    | {
        dominant: CadenceSpanFacts;
        vi: CadenceSpanFacts;
        evidence: CadenceEvidence;
      }
    | undefined;
  for (let i = 2; i < facts.length; i++) {
    const pre = facts[i - 2],
      dominant = facts[i - 1],
      vi = facts[i];
    if (
      !pre.isSubdominant ||
      pre.degree !== laterPre.degree ||
      !pre.chord ||
      !pitchClassEquals(
        pre.chord.identity.root,
        laterPre.chord.identity.root,
      ) ||
      !pitchClassEquals(
        pre.chord.identity.bass,
        laterPre.chord.identity.bass,
      ) ||
      !dominant.isDominant ||
      dominant.degree !== 5 ||
      vi.family !== "tonic" ||
      vi.degree !== 6 ||
      ![pre, dominant, vi].every(inKey)
    )
      continue;
    const d = dominant.chord?.identity,
      t = vi.chord?.identity;
    if (
      !d ||
      !t ||
      d.structure.kind !== "tertian" ||
      d.structure.quality !== "major" ||
      t.structure.kind !== "tertian" ||
      t.structure.quality !== "minor" ||
      [d.structure, t.structure].some(
        (s) => s.extensions.length || s.alterations.length,
      ) ||
      chordIdentityInversion(d) !== 0 ||
      chordIdentityInversion(t) !== 0 ||
      !pitchClassEquals(d.root, scaleDegreePitchClass(key, 5)) ||
      !pitchClassEquals(t.root, scaleDegreePitchClass(key, 6))
    )
      continue;

    const p = pre.boundarySlice,
      v = dominant.boundarySlice,
      arrival = vi.boundarySlice;
    const bar = measureFor(vi.span.fromTick);
    const offset = laterPre.span.fromTick - pre.span.fromTick;
    const restart = openingTick + offset;
    if (
      !bar ||
      opening.endTick > pre.span.fromTick ||
      bar.startTick !== vi.span.fromTick ||
      measureFor(restart)?.startTick !== restart ||
      restart < vi.span.toTick ||
      !p ||
      !v ||
      !arrival ||
      laterV.span.fromTick !== v.tick + offset ||
      finalOnset.tick !== arrival.tick + offset ||
      laterPre.span.toTick !== p.endTick + offset ||
      laterV.span.toTick !== v.endTick + offset ||
      !sameDetachedRhythm(
        p,
        v,
        arrival,
        score.slices,
        ticksPerBeat(SATB_PPQ, bar.denominator),
      ) ||
      !writtenAttack(pre, chordIdentityToneSpellings(pre.chord.identity)) ||
      !writtenAttack(dominant, chordIdentityToneSpellings(d)) ||
      !writtenAttack(vi, chordIdentityToneSpellings(t))
    )
      continue;
    const leading = chordIdentityToneSpellings(d)[1];
    if (
      !bassStepsUpToSubmediant(v, arrival) ||
      VOICE_ORDER.some((voice) => {
        const before = v.notes[voice],
          after = arrival.notes[voice];
        if (!before || !after || !pitchClassEquals(before.pitch, leading))
          return false;
        const motion = writtenInterval(before.pitch, after.pitch);
        return motion.diatonicSteps !== 1 || motion.semitones !== 1;
      })
    )
      continue;
    // VI 释放后，单声部小引子可以带进重奏；若中间另有和声分句，回来的语境就变了。
    if (
      score.slices.some(
        (s) =>
          vi.span.toTick <= s.tick &&
          s.tick < restart &&
          (s.chord || Object.keys(s.notes).length > 1),
      ) ||
      inferredCuts.some(
        (tick) => !isInternalRest(score, tick, openingTick, p, offset),
      ) ||
      !reprisesOpening(score, openingTick, p.tick, offset)
    )
      continue;
    if (found) return;
    found = {
      dominant,
      vi,
      evidence: {
        code: "detached-deceptive-reprise",
        value: "前段属至六级，原材料重奏后以相同的顿奏节奏落主",
        refs: [
          pre.span.id,
          dominant.span.id,
          vi.span.id,
          ...(ending.proof.refs ?? []),
        ],
      },
    };
  }
  return found;
}

/** 前段顿奏欺骗终止被确认为候选；仍标记为「可能」，因为它依赖材料重奏。 */
export function deceptiveRepriseCandidate(
  phrase: PhraseSegment,
  earlier: NonNullable<ReturnType<typeof precedingDetachedDeception>>,
) {
  return candidate(
    phrase,
    "deceptive",
    [earlier.dominant, earlier.vi],
    [
      earlier.evidence,
      { code: "dominant-to-alternative", value: "本调原位属和弦到六级" },
    ],
    {
      form: isFifthDegreeDominant(earlier.dominant) ? "authentic" : undefined,
      confidenceCap: "probable",
      observedLandingTick: earlier.vi.span.fromTick,
    },
  );
}
