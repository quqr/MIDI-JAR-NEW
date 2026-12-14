import type { CadenceAnnotation } from "../../model/cadence";
import type { ChordRegion } from "../../model/session";
import type { KeyEvent, MeterEvent } from "../../model/events";
import type { NonChordToneRole, PhraseBoundary } from "../../model/session";
import type { SpelledPitch } from "../../model/pitch";

/**
 * 乐句分析的输入契约。
 * 来源：SATB-Master `src/domain/harmony/phrase/types.ts`。
 * 刻意保持「结构型」而不是绑定会话类型：分析内核只读这几个字段，
 * 由 `phraseInputOf(session)` 做适配，移植后的实现可以逐行对照源项目。
 */

export type PhraseBoundarySource = PhraseBoundary["source"];
export type PhraseConfidence = PhraseBoundary["confidence"];
export type { PhraseBoundary };

export interface PhraseEvidence {
  readonly code:
    | "manual-boundary"
    | "project-start"
    | "project-end"
    | "all-voices-end"
    | "silence-after-target"
    | "long-note-release"
    | "coordinated-breath"
    | "cadential-restart"
    | "articulated-release"
    | "periodic-opening-return"
    | "stable-harmony"
    | "cadential-connection"
    | "metric-support"
    | "new-material"
    | "continuous-following-harmony"
    | "soprano-opening-reprise"
    | "regular-template-target"
    | "regular-template-boundary"
    | "semantic-ambiguity"
    | "pickup-alignment"
    | "phrase-length-grid"
    | "tonic-restart"
    | "sustained-voice"
    | "unstable-ending";
  readonly value: string;
  readonly refs?: readonly string[];
}

export interface PhraseSegment {
  readonly id: string;
  readonly fromTick: number;
  readonly toTick: number;
  readonly startBoundary?: PhraseBoundary;
  readonly endBoundary?: PhraseBoundary;
  readonly source: "manual" | "inferred" | "mixed";
  readonly confidence: PhraseConfidence;
  readonly evidence: readonly PhraseEvidence[];
}

export type PhraseTargetRatio = "half" | "third" | "two-thirds" | "event";
export type PhraseSupport = "strong" | "moderate" | "weak";

export interface PhraseBoundaryCandidate {
  readonly tick: number;
  readonly targetRatio: PhraseTargetRatio;
  readonly distanceToTarget: number;
  readonly support: PhraseSupport;
  readonly score: number;
  readonly confidence: Exclude<PhraseConfidence, "certain">;
  readonly evidence: readonly PhraseEvidence[];
}

export type PhraseStructureTemplate =
  | { readonly kind: "single"; readonly boundaries: readonly [] }
  | {
      readonly kind: "duple";
      readonly boundaries: readonly [PhraseBoundaryCandidate];
    }
  | {
      readonly kind: "triple";
      readonly boundaries: readonly [
        PhraseBoundaryCandidate,
        PhraseBoundaryCandidate,
      ];
    }
  | {
      readonly kind: "multi";
      readonly boundaries: readonly PhraseBoundaryCandidate[];
    };

/** 事件扫描阶段第一次命中的拦截原因（早于模板选择）。 */
export interface PhraseEventRejection {
  readonly tick: number;
  readonly reason:
    | "outside-effective-range"
    | "effective-opening"
    | "established-short-release"
    | "uninterrupted-sequence"
    | "detached-deception"
    | "pause-without-closure"
    | "off-grid-without-articulation"
    | "continuous-harmony"
    | "nonpositive-score";
  readonly score?: number;
}

export interface PhraseAnalysis {
  readonly eventRejections?: readonly PhraseEventRejection[];
  readonly boundaries: readonly PhraseBoundary[];
  readonly candidates: readonly PhraseBoundaryCandidate[];
  readonly segments: readonly PhraseSegment[];
  readonly template: PhraseStructureTemplate;
}

export interface PhraseAnalysisOptions {
  /** 记录事件候选首次触发的拒绝原因；进入模板竞争的候选见 candidates。 */
  readonly includeEventRejections?: boolean;
  /** 实时分析只读已保存的边界，推导流程才开启候选扫描。 */
  readonly generateCandidates?: boolean;
  /** 把高置信度的自动边界并入本次分析使用的结构边界。 */
  readonly includeInferredBoundaries?: boolean;
  /** 重建自动边界时保留人工边界，丢弃上一次推导的边界。 */
  readonly replaceInferredBoundaries?: boolean;
}

export interface PhraseAnalysisInput {
  readonly lengthTicks: number;
  readonly ppq?: number;
  readonly meterEvents?: readonly MeterEvent[];
  readonly keyEvents?: readonly KeyEvent[];
  readonly structure?: {
    readonly phraseBoundaries?: readonly PhraseBoundary[];
  };
  readonly satbTracks?: readonly {
    readonly id?: string;
    readonly notes: readonly {
      readonly id?: string;
      readonly startTick: number;
      readonly durationTicks: number;
      readonly pitch?: SpelledPitch;
      readonly nonChordToneRole?: NonChordToneRole;
    }[];
  }[];
  readonly chordRegions?: readonly ChordRegion[];
  readonly chordTrack?: {
    readonly regions: readonly ChordRegion[];
    readonly cadenceAnnotations?: readonly Pick<
      CadenceAnnotation,
      "kind" | "stale" | "fromTick" | "toTick"
    >[];
  };
}
