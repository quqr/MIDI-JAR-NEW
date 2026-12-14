import {
  chordIdentityToneSpellings,
  type ChordIdentity,
} from "../../model/chord";
import {
  pitchClassEquals,
  toMidi,
  type SpelledPitch,
  type SpelledPitchClass,
} from "../../model/pitch";
import type { NonChordToneRole } from "../../model/session";

/**
 * 按实写音检查「和弦是否被完整奏出」。
 * 来源：SATB-Master `harmony/facts/writtenVoicing.ts`，本文件只带出
 * `soundsComplete*` 三件套；装饰音投影与结构化声部读取器依赖
 * `ornamentalMotion` / `voicePairMotion`，随规则批次移植。
 */

export interface WrittenVoicingNote {
  readonly pitch: SpelledPitch;
  readonly nonChordToneRole?: NonChordToneRole;
  readonly id?: string;
}

/** 逐个检查和弦成员与显式角色，与音区无关。 */
export function soundsCompleteWrittenMembers(
  tones: readonly SpelledPitchClass[],
  notes: readonly WrittenVoicingNote[],
  passingNoteId?: string,
) {
  return (
    notes.every(
      (note) =>
        !note.nonChordToneRole ||
        (passingNoteId !== undefined &&
          note.id === passingNoteId &&
          note.nonChordToneRole === "passing"),
    ) &&
    tones.every((tone) =>
      notes.some((note) => pitchClassEquals(note.pitch, tone)),
    )
  );
}

/** 额外检查实际低音音区：所有音都不低于低音。 */
export function soundsCompleteWrittenTones(
  tones: readonly SpelledPitchClass[],
  notes: readonly WrittenVoicingNote[],
  bass: Pick<WrittenVoicingNote, "pitch">,
  passingNoteId?: string,
) {
  const lowest = toMidi(bass.pitch);
  return (
    notes.every((note) => toMidi(note.pitch) >= lowest) &&
    soundsCompleteWrittenMembers(tones, notes, passingNoteId)
  );
}

export function soundsCompleteWrittenChord(
  identity: ChordIdentity,
  notes: readonly WrittenVoicingNote[],
  bass: Pick<WrittenVoicingNote, "pitch">,
  passingNoteId?: string,
) {
  return (
    pitchClassEquals(bass.pitch, identity.bass) &&
    soundsCompleteWrittenTones(
      chordIdentityToneSpellings(identity),
      notes,
      bass,
      passingNoteId,
    )
  );
}
