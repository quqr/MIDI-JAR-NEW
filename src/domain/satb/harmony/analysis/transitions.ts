import { VOICE_ORDER, type VoiceId } from "../../model/ids";
import { writtenInterval } from "../../model/pitch";
import type {
  AnalysisNote,
  AnalysisSlice,
  HarmonySpan,
  MelodyTransition,
  ProjectSnapshot,
  SliceTransition,
} from "./types";
import { keyAtTick, sameKey } from "./slices";

/** 切片与旋律转换。来源：SATB-Master `src/domain/harmony/analysis.ts` 对应函数。 */

/** 两个 tick 是否落在同一个和声区段内（包含两端，用于「同和声」判定）。 */
export function sameHarmonyAtTicks(
  spans: readonly HarmonySpan[],
  previousTick: number,
  currentTick: number,
) {
  const start = Math.min(previousTick, currentTick);
  const end = Math.max(previousTick, currentTick);
  return spans.some((span) => span.fromTick <= start && end < span.toTick);
}

export function buildSliceTransitions(
  slices: readonly AnalysisSlice[],
  sliceSpanIds: ReadonlyMap<number, string>,
): readonly SliceTransition[] {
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

export function buildMelodyTransitions(input: {
  project: ProjectSnapshot;
  notesByVoice: Record<VoiceId, AnalysisNote[]>;
  harmonySpans: readonly HarmonySpan[];
}): readonly MelodyTransition[] {
  const { project, notesByVoice, harmonySpans } = input;
  const transitions: MelodyTransition[] = [];
  VOICE_ORDER.forEach((voiceId) => {
    const notes = notesByVoice[voiceId] ?? [];
    for (let index = 1; index < notes.length; index += 1) {
      const previous = notes[index - 1];
      const current = notes[index];
      const previousKey = keyAtTick(project.keyEvents, previous.startTick);
      const currentKey = keyAtTick(project.keyEvents, current.startTick);
      transitions.push({
        id: `melody-transition:${voiceId}:${previous.id}->${current.id}`,
        voiceId,
        previous,
        current,
        contiguous:
          previous.startTick + previous.durationTicks === current.startTick,
        sameKey: sameKey(previousKey, currentKey),
        sameHarmony: sameHarmonyAtTicks(
          harmonySpans,
          previous.startTick,
          current.startTick,
        ),
        writtenInterval: writtenInterval(previous.pitch, current.pitch),
      });
    }
  });
  return Object.freeze(transitions);
}
