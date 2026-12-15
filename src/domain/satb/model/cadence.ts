/**
 * 终止式标注：人工确认或被接受的候选。
 * 来源：SATB-Master `src/domain/project/types.ts`（CadenceKind/Form/Completion/Annotation）。
 * 放在 `chordTrack.cadenceAnnotations` 上，与和弦区段同属「已确认的和声解释」。
 */

export type CadenceKind = "full" | "half" | "supplementary" | "deceptive";

export type CadenceForm = "authentic" | "plagal";

export type CadenceCompletion = "perfect" | "imperfect";

export interface CadenceAnnotation {
  /** 已确认候选范围内的实际落点；人工标注通常不填。 */
  observedLandingTick?: number;
  id: string;
  phraseId: string;
  fromTick: number;
  toTick: number;
  kind: CadenceKind;
  form?: CadenceForm;
  completion?: CadenceCompletion;
  source: "manual" | "accepted-candidate";
  confidence: "certain" | "probable";
  locked: boolean;
  stale?: boolean;
}

export const CADENCE_KINDS: readonly CadenceKind[] = [
  "full",
  "half",
  "supplementary",
  "deceptive",
];

export const CADENCE_FORMS: readonly CadenceForm[] = ["authentic", "plagal"];

export const CADENCE_COMPLETIONS: readonly CadenceCompletion[] = [
  "perfect",
  "imperfect",
];
