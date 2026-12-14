import { VOICE_ORDER, type VoiceId } from "../../model/ids";
import { writtenInterval } from "../../model/pitch";
import { buildMetricTimeline } from "../../model/metric";
import type { SatbSession } from "../../model/session";
import type { CadenceCandidate } from "../cadence/model";
import { reviewObservedCadenceAnnotation } from "../cadence/model";
import { cadenceInputs } from "../cadence/projectEvidence";
import { detectCadences } from "../cadence/detect";
import { buildHarmonySpans, buildSlices, keyAtTick, sameKey } from "./slices";
import { computeAnalysisInvalidationRanges } from "./invalidation";
import { readSliceProlongations } from "../facts/prolongation";
import { buildHarmonyConnections } from "../rules/connections";
import { buildFunctionalTargetChains } from "../rules/targetChains";
import { buildHarmonyContextFacts } from "../rules/sharedFacts";
import type {
  AnalysisNote,
  AnalysisSlice,
  DeepReadonly,
  HarmonyAnalysis,
  MelodyTransition,
  ProjectSnapshot,
  SliceTransition,
} from "./types";

/**
 * 和声分析快照的构建。
 * 来源：SATB-Master `harmony/analysis.ts` 的 `buildHarmonyAnalysis` 及其局部辅助。
 *
 * 与源的差别仅在适配层已吸收的字段：`project.ppq` → 常量 `SATB_PPQ`、
 * `project.structure.phraseBoundaries` → 根级 `phraseBoundaries`、辅助轨字段改名。
 */

export { sameChordIdentityWithoutBass } from "./slices";

/** 递归深冻结，防止规则意外改写分析现场。 */
function deepFreeze<T>(value: T): DeepReadonly<T> {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.getOwnPropertyNames(value).forEach((key) => {
      const child = (value as Record<string, unknown>)[key];
      if (child && typeof child === "object") deepFreeze(child);
    });
    Object.freeze(value);
  }
  return value as DeepReadonly<T>;
}

/** 两个 tick 之间的和声是否属于同一区段（同一 span 完全覆盖该区间）。 */
export function sameHarmonyAtTicks(
  analysis: Pick<HarmonyAnalysis, "project"> &
    Partial<Pick<HarmonyAnalysis, "harmonySpans">>,
  previousTick: number,
  currentTick: number,
) {
  const spans =
    analysis.harmonySpans ??
    buildHarmonySpans(buildSlices(analysis.project).slices).harmonySpans;
  const start = Math.min(previousTick, currentTick);
  const end = Math.max(previousTick, currentTick);
  return spans.some((span) => span.fromTick <= start && end < span.toTick);
}

function buildSliceTransitions(
  slices: readonly AnalysisSlice[],
  sliceSpanIds: ReadonlyMap<number, string>,
) {
  return Object.freeze(
    slices.slice(1).map((current, index) => {
      const previous = slices[index];
      const changedVoiceIds = VOICE_ORDER.filter(
        (voiceId) => previous.notes[voiceId]?.id !== current.notes[voiceId]?.id,
      );
      return {
        id: `slice-transition:${previous.index}->${current.index}`,
        previousIndex: index,
        currentIndex: current.index,
        previous,
        current,
        contiguous: previous.endTick === current.tick,
        sameKey: sameKey(previous.key, current.key),
        sameHarmony:
          Boolean(sliceSpanIds.get(previous.index)) &&
          sliceSpanIds.get(previous.index) === sliceSpanIds.get(current.index),
        changedVoiceIds: Object.freeze(changedVoiceIds),
      } satisfies SliceTransition;
    }),
  );
}

function buildMelodyTransitions(
  analysis: Pick<HarmonyAnalysis, "project" | "harmonySpans">,
  notesByVoice: Record<VoiceId, AnalysisNote[]>,
) {
  const transitions: MelodyTransition[] = [];
  VOICE_ORDER.forEach((voiceId) => {
    const notes = notesByVoice[voiceId];
    for (let index = 1; index < notes.length; index += 1) {
      const previous = notes[index - 1];
      const current = notes[index];
      const previousKey = keyAtTick(
        analysis.project.keyEvents,
        previous.startTick,
      );
      const currentKey = keyAtTick(
        analysis.project.keyEvents,
        current.startTick,
      );
      transitions.push({
        id: `melody-transition:${voiceId}:${previous.id}->${current.id}`,
        voiceId,
        previous,
        current,
        contiguous:
          previous.startTick + previous.durationTicks === current.startTick,
        sameKey: sameKey(previousKey, currentKey),
        sameHarmony: sameHarmonyAtTicks(
          analysis,
          previous.startTick,
          current.startTick,
        ),
        writtenInterval: writtenInterval(previous.pitch, current.pitch),
      });
    }
  });
  return Object.freeze(transitions);
}

