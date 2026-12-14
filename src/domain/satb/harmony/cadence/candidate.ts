import { chordStructureQuality } from "../../model/chord";
import {
  pitchClassEquals,
  pitchClassValue,
  scaleDegreePitchClass,
} from "../../model/pitch";
import { authenticBassFormula } from "./bassFormula";
import {
  structuralCadentialArrival,
  structuralCadentialBass,
} from "./authenticEndings";
import { isFifthDegreeDominant } from "./context";
import type { PhraseSegment } from "../phrase";
import type { AnalysisSlice } from "../analysis/types";
import type {
  CadenceCompletion,
  CadenceForm,
  CadenceKind,
} from "../../model/cadence";
import type {
  CadenceCandidate,
  CadenceConfidence,
  CadenceEvidence,
  CadenceSpanFacts,
} from "./model";

/**
 * 终止式候选的构造、计分、冲突归并。
 * 来源：SATB-Master `harmony/cadence/detect.ts` 第 61–225、1026–1036 行。
 *
 * 源文件 1065 行，格式化后必然越过 500 行上限，因此按职责拆分；
 * `facts.at(-n)` 一律改为 `back(facts, -n)`（项目 TS lib 未到 ES2022）。
 */

export const confidenceRank: Record<CadenceConfidence, number> = {
  ambiguous: 0,
  probable: 1,
  certain: 2,
};

/** 读取倒数第 k 项：`back(list, 1)` 等价 `list.at(-1)`。 */
export function back<T>(items: readonly T[], offset: number): T | undefined {
  return items[items.length - offset];
}

export function scoreFor(
  kind: CadenceKind,
  phrase: PhraseSegment,
  evidence: readonly CadenceEvidence[],
) {
  const base =
    kind === "full"
      ? 90
      : kind === "deceptive"
        ? 84
        : kind === "supplementary"
          ? 80
          : 78;
  const support = evidence.some((item) => item.code === "bass-formula") ? 5 : 0;
  const metric = evidence.some((item) => item.code === "metric-support")
    ? 3
    : 0;
  const phrasePenalty = phrase.confidence === "probable" ? 8 : 0;
  return Math.max(0, Math.min(100, base + support + metric - phrasePenalty));
}

export function confidenceFor(
  score: number,
  phrase: PhraseSegment,
): CadenceConfidence {
  const evidenceConfidence: CadenceConfidence =
    score >= 85 ? "certain" : score >= 65 ? "probable" : "ambiguous";
  return confidenceRank[evidenceConfidence] <= confidenceRank[phrase.confidence]
    ? evidenceConfidence
    : phrase.confidence;
}

export function hasBassFormula(
  source: CadenceSpanFacts,
  target: CadenceSpanFacts,
  sourceDegree: 4 | 5,
  targetDegree: 1 | 5 | 6,
) {
  const sourceBass = structuralCadentialBass(source);
  const targetBass = structuralCadentialBass(target);
  if (!sourceBass || !targetBass) return false;
  return (
    pitchClassEquals(
      sourceBass.pitch,
      scaleDegreePitchClass(source.key, sourceDegree),
    ) &&
    pitchClassEquals(
      targetBass.pitch,
      scaleDegreePitchClass(target.key, targetDegree),
    )
  );
}

export function isDominantHalfEnding(facts: CadenceSpanFacts) {
  if (isFifthDegreeDominant(facts)) return true;
  if (!facts.isDominant || facts.degree !== 7 || !facts.chord) return false;
  const quality = chordStructureQuality(facts.chord.identity);
  return (
    (quality === "diminished7" || quality === "halfDiminished7") &&
    (pitchClassValue(facts.key.tonic) -
      pitchClassValue(facts.chord.identity.root) +
      12) %
      12 ===
      1
  );
}

export function completionFor(
  source: CadenceSpanFacts,
  target: CadenceSpanFacts,
): CadenceCompletion | undefined {
  if (!isFifthDegreeDominant(source) || !target.isTonic) return undefined;
  const formula = authenticBassFormula(
    target.key,
    source.chord?.identity,
    target.chord?.identity,
    structuralCadentialBass(source)?.pitch,
    structuralCadentialBass(target)?.pitch,
  );
  if (!formula || formula === "inverted")
    return formula ? "imperfect" : undefined;
  const soprano =
    structuralCadentialArrival(target)?.voices.find(
      (item) => item.voice === "soprano",
    )?.structural ?? target.boundarySlice?.notes.soprano;
  if (!soprano) return "imperfect";
  return pitchClassEquals(soprano.pitch, scaleDegreePitchClass(target.key, 1))
    ? "perfect"
    : "imperfect";
}

