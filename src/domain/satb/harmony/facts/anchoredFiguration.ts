import {
  chordIdentityToneSpellings,
  type ChordIdentity,
} from "../../model/chord";
import { pitchClassEquals, spelledPitchEquals } from "../../model/pitch";
import { VOICE_ORDER, type VoiceId } from "../../model/ids";
import type { AnalysisNote } from "../analysis/types";
import {
  readWrittenPassingLine,
  writtenStepDirection,
  type OrnamentalFrame,
} from "./ornamentalMotion";

/**
 * 锚定装饰：两个独立确立的音响之间的实写线。
 * 来源：SATB-Master `harmony/facts/anchoredFiguration.ts`；
 * 唯一改动是 `.at(-1)` 转索引（项目 TS lib 未到 ES2022）。
 */

type Frame = Pick<OrnamentalFrame, "tick" | "endTick" | "notes" | "metric">;
type Assignment = Record<string, "passing" | "neighbor">;

/** 每个内部起音都需要自己的端点，跨保持音切片也不例外。 */
export function anchoredFiguration(
  frames: readonly Frame[],
  source: ChordIdentity,
  destination: ChordIdentity,
) {
  const first = frames[0],
    last = frames[frames.length - 1]!;
  const tones = chordIdentityToneSpellings(source),
    landing = chordIdentityToneSpellings(destination);
  const assignments: Assignment = {};
  const member = (n: AnalysisNote) =>
    tones.some((t) => pitchClassEquals(t, n.pitch));
  const active = new Set<VoiceId>();
  for (const voice of VOICE_ORDER) {
    const notes: AnalysisNote[] = [];
    for (const frame of frames) {
      const note = frame.notes[voice];
      if (!note) return;
      if (notes[notes.length - 1]?.id !== note.id) notes.push(note);
    }
    for (const [index, note] of notes.entries()) {
      if (index === 0 || note.startTick >= last.tick || member(note)) continue;
      if (voice === "bass") return;
      const before = notes[index - 1],
        after = notes[index + 1];
      if (!after) return;
      const anchored = (n: AnalysisNote) =>
        !n.nonChordToneRole &&
        (n.startTick >= last.tick
          ? landing.some((t) => pitchClassEquals(t, n.pitch))
          : member(n));
      const direction = writtenStepDirection(before, note);
      const neighbor =
        direction &&
        anchored(before) &&
        anchored(after) &&
        spelledPitchEquals(before.pitch, after.pitch) &&
        writtenStepDirection(note, after) === -direction;
      const role = neighbor ? "neighbor" : "passing";
      if (note.nonChordToneRole && note.nonChordToneRole !== role) return;
      if (
        !neighbor &&
        !readWrittenPassingLine(
          note,
          (n) => notes[notes.indexOf(n) - 1],
          (n) => notes[notes.indexOf(n) + 1],
          anchored,
          (n) => !n.nonChordToneRole || n.nonChordToneRole === "passing",
          () => true,
        )
      )
        return;
      assignments[note.id] = role;
      active.add(voice);
    }
  }
  if (active.size > 2) return;
  // 独立的和声起音可以与旋律级进同刻发生。在装饰内部，每个改变的声部都必须
  // 参与其中，或在字面结构切片上重排成员；重击的伴奏和弦是新的和声事件。
  for (const frame of frames.slice(1, -1)) {
    const outside = Object.values(frame.notes).filter((n) => !member(n));
    if (!outside.length) continue;
    if (
      outside.some((n) => !assignments[n.id]) ||
      frame.metric?.confidence !== "certain" ||
      !first.metric ||
      frame.metric.level >= first.metric.level ||
      VOICE_ORDER.some((v) => {
        const n = frame.notes[v]!;
        return n.startTick === frame.tick && !assignments[n.id];
      })
    )
      return;
  }
  return assignments;
}