/**
 * 构建完整的和声分析快照。
 *
 * 调度器只向规则暴露冻结后的克隆，避免内置或未来外置规则意外改写编辑器状态。
 *
 * @param project 当前会话
 * @param revision 单调递增的版本号（用于校验异步分析结果时效性）
 * @param previousSnapshot 可选的上一次分析快照（用于计算增量失效范围）
 */
export function buildHarmonyAnalysis(
  project: SatbSession,
  revision = 0,
  previousSnapshot?: ProjectSnapshot,
): HarmonyAnalysis {
  const snapshot = deepFreeze(structuredClone(project));
  const metricTimeline = buildMetricTimeline(snapshot);
  const inputs = cadenceInputs(snapshot);
  const {
    phraseAnalysis,
    slices,
    notesByVoice,
    harmonySpans,
    sliceSpanIds,
    chordSpanIds,
    chordById,
  } = inputs;
  const noteById = new Map<string, AnalysisNote>();
  const noteVoiceById = new Map<string, VoiceId>();
  VOICE_ORDER.forEach((voiceId) =>
    notesByVoice[voiceId].forEach((note) => {
      noteById.set(note.id, note);
      noteVoiceById.set(note.id, voiceId);
    }),
  );
  const sliceTransitions = buildSliceTransitions(slices, sliceSpanIds);
  const melodyTransitions = buildMelodyTransitions(inputs, notesByVoice);
  const writtenProlongations = readSliceProlongations(
    slices,
    phraseAnalysis.boundaries.map((boundary) => boundary.tick),
  );
  const connections = buildHarmonyConnections({
    project: snapshot,
    harmonySpans,
    chordById,
    slices,
  });
  const targetChains = buildFunctionalTargetChains({
    project: snapshot,
    harmonySpans,
    chordById,
    connections,
  });
  const contextFacts = buildHarmonyContextFacts({
    slices,
    harmonySpans,
    melodyTransitions,
    sliceTransitions,
    connections,
  });
  const cadenceCandidates = detectCadences(inputs);
  const saved = snapshot.chordTrack.cadenceAnnotations;
  const cadenceAnnotations = saved.some(
    (item) => item.observedLandingTick !== undefined,
  )
    ? Object.freeze(
        saved.map((annotation) =>
          Object.freeze(
            reviewObservedCadenceAnnotation(annotation, cadenceCandidates),
          ),
        ),
      )
    : saved;
  const cadenceAtTick = new Map<
    number,
    CadenceCandidate | DeepReadonly<(typeof saved)[number]>
  >();
  cadenceCandidates.forEach((candidate) =>
    cadenceAtTick.set(candidate.fromTick, candidate),
  );
  cadenceAnnotations.forEach(
    (annotation) =>
      (annotation.observedLandingTick === undefined ||
        !annotation.stale ||
        !cadenceAtTick.has(annotation.fromTick)) &&
      cadenceAtTick.set(annotation.fromTick, annotation),
  );

  return Object.freeze({
    revision,
    project: snapshot,
    metricTimeline,
    phraseBoundaries: phraseAnalysis.boundaries,
    phraseBoundaryCandidates: phraseAnalysis.candidates,
    phraseSegments: phraseAnalysis.segments,
    cadenceCandidates,
    cadenceAnnotations,
    cadenceAtTick,
    slices,
    harmonySpans,
    sliceSpanIds,
    chordSpanIds,
    melodyTransitions,
    sliceTransitions,
    connections,
    writtenProlongations,
    targetChains,
    contextFacts,
    notesByVoice: Object.freeze(notesByVoice),
    noteById,
    noteVoiceById,
    chordById,
    invalidationRanges: Object.freeze(
      computeAnalysisInvalidationRanges(previousSnapshot, snapshot),
    ),
    auxiliarySummary: Object.freeze({
      trackCount: snapshot.tracks.filter((track) => track.kind === "auxiliary")
        .length,
      noteCount: snapshot.tracks
        .filter((track) => track.kind === "auxiliary")
        .reduce((total, track) => total + track.notes.length, 0),
    }),
  });
}