export function candidate(
  phrase: PhraseSegment,
  kind: CadenceKind,
  path: readonly CadenceSpanFacts[],
  evidence: readonly CadenceEvidence[],
  options: {
    readonly form?: CadenceForm;
    readonly completion?: CadenceCompletion;
    readonly confidenceCap?: CadenceConfidence;
    readonly unharmonizedLanding?: AnalysisSlice;
    readonly observedLandingTick?: number;
    readonly landingTick?: number;
  } = {},
): CadenceCandidate {
  const score = scoreFor(kind, phrase, evidence);
  const first = path[0].span;
  const last = back(path, 1)!.span;
  const evidenceConfidence = confidenceFor(score, phrase);
  const confidence =
    options.confidenceCap &&
    confidenceRank[evidenceConfidence] > confidenceRank[options.confidenceCap]
      ? options.confidenceCap
      : evidenceConfidence;
  const observedLandingTick =
    options.observedLandingTick ?? options.unharmonizedLanding?.tick;
  return {
    ...(observedLandingTick !== undefined && { observedLandingTick }),
    id:
      `cadence:${phrase.id}:${kind}:${first.id}:${last.id}` +
      (options.unharmonizedLanding
        ? `:notes-${options.unharmonizedLanding.tick}`
        : ""),
    phraseId: phrase.id,
    fromTick: first.fromTick,
    landingTick: options.landingTick ?? observedLandingTick ?? last.fromTick,
    toTick:
      options.unharmonizedLanding?.endTick ??
      back(path, 1)!.releaseTick ??
      last.toTick,
    ...(options.unharmonizedLanding && {
      unharmonizedLandingTick: options.unharmonizedLanding.tick,
    }),
    kind,
    form: options.form,
    completion: options.completion,
    confidence,
    score,
    spanIds: path.map((item) => item.span.id),
    chordIds: path.flatMap((item) => item.span.regionIds),
    evidence,
  };
}

export function cadenceLandingKey(item: CadenceCandidate) {
  return `${item.phraseId}:${item.toTick}`;
}

export function resolveConflicts(candidates: readonly CadenceCandidate[]) {
  const byLanding = new Map<string, CadenceCandidate[]>();
  candidates.forEach((item) => {
    const key = cadenceLandingKey(item);
    const group = byLanding.get(key) ?? [];
    group.push(item);
    byLanding.set(key, group);
  });
  const resolved: CadenceCandidate[] = [];
  for (const group of byLanding.values()) {
    const ordered = [...group].sort(
      (left, right) =>
        right.score - left.score ||
        left.toTick - left.fromTick - (right.toTick - right.fromTick),
    );
    const best = ordered[0];
    const alternative = ordered.find((item) => item.kind !== best.kind);
    if (alternative && best.score - alternative.score < 10) {
      resolved.push({
        ...best,
        confidence: "ambiguous",
        alternatives: [alternative],
      });
    } else {
      resolved.push(best);
    }
  }
  return resolved;
}

export function evidenceForPhrase(phrase: PhraseSegment): CadenceEvidence {
  return {
    code: "phrase-boundary",
    value: `乐句 ${phrase.id} 结束于 ${phrase.toTick}`,
    refs: [phrase.endBoundary?.id ?? phrase.id],
  };
}

export interface CadenceCandidates {
  readonly ordinary: CadenceCandidate[];
  readonly interior: CadenceCandidate[];
  readonly tonicTails: CadenceCandidate[];
}

export function mergeCadenceCandidates({
  ordinary,
  interior,
  tonicTails,
}: CadenceCandidates) {
  // 同一落点已有的终止式仍然拥有它的结构证据。
  const ordinaryLandings = new Set(ordinary.map(cadenceLandingKey));
  const known = [
    ...ordinary,
    ...interior.filter(
      (item) => !ordinaryLandings.has(cadenceLandingKey(item)),
    ),
  ];
  // 同一收束处独立检测到的终止式（含补充终止）都保留。
  const knownLandings = new Set(known.map(cadenceLandingKey));
  return Object.freeze(
    resolveConflicts([
      ...known,
      ...tonicTails.filter(
        (item) => !knownLandings.has(cadenceLandingKey(item)),
      ),
    ]),
  );
}
