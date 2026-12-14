import type { VoiceId } from "../../../model/ids";
import type {
  AnalysisChord,
  AnalysisNote,
  AnalysisSlice,
  HarmonySpan,
} from "../../analysis/types";
import type { CadenceCandidate } from "../../cadence/model";
import type { CadenceAnnotation } from "../../../model/cadence";
import type { PhraseSegment } from "../../phrase/types";
import type { HarmonyConnectionAssessment } from "../connections";

/**
 * 规则看到的结构视图。
 * 来源：SATB-Master `harmony/rules/context/views.ts`（逐行对照）。
 *
 * 视图只是「已冻结的分析对象 + 少量导航字段」的组合，不复制分析结果：
 * 规则拿到的 `span`、`slice`、`connection` 与分析快照里的是同一份对象。
 */

export interface NoteView {
  readonly note: AnalysisNote;
  readonly voiceId: VoiceId;
}

export interface SpanView {
  readonly span: HarmonySpan;
  readonly slices: readonly AnalysisSlice[];
  readonly firstSlice: AnalysisSlice;
  readonly lastSlice: AnalysisSlice;
  readonly chords: readonly AnalysisChord[];
}

export interface ConnectionView {
  readonly connection: HarmonyConnectionAssessment;
  readonly source: SpanView;
  readonly target: SpanView;
  readonly sourceBoundary: AnalysisSlice;
  readonly targetBoundary: AnalysisSlice;
}

export interface SpanNeighborhood {
  readonly current: SpanView;
  readonly previous?: SpanView;
  readonly next?: SpanView;
  readonly incoming?: ConnectionView;
  readonly outgoing?: ConnectionView;
}

export interface CadenceView {
  readonly id: string;
  readonly fromTick: number;
  readonly toTick: number;
  readonly phraseId: string;
  readonly kind: CadenceCandidate["kind"];
  readonly form?: CadenceCandidate["form"];
  readonly completion?: CadenceCandidate["completion"];
  readonly confidence: CadenceCandidate["confidence"];
  readonly source: "candidate" | "manual" | "accepted-candidate";
  readonly candidate?: CadenceCandidate;
  readonly annotation?: CadenceAnnotation;
  readonly phrase?: PhraseSegment;
  readonly spans: readonly SpanView[];
  /** 抵达处的和弦区段（如果有和弦）。 */
  readonly landingSpan?: SpanView;
  /** 抵达前最后一个不同的和弦区段，包含被承认的休止。 */
  readonly precedingSpan?: SpanView;
  /** 仅凭范围无法定位抵达点时记录的实际起音。 */
  readonly observedLandingTick?: number;
  readonly chords: readonly AnalysisChord[];
  readonly evidence: readonly CadenceCandidate["evidence"][number][];
}

export interface NoteNeighborhood {
  readonly current: NoteView;
  /** 同一声部中前一个起奏音符。 */
  readonly previous?: NoteView;
  /** 同一声部中后一个起奏音符。 */
  readonly next?: NoteView;
  readonly attackSlice: AnalysisSlice;
  readonly span?: SpanView;
}
