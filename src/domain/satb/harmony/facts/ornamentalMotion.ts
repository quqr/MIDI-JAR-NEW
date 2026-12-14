import {
  chordIdentityToneSpellings,
  type ChordIdentity,
  type KeyReference,
} from "../../model/chord";
import type { MetricPosition } from "../../model/metric";
import {
  isWrittenStep,
  pitchClassEquals,
  spelledPitchEquals,
  writtenInterval,
} from "../../model/pitch";
import type { VoiceId } from "../../model/ids";
import type { NonChordToneRole } from "../../model/session";
import type { AnalysisNote, AnalysisSlice } from "../analysis/types";
/**
 * 实写装饰运动（经过音/辅助音/延留音/挂留音）的投影读取。
 * 来源：SATB-Master `harmony/facts/ornamentalMotion.ts`，逐条对照；
 * 唯一改动是 `.at(-1)` 转索引（项目 TS lib 未到 ES2022）。
 */

export interface OrnamentalFrame extends Pick<
  AnalysisSlice,
  "tick" | "endTick" | "notes" | "key" | "completeSatb"
> {
  readonly identities: readonly ChordIdentity[];
  readonly metric?: MetricPosition;
  readonly harmonyRegionId?: string;
  readonly harmonicKey?: KeyReference;
}

export interface OrnamentalPoint {
  readonly tick: number;
  readonly note: AnalysisNote;
  readonly confirmedAtTick?: number;
}

export interface WrittenOrnament {
  readonly voice: VoiceId;
  readonly role: Extract<
    NonChordToneRole,
    "passing" | "neighbor" | "suspension" | "retardation"
  >;
  readonly departure: OrnamentalPoint;
  readonly ornaments: readonly AnalysisNote[];
  readonly arrival: OrnamentalPoint;
  readonly entryTick: number;
  readonly crossedSliceTicks: readonly number[];
}

export const endOfWrittenNote = (note: AnalysisNote) =>
  note.startTick + note.durationTicks;

/** 延音保持的实写事件即使和声在下方变化，也保持同一个起音 id。 */
export function soundsWrittenEvent(
  notes: AnalysisSlice["notes"] | undefined,
  voice: VoiceId,
  note: AnalysisNote,
) {
  return notes?.[voice]?.id === note.id;
}

export function lastSoundingTick(note: AnalysisNote) {
  return endOfWrittenNote(note) - 1;
}

/** 切点由调用方提供（人工乐句、推导边界或调号声明）。 */
export function crossesWrittenBoundary(
  cuts: readonly (number | { readonly tick: number })[],
  from: number,
  to: number,
) {
  return cuts.some((cut) => {
    const tick = typeof cut === "number" ? cut : cut.tick;
    return from < tick && tick <= to;
  });
}

export function writtenStepDirection(
  from: AnalysisNote,
  to: AnalysisNote,
  chromatic = true,
): -1 | 0 | 1 {
  if (endOfWrittenNote(from) !== to.startTick) return 0;
  const interval = writtenInterval(from.pitch, to.pitch);
  const direction = interval.semitones > 0 ? 1 : -1;
  if (
    interval.diatonicSteps === 0 &&
    chromatic &&
    Math.abs(interval.semitones) === 1
  )
    return direction;
  return interval.diatonicSteps === direction && isWrittenStep(interval)
    ? direction
    : 0;
}

export interface WrittenPassingLine {
  readonly direction: -1 | 1;
  readonly leftAnchor: AnalysisNote;
  readonly rightAnchor: AnalysisNote;
  readonly chainNotes: readonly AnalysisNote[];
  readonly fromTick: number;
  readonly toTick: number;
}

/** 沿实际起音走，而不是按竖向切片数格子；端点是否属和声由调用方判定。 */
export function readWrittenPassingLine(
  note: AnalysisNote,
  previous: (note: AnalysisNote) => AnalysisNote | undefined,
  next: (note: AnalysisNote) => AnalysisNote | undefined,
  anchor: (note: AnalysisNote, side: "left" | "right") => boolean,
  intermediate: (note: AnalysisNote) => boolean,
  continuous: (left: AnalysisNote, right: AnalysisNote) => boolean,
): WrittenPassingLine | undefined {
  const before = previous(note);
  const after = next(note);
  if (!before || !after || !intermediate(note)) return;
  const direction = writtenStepDirection(before, note);
  if (!direction || writtenStepDirection(note, after) !== direction) return;
  const chainNotes = [note];
  let left = before;
  let right = after;
  while (!anchor(left, "left")) {
    if (chainNotes.length === 4 || !intermediate(left)) return;
    const earlier = previous(left);
    if (!earlier || writtenStepDirection(earlier, left) !== direction) return;
    chainNotes.unshift(left);
    left = earlier;
  }
  while (!anchor(right, "right")) {
    if (chainNotes.length === 4 || !intermediate(right)) return;
    const later = next(right);
    if (!later || writtenStepDirection(right, later) !== direction) return;
    chainNotes.push(right);
    right = later;
  }
  if (!continuous(left, right)) return;
  return {
    direction,
    leftAnchor: left,
    rightAnchor: right,
    chainNotes,
    fromTick: chainNotes[0].startTick,
    toTick: right.startTick,
  };
}

export function belongsToWrittenHarmony(
  identity: ChordIdentity,
  voice: VoiceId,
  note: AnalysisNote,
) {
  return voice === "bass"
    ? pitchClassEquals(identity.bass, note.pitch)
    : chordIdentityToneSpellings(identity).some((tone) =>
        pitchClassEquals(tone, note.pitch),
      );
}

/** 可能的结构性替代音，顺序即「覆盖度相同」时的取舍顺序。 */
export function structuralOrnamentNotes(
  ornament: WrittenOrnament,
  identity: ChordIdentity,
) {
  const horizontal =
    ornament.role === "passing" || ornament.role === "neighbor";
  const anchors = horizontal
    ? [ornament.departure, ornament.arrival]
    : [ornament.arrival];
  return anchors
    .map((point) => point.note)
    .filter(
      (note, index, notes) =>
        belongsToWrittenHarmony(identity, ornament.voice, note) &&
        !notes
          .slice(0, index)
          .some((other) => spelledPitchEquals(other.pitch, note.pitch)),
    );
}
