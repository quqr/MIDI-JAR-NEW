import type { CadenceAnnotation } from "../../model/cadence";
import type { HarmonySemantics } from "../../model/chord/types";
import type { KeyEvent } from "../../model/events";
import type { NoteEvent, ChordRegion, SatbSession } from "../../model/session";
import type { VoiceId } from "../../model/ids";
import type { WrittenInterval } from "../../model/pitch";
import type { MetricTimeline } from "../../model/metric";
import type { RuleDependencyScope } from "../types";
import type { CadenceCandidate } from "../cadence/model";
import type { WrittenProlongation } from "../facts/prolongation";
import type {
  FunctionalTargetChainFact,
  HarmonyConnectionAssessment,
} from "../rules/connections";
import type { HarmonyContextFacts } from "../rules/sharedFacts";
import type {
  PhraseBoundary,
  PhraseBoundaryCandidate,
  PhraseSegment,
} from "../phrase/types";

/**
 * 分析内核对外的只读类型。
 * 来源：SATB-Master `src/domain/harmony/analysis.ts` 的类型段；
 * 这里单独成文件，避免类型与实现互相拖成巨型模块。
 */

/** 递归深层只读映射，用于保证分析快照不可变。 */
export type DeepReadonly<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends readonly (infer Item)[]
    ? readonly DeepReadonly<Item>[]
    : T extends object
      ? { readonly [Key in keyof T]: DeepReadonly<T[Key]> }
      : T;

/** 深度只读的会话快照。 */
export type ProjectSnapshot = DeepReadonly<SatbSession>;
export type AnalysisNote = DeepReadonly<NoteEvent>;
export type AnalysisChord = DeepReadonly<ChordRegion>;
export type AnalysisKey = DeepReadonly<KeyEvent>;

/**
 * 分析切片。
 *
 * 在音符起止、和弦区段起止、调号变更处切割形成的半开区间 [tick, endTick)，
 * 记录该区间内活跃的音符、本 tick 新起奏的声部、当前调号与和弦。
 */
export interface AnalysisSlice {
  readonly index: number;
  readonly tick: number;
  readonly endTick: number;
  readonly notes: Readonly<Partial<Record<VoiceId, AnalysisNote>>>;
  readonly attackVoiceIds: readonly VoiceId[];
  readonly key: AnalysisKey;
  readonly chord?: AnalysisChord;
  readonly completeSatb: boolean;
  readonly continuity: "continuous" | "project-start";
}

/** 同一声部连续两个起奏音符之间的转换事实。 */
export interface MelodyTransition {
  readonly id: string;
  readonly voiceId: VoiceId;
  readonly previous: AnalysisNote;
  readonly current: AnalysisNote;
  readonly contiguous: boolean;
  readonly sameKey: boolean;
  readonly sameHarmony: boolean;
  readonly writtenInterval: WrittenInterval;
}

/** 相邻两个切片之间的转换关系与发生变化的声部。 */
export interface SliceTransition {
  readonly id: string;
  readonly previousIndex: number;
  readonly currentIndex: number;
  readonly previous: AnalysisSlice;
  readonly current: AnalysisSlice;
  readonly contiguous: boolean;
  readonly sameKey: boolean;
  /** 同和弦（忽略低音与转位）。 */
  readonly sameHarmony: boolean;
  readonly changedVoiceIds: readonly VoiceId[];
}

/**
 * 和声区段：把时间相连、调性相同、和弦实体一致（忽略低音与转位）
 * 且语义解释相同的切片聚合为连续区段。
 */
export interface HarmonySpan {
  readonly id: string;
  readonly fromTick: number;
  readonly toTick: number;
  readonly regionIds: readonly string[];
  readonly sliceIndices: readonly number[];
  readonly identityKey: string;
  readonly semantics?: DeepReadonly<HarmonySemantics>;
  readonly status: "complete" | "ambiguous";
  readonly entryTransitionIndex?: number;
  readonly exitTransitionIndex?: number;
}

/** 工程变更后受影响的 Tick 区间与需要重算的分析粒度。 */
export interface AnalysisInvalidationRange {
  readonly fromTick: number;
  readonly toTick: number;
  readonly scopes: readonly RuleDependencyScope[];
}

export interface SliceBuildResult {
  readonly slices: readonly AnalysisSlice[];
  readonly notesByVoice: Record<VoiceId, AnalysisNote[]>;
}

export interface SpanBuildResult {
  readonly harmonySpans: readonly HarmonySpan[];
  readonly sliceSpanIds: ReadonlyMap<number, string>;
  readonly chordSpanIds: ReadonlyMap<string, readonly string[]>;
}

export type { MetricTimeline };

/**
 * 和声分析快照：切片、区段、转换、连接评估与共享事实的完整只读上下文。
 * 来源：SATB-Master `harmony/analysis.ts` 的 `HarmonyAnalysis`。
 *
 * 与源的差别：`revision` 保留（由调用方递增，用于丢弃过期结果）；
 * `project` 是目标原生 `SatbSession` 的深度只读快照。
 */
export interface HarmonyAnalysis {
  readonly revision: number;
  readonly project: ProjectSnapshot;
  readonly metricTimeline: MetricTimeline;
  readonly phraseBoundaries: readonly PhraseBoundary[];
  readonly phraseBoundaryCandidates: readonly PhraseBoundaryCandidate[];
  readonly phraseSegments: readonly PhraseSegment[];
  readonly cadenceCandidates: readonly CadenceCandidate[];
  readonly cadenceAnnotations: readonly DeepReadonly<CadenceAnnotation>[];
  readonly cadenceAtTick: ReadonlyMap<
    number,
    CadenceCandidate | DeepReadonly<CadenceAnnotation>
  >;
  readonly slices: readonly AnalysisSlice[];
  readonly harmonySpans: readonly HarmonySpan[];
  readonly sliceSpanIds: ReadonlyMap<number, string>;
  readonly chordSpanIds: ReadonlyMap<string, readonly string[]>;
  readonly melodyTransitions: readonly MelodyTransition[];
  readonly sliceTransitions: readonly SliceTransition[];
  readonly connections: readonly HarmonyConnectionAssessment[];
  readonly writtenProlongations: ReadonlyMap<number, WrittenProlongation>;
  readonly targetChains: readonly FunctionalTargetChainFact[];
  readonly contextFacts: HarmonyContextFacts;
  readonly notesByVoice: Readonly<Record<VoiceId, readonly AnalysisNote[]>>;
  readonly noteById: ReadonlyMap<string, AnalysisNote>;
  readonly noteVoiceById: ReadonlyMap<string, VoiceId>;
  readonly chordById: ReadonlyMap<string, AnalysisChord>;
  readonly invalidationRanges: readonly AnalysisInvalidationRange[];
  readonly auxiliarySummary: {
    readonly trackCount: number;
    readonly noteCount: number;
  };
}
