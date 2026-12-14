import type { MetricTimeline } from "../../model/metric";
import type { EventScan } from "./eventScan";
import { eventThresholds, eventWeights } from "./eventTheory";
import { measureAt } from "./timelineEvidence";
import type {
  PhraseBoundaryCandidate,
  PhraseEventRejection,
  PhraseEvidence,
} from "./types";

/** 单个候选点的加权求和。来源：SATB-Master `analyze.ts` 的 `eventCandidates` 打分段。 */

interface TickScoreInput {
  tick: number;
  pause: boolean;
  longRelease: boolean;
  wholeBarRelease: boolean;
  closure: number;
  structuralBreath: boolean;
  heldDominant: boolean;
  restart: number | undefined;
  closingTick: number;
  onPickup: boolean;
  onFourBarGrid: boolean;
  tonicRestart: boolean;
  soundAcross: boolean;
  continuousHarmony: boolean;
  unstable: boolean;
  dominantArrival: boolean;
  reset: PhraseEvidence | boolean | undefined;
  reprise: PhraseEvidence | undefined;
  returnsAfterDominant: boolean;
  submediantRelease: PhraseEvidence | boolean | undefined;
  articulatedHit: boolean;
  periodicDistance: number;
}

/** 单个候选点的加权求和（与源实现的分项顺序一一对应）。 */
export function scoreTick(
  timeline: MetricTimeline,
  scan: EventScan,
  input: TickScoreInput,
): { score: number; regular: PhraseBoundaryCandidate | undefined } {
  const atRestart =
    input.pause &&
    input.tick === input.restart &&
    input.closingTick < input.tick &&
    (scan.barlines.has(input.tick) ||
      input.onPickup ||
      (measureAt(timeline, input.tick)?.startTick ?? input.tick) <=
        input.closingTick);
  const pauseBarline =
    input.pause &&
    scan.barlines.has(input.tick) &&
    input.tick > input.closingTick &&
    input.tick !== input.restart;
  const releaseScore = input.pause
    ? eventWeights.pause
    : input.longRelease
      ? eventWeights.longRelease
      : input.wholeBarRelease
        ? eventWeights.wholeBarRelease
        : 0;
  const score =
    Math.max(
      input.returnsAfterDominant ||
        input.submediantRelease ||
        input.articulatedHit
        ? eventWeights.reprise + eventWeights.cadence
        : 0,
      input.reset
        ? eventWeights.reprise +
            (input.onPickup || input.closure === eventWeights.cadence
              ? eventWeights.resetAlignment
              : 0) +
            Number(
              Number.isInteger(
                input.periodicDistance / eventThresholds.phraseGridMeasures,
              ),
            )
        : 0,
      input.reprise ? eventWeights.reprise : 0,
      releaseScore +
        input.closure +
        (input.structuralBreath ? eventWeights.structuralBreath : 0) +
        (input.heldDominant ? eventWeights.heldDominant : 0) +
        (atRestart
          ? eventWeights.restart
          : pauseBarline
            ? eventWeights.pauseBarline
            : 0) +
        (input.tonicRestart ? eventWeights.tonicRestart : 0) +
        (input.onFourBarGrid ? eventWeights.fourBarGrid : 0) +
        (input.onPickup ? eventWeights.pickup : 0) +
        (input.soundAcross ? eventWeights.sustainedVoice : 0) +
        (input.continuousHarmony ? eventWeights.continuousHarmony : 0) +
        (input.unstable &&
        !(input.dominantArrival && input.tonicRestart && input.structuralBreath)
          ? eventWeights.unstable
          : 0),
    ) - eventWeights.divisionCost;
  return { score, regular: scan.establishedByTick.get(input.tick) };
}

export interface TickEvidenceFlags {
  structuralBreath: boolean;
  onPickup: boolean;
  onFourBarGrid: boolean;
  tonicRestart: boolean;
  soundAcross: boolean;
  unstable: boolean;
  reprise: PhraseEvidence | undefined;
  reset: PhraseEvidence | boolean | undefined;
  submediantRelease: PhraseEvidence | boolean | undefined;
  returnsAfterDominant: boolean;
}

/** 该候选点命中的证据条目，顺序与源实现一致。 */
export function tickEvidence(flags: TickEvidenceFlags): PhraseEvidence[] {
  const evidence: PhraseEvidence[] = [];
  if (flags.structuralBreath)
    evidence.push({
      code: "coordinated-breath",
      value: "收束后有多声部释放与重起的实写证据",
    });
  if (flags.onPickup)
    evidence.push({ code: "pickup-alignment", value: "与开头弱起的拍位对齐" });
  if (flags.onFourBarGrid)
    evidence.push({
      code: "phrase-length-grid",
      value: "距开头为四小节的整数倍",
    });
  if (flags.tonicRestart)
    evidence.push({ code: "tonic-restart", value: "后句从主和弦起奏" });
  if (flags.soundAcross)
    evidence.push({ code: "sustained-voice", value: "有声部跨过候选边界持续" });
  if (flags.unstable)
    evidence.push({ code: "unstable-ending", value: "前句末和声尚需解决" });
  if (flags.reprise) evidence.push(flags.reprise);
  if (typeof flags.reset === "object") evidence.push(flags.reset);
  if (typeof flags.submediantRelease === "object")
    evidence.push(flags.submediantRelease);
  if (flags.returnsAfterDominant)
    evidence.push({
      code: "periodic-opening-return",
      value: "属收束后在相同拍位再现开头的节奏与旋律音程",
    });
  return evidence;
}

export interface RejectionInput {
  detachedDeception: boolean;
  pause: boolean;
  detachedClosure: boolean;
  reprise: boolean;
  onBarline: boolean;
  closingTick: number;
  tick: number;
  onPickup: boolean;
  structuralBreath: boolean;
  reset: boolean;
  continuousHarmony: boolean;
  renewedAfterCadence: boolean;
  returnsAfterDominant: boolean;
  score: number;
}

/** 候选点被拒绝的原因；顺序即优先级，与源实现一致。 */
export function rejectionReason(
  input: RejectionInput,
): PhraseEventRejection["reason"] | undefined {
  if (input.detachedDeception) return "detached-deception";
  if (
    input.pause &&
    !input.detachedClosure &&
    !input.reprise &&
    (!input.onBarline || input.tick !== input.closingTick)
  )
    return "pause-without-closure";
  if (
    !input.onBarline &&
    !input.onPickup &&
    !input.structuralBreath &&
    !input.reprise &&
    !input.reset
  )
    return "off-grid-without-articulation";
  if (
    input.continuousHarmony &&
    !input.renewedAfterCadence &&
    !input.reprise &&
    !input.reset &&
    !input.returnsAfterDominant
  )
    return "continuous-harmony";
  if (input.score <= eventThresholds.minimumScoreExclusive)
    return "nonpositive-score";
  return undefined;
}
