import { chordIdentityInversion } from "../../model/chord";
import type { AnalysisSlice, HarmonySpan } from "../analysis/types";
import { clipHarmonySpan, spanEndpointSlice } from "../facts/span";
import type { PhraseSegment } from "../phrase";
import { releasesDeceptiveArrival } from "./phraseEndings";
import {
  isFifthDegreeDominant,
  isRootPosition,
  writtenBassMatches,
} from "./context";
import type { DominantApproach } from "./approach";
import type { CadenceEvidence, CadenceSpanFacts } from "./model";

/**
 * 检测流程的公共判定：乐句内区段裁剪、齐休、半终止落点、收束释放。
 * 来源：SATB-Master `harmony/cadence/detect.ts` 第 227–265、243–259、545–565、663–675 行。
 */

interface SpanSource {
  readonly harmonySpans: readonly HarmonySpan[];
  readonly slices: readonly AnalysisSlice[];
}

export function spansForPhrase(analysis: SpanSource, phrase: PhraseSegment) {
  return analysis.harmonySpans.flatMap((span) => {
    const part = clipHarmonySpan(
      span,
      analysis.slices,
      phrase.fromTick,
      phrase.toTick,
    );
    if (!part) return [];
    if (part.toTick < span.toTick && phrase.endBoundary?.source !== "manual") {
      const lastIndex = part.sliceIndices[part.sliceIndices.length - 1]!;
      const following = analysis.slices[lastIndex + 1];
      if (
        following?.tick !== part.toTick ||
        (following.attackVoiceIds.length !== 4 &&
          !releasesDeceptiveArrival(
            spanEndpointSlice(analysis.slices, part, "first"),
            following,
          ))
      )
        return [];
    }
    return [part];
  });
}

export function followsTonicRevoicingRelease(
  slices: readonly AnalysisSlice[],
  terminal: CadenceSpanFacts,
  boundary: PhraseSegment["endBoundary"],
  beatTicks: number | undefined,
) {
  const lastIndex =
    terminal.span.sliceIndices[terminal.span.sliceIndices.length - 1]!;
  for (let index = lastIndex + 1; index < slices.length; index++) {
    const slice = slices[index];
    if (!Object.keys(slice.notes).length) continue;
    const rest = slice.tick - terminal.span.toTick;
    if (rest <= 0) return false;
    // 推导出的内部收束需要多于一个静默的分析细分。
    return (
      boundary?.source === "manual" ||
      (beatTicks !== undefined && rest >= beatTicks)
    );
  }
  return true;
}

export function halfLandingTick(approach: DominantApproach) {
  const last = approach.path[approach.path.length - 1]!;
  const arrival =
    approach.path.find(
      (fact) =>
        isFifthDegreeDominant(fact) &&
        isRootPosition(fact) &&
        writtenBassMatches(fact),
    ) ?? last;
  return arrival.span.fromTick;
}

export function writtenEndingRest(
  slices: readonly AnalysisSlice[],
  ending: CadenceSpanFacts,
  restart: number,
  writtenBeatAt: (tick: number) => number | undefined,
): CadenceEvidence | undefined {
  const release = ending.span.toTick;
  const beat = writtenBeatAt(release - 1);
  const frame = spanEndpointSlice(slices, ending.span, "last")!;
  if (
    !beat ||
    !frame ||
    restart - release < beat / 2 ||
    release - ending.span.fromTick < beat
  )
    return undefined;
  const notes = Object.values(frame.notes);
  if (
    notes.length < 3 ||
    notes.some((note) => note.startTick + note.durationTicks !== release)
  )
    return undefined;
  let through = release;
  for (let i = frame.index + 1; through < restart && i < slices.length; i++) {
    const next = slices[i];
    if (next.tick !== through || Object.keys(next.notes).length)
      return undefined;
    through = next.endTick;
  }
  if (through < restart) return undefined;
  return {
    code: "articulated-interior-ending",
    value: "三个以上声部在实际休止前同时释放",
    refs: notes.map((note) => note.id),
  };
}

interface HarmonizedEndSource {
  readonly project: {
    readonly lengthTicks: number;
    readonly tracks: readonly {
      readonly kind: string;
      readonly notes: readonly { startTick: number; durationTicks: number }[];
    }[];
  };
  readonly slices: readonly AnalysisSlice[];
}

export function hasHarmonizedPhraseEnd(
  {
    analysis,
    writtenBeatAt,
  }: {
    analysis: HarmonizedEndSource;
    writtenBeatAt: (tick: number) => number | undefined;
  },
  phrase: PhraseSegment,
  terminal: CadenceSpanFacts,
) {
  const terminalRole = terminal.span.semantics?.cadenceRole;
  if (
    (terminalRole === "pedal64" || terminalRole === "passing64") &&
    terminal.chord &&
    chordIdentityInversion(terminal.chord.identity) === 2
  )
    return false;
  if (terminal.span.toTick === phrase.toTick) return true;
  if (phrase.toTick !== analysis.project.lengthTicks) {
    return Boolean(
      writtenEndingRest(
        analysis.slices,
        terminal,
        phrase.toTick,
        writtenBeatAt,
      ),
    );
  }
  const lastRelease = analysis.project.tracks
    .filter((track) => track.kind === "voice")
    .reduce(
      (end, track) =>
        track.notes.reduce(
          (latest, note) =>
            Math.max(latest, note.startTick + note.durationTicks),
          end,
        ),
      0,
    );
  return terminal.span.toTick === lastRelease;
}
