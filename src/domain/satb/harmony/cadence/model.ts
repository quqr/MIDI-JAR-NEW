import type {
  CadenceAnnotation,
  CadenceCompletion,
  CadenceForm,
  CadenceKind,
} from "../../model/cadence";
import type { KeyReference } from "../../model/chord/types";
import type { AnalysisChord, AnalysisSlice, HarmonySpan } from "../analysis";
import type { StructuralVoicing } from "../facts/writtenVoicing";

/**
 * 终止式候选的类型与标注互转。
 * 来源：SATB-Master `harmony/cadence/model.ts`（逐条对照）。
 *
 * 与源的差别仅在类型来源：`CadenceKind/Form/Completion/Annotation` 已属
 * 目标原生会话模型（`model/cadence`），不再从源工程文档类型借用。
 */

export type CadenceConfidence = "certain" | "probable" | "ambiguous";

export interface CadenceEvidence {
  readonly code:
    | "phrase-boundary"
    | "dominant-to-tonic"
    | "written-structural-arrival"
    | "predominant-to-dominant"
    | "predominant-to-tonic"
    | "dorian-plagal-ending"
    | "dominant-to-alternative"
    | "written-deceptive-clausula"
    | "ends-on-dominant"
    | "cadential64-chain"
    | "dominant-neighbor-prolongation"
    | "dominant-before-tonic-gap"
    | "detached-dominant-to-tonic"
    | "detached-sparse-tonic"
    | "octave-tonic-ending"
    | "detached-deceptive-reprise"
    | "tonic-bass-suspension"
    | "staged-tonic-arrival"
    | "closing-tonic-decoration"
    | "closing-tonic-pedal"
    | "closing-tonic-revoicing"
    | "articulated-interior-ending"
    | "bass-formula"
    | "metric-support"
    | "soprano-tonic"
    | "stable-ending"
    | "ambiguous-semantics";
  readonly value: string;
  readonly refs?: readonly string[];
}

export interface CadenceCandidate {
  readonly id: string;
  readonly phraseId: string;
  /** 有见证的终止式准备起点，可能早于最后一次连接。 */
  readonly fromTick: number;
  /** 结构性落点，与随后的释放和记谱换句都不同。 */
  readonly landingTick: number;
  /** 收束音响或其独立验证延长的排他终点。 */
  readonly toTick: number;
  /** 落点处没有和弦区段时的实际终止到达。 */
  readonly unharmonizedLandingTick?: number;
  /** 仅凭区间无法确定到达时的实测起音。 */
  readonly observedLandingTick?: number;
  readonly kind: CadenceKind;
  readonly form?: CadenceForm;
  readonly completion?: CadenceCompletion;
  readonly confidence: CadenceConfidence;
  readonly score: number;
  readonly spanIds: readonly string[];
  readonly chordIds: readonly string[];
  readonly evidence: readonly CadenceEvidence[];
  readonly alternatives?: readonly CadenceCandidate[];
}

export interface CadenceSpanFacts {
  readonly span: HarmonySpan;
  /** 最后一个发声切片的结束，剔除和弦标记覆盖的静默。 */
  readonly releaseTick?: number;
  readonly key: KeyReference;
  readonly writtenKey: KeyReference;
  readonly hardBoundaryBefore: boolean;
  readonly chord?: AnalysisChord;
  readonly boundarySlice?: AnalysisSlice;
  readonly structuralArrival?: StructuralVoicing;
  readonly family?: "tonic" | "subdominant" | "dominant";
  readonly degree?: number;
  readonly isTonic?: boolean;
  readonly isDominant?: boolean;
  readonly isSubdominant?: boolean;
  readonly isCadential64: boolean;
  readonly isStable?: boolean;
  readonly interpretationStatus: "resolved" | "ambiguous" | "unavailable";
}

export function observedCadenceLandingTick(candidate: CadenceCandidate) {
  return candidate.observedLandingTick ?? candidate.unharmonizedLandingTick;
}

export function matchingObservedCadence(
  annotation: CadenceAnnotation,
  candidates: readonly CadenceCandidate[],
) {
  if (
    annotation.observedLandingTick === undefined ||
    annotation.source !== "accepted-candidate"
  )
    return;
  return candidates.find(
    (candidate) =>
      candidate.confidence !== "ambiguous" &&
      observedCadenceLandingTick(candidate) ===
        annotation.observedLandingTick &&
      candidate.fromTick === annotation.fromTick &&
      candidate.toTick === annotation.toTick &&
      candidate.phraseId === annotation.phraseId &&
      candidate.kind === annotation.kind &&
      candidate.form === annotation.form &&
      candidate.completion === annotation.completion,
  );
}

export function reviewObservedCadenceAnnotation(
  annotation: CadenceAnnotation,
  candidates: readonly CadenceCandidate[],
): CadenceAnnotation {
  if (annotation.observedLandingTick === undefined) return annotation;
  const stale = !matchingObservedCadence(annotation, candidates);
  return annotation.stale === stale ? annotation : { ...annotation, stale };
}

export function annotationFromCadenceCandidate(
  candidate: CadenceCandidate,
  id: string,
): CadenceAnnotation {
  const { phraseId, fromTick, toTick, kind, form, completion } = candidate;
  const observedLandingTick = observedCadenceLandingTick(candidate);
  return {
    id,
    phraseId,
    fromTick,
    toTick,
    kind,
    form,
    completion,
    ...(observedLandingTick !== undefined && { observedLandingTick }),
    source: "accepted-candidate",
    confidence: candidate.confidence === "certain" ? "certain" : "probable",
    locked: false,
  };
}

export { clipHarmonySpan, sliceWithinSpan } from "../facts/span";
