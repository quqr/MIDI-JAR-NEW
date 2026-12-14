import {
  chordIdentityToneSpellings,
  chordToneSpellings,
  primaryHarmonyInterpretation,
  QUALITY_INTERVALS,
  type ChordIdentity,
  type ChordQuality,
} from "../../model/chord";
import { SATB_PPQ } from "../../model/constants";
import { VOICE_ORDER, type VoiceId } from "../../model/ids";
import {
  normalizePitchClassNumber,
  pitchClassEquals,
  pitchClassValue,
  stepIndex,
  toMidi,
  type SpelledPitch,
  type SpelledPitchClass,
} from "../../model/pitch";
import type { NonChordToneRole } from "../../model/session";
import type {
  AnalysisNote,
  AnalysisSlice,
  ProjectSnapshot,
} from "../analysis/types";
import {
  belongsToWrittenHarmony,
  structuralOrnamentNotes,
  type OrnamentalFrame,
  type WrittenOrnament,
} from "./ornamentalMotion";
import { createWrittenOrnamentReader } from "./ornamentalMotionReader";
import { observeVoicePairMotion, writtenPerfectClass } from "./voicePairMotion";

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

export function soundsDeclaredChord(
  slice: Pick<AnalysisSlice, "chord" | "completeSatb" | "notes">,
) {
  return (
    !!slice.chord &&
    slice.completeSatb &&
    !!slice.notes.bass &&
    soundsCompleteWrittenChord(
      slice.chord.identity,
      Object.values(slice.notes),
      slice.notes.bass,
    )
  );
}

/** 精确拼写与音区，角色由调用方按本帧的不协和情况指定；音符事件本身不改写。 */
export function soundsWrittenMemberSet(
  slice: Pick<AnalysisSlice, "completeSatb" | "notes">,
  allowed: readonly SpelledPitchClass[],
  required: readonly SpelledPitchClass[] = allowed,
) {
  const bass = slice.notes.bass;
  if (!slice.completeSatb || !bass) return false;
  const notes = Object.values(slice.notes);
  return (
    notes.every(
      (note) =>
        toMidi(note.pitch) >= toMidi(bass.pitch) &&
        allowed.some((tone) => pitchClassEquals(note.pitch, tone)),
    ) &&
    required.every((tone) =>
      notes.some((note) => pitchClassEquals(note.pitch, tone)),
    )
  );
}

const writtenQualities = Object.keys(QUALITY_INTERVALS) as ChordQuality[];

export function readCompleteWrittenChord(
  slice: AnalysisSlice,
): ChordIdentity | undefined {
  if (slice.chord)
    return soundsDeclaredChord(slice) ? slice.chord.identity : undefined;
  return readSoundingTertianIdentity(slice);
}

/** 从实写音高反推完整的三和弦或七和弦，即使标记与实写不一致。 */
export function readSoundingTertianIdentity(
  slice: Pick<AnalysisSlice, "completeSatb" | "notes">,
  allowPreparedConsonance = false,
): ChordIdentity | undefined {
  const bass = slice.notes.bass;
  if (!slice.completeSatb || !bass) return;
  const notes = Object.values(slice.notes).map((note) =>
    allowPreparedConsonance &&
    (note.nonChordToneRole === "suspension" ||
      note.nonChordToneRole === "retardation")
      ? { ...note, nonChordToneRole: undefined }
      : note,
  );
  for (const { pitch: root } of notes) {
    for (const quality of writtenQualities) {
      if (
        soundsCompleteWrittenTones(
          chordToneSpellings(root, quality),
          notes,
          bass,
        )
      ) {
        return {
          root: { step: root.step, alter: root.alter },
          bass: { step: bass.pitch.step, alter: bass.pitch.alter },
          structure: {
            kind: "tertian",
            quality,
            extensions: [],
            alterations: [],
          },
        };
      }
    }
  }
}

/** 识别完整的实写三和弦/七和弦，允许不在本地功能目录内的读法。 */
export function hasCompleteWrittenTertianVoicing(
  pitches: readonly SpelledPitchClass[],
) {
  const bySound = new Map<number, SpelledPitchClass>();
  for (const pitch of pitches) {
    const sound = pitchClassValue(pitch);
    const previous = bySound.get(sound);
    if (previous && !pitchClassEquals(previous, pitch)) return false;
    bySound.set(sound, pitch);
  }
  const distinct = [...bySound.values()];
  if (distinct.length !== 3 && distinct.length !== 4) return false;

  return distinct.some((root) => {
    let current = root;
    for (let degree = 1; degree < distinct.length; degree++) {
      const nextStep = (stepIndex(current.step) + 2) % 7;
      const next = distinct.find((pitch) => stepIndex(pitch.step) === nextStep);
      if (!next) return false;
      const third = normalizePitchClassNumber(
        pitchClassValue(next) - pitchClassValue(current),
      );
      if (third !== 3 && third !== 4) return false;
      current = next;
    }
    return true;
  });
}

export interface StructuralVoice {
  readonly voice: VoiceId;
  readonly sounding: AnalysisNote;
  readonly structural: AnalysisNote;
  readonly ornament?: WrittenOrnament;
}

export interface StructuralVoicing {
  readonly voices: readonly StructuralVoice[];
  readonly bass?: StructuralVoice;
  readonly unresolved: readonly VoiceId[];
  readonly missing: readonly SpelledPitchClass[];
}

/** 延音的上声部下只换低音，可能造出一个完整的偶成和弦。 */
export function canMaskHeldVoices(
  frame: OrnamentalFrame,
  previous?: OrnamentalFrame,
) {
  const bass = frame.notes.bass;
  const prior = previous?.notes.bass;
  return (
    !!bass &&
    !!prior &&
    previous.completeSatb &&
    frame.completeSatb &&
    bass.startTick === frame.tick &&
    !pitchClassEquals(prior.pitch, bass.pitch) &&
    previous.endTick === frame.tick &&
    VOICE_ORDER.filter(
      (v) => v !== "bass" && frame.notes[v]?.id === previous.notes[v]?.id,
    ).length >= 2
  );
}

function provedHeldArrival(
  frames: readonly OrnamentalFrame[],
  indices: ReadonlyMap<number, number>,
  index: number,
  identity: ChordIdentity,
  motions: readonly WrittenOrnament[],
) {
  const frame = frames[index];
  const before = frames[index - 1];
  if (
    !canMaskHeldVoices(frame, before) ||
    motions.length < 2 ||
    !before.identities.some((chord) =>
      soundsCompleteWrittenChord(
        chord,
        Object.values(before.notes),
        before.notes.bass!,
      ),
    ) ||
    !motions.every(
      (m) =>
        m.voice !== "bass" &&
        (m.role === "suspension" || m.role === "retardation") &&
        m.departure.note.id === frame.notes[m.voice]?.id &&
        m.entryTick === frame.tick,
    )
  )
    return false;
  const end = indices.get(Math.max(...motions.map((m) => m.arrival.tick)))!;
  const landed = frames[end];
  return (
    frames
      .slice(index, end + 1)
      .every((part) => part.notes.bass?.id === frame.notes.bass?.id) &&
    motions.every((m) => landed.notes[m.voice]?.id === m.arrival.note.id) &&
    soundsCompleteWrittenChord(
      identity,
      Object.values(landed.notes),
      landed.notes.bass!,
    )
  );
}

/** 保持表面事件不变；按成员覆盖度排序已证明的同声部端点，
 * 并拒绝把其它声部放到低音之下的复原。 */
export function createStructuralVoicingReader(
  frames: readonly OrnamentalFrame[],
  cuts: readonly number[],
  maxMotionTicks: number,
) {
  const ornamentAt = createWrittenOrnamentReader(frames, cuts, maxMotionTicks);
  const byTick = new Map(frames.map((frame, index) => [frame.tick, index]));
  return (
    index: number,
    identity: ChordIdentity,
  ): StructuralVoicing | undefined => {
    const frame = frames[index];
    if (!frame?.completeSatb) return;
    const tones = chordIdentityToneSpellings(identity);
    const surface = VOICE_ORDER.map((voice) => frame.notes[voice]!);
    const literal =
      surface.every((note) => !note.nonChordToneRole) &&
      hasCompleteWrittenTertianVoicing(surface.map((note) => note.pitch));
    if (literal && !canMaskHeldVoices(frame, frames[index - 1])) return;
    const options: StructuralVoice[][] = [];
    const unresolved: VoiceId[] = [];
    let retained = 0;
    for (const voice of VOICE_ORDER) {
      const sounding = frame.notes[voice]!;
      if (
        belongsToWrittenHarmony(identity, voice, sounding) &&
        (!sounding.nonChordToneRole ||
          sounding.nonChordToneRole === "suspension" ||
          sounding.nonChordToneRole === "retardation")
      ) {
        options.push([{ voice, sounding, structural: sounding }]);
        retained++;
        continue;
      }
      const ornament = ornamentAt(index, voice, identity);
      const endpoints = ornament
        ? structuralOrnamentNotes(ornament, identity)
        : [];
      if (endpoints.length) {
        options.push(
          endpoints.map((structural) => ({
            voice,
            sounding,
            structural,
            ornament,
          })),
        );
      } else {
        unresolved.push(voice);
      }
    }
    if (!retained || !options.some((voices) => voices[0].ornament)) return;

    const motions = options.flatMap((choices) =>
      choices[0].ornament ? [choices[0].ornament] : [],
    );
    if (
      (motions.length === 3 &&
        motions.every(
          (motion) => motion.role === "neighbor" || motion.role === "passing",
        )) ||
      motions.some((motion) =>
        hasWrittenPerfectParallel(frames, byTick, motion),
      )
    )
      return;
    if (literal && !provedHeldArrival(frames, byTick, index, identity, motions))
      return;
    let best: StructuralVoicing | undefined;
    const choose = (i: number, voices: readonly StructuralVoice[]) => {
      if (i < options.length) {
        for (const item of options[i]) choose(i + 1, [...voices, item]);
        return;
      }
      const bass = voices.find((item) => item.voice === "bass");
      if (
        bass &&
        voices.some(
          (item) =>
            toMidi(item.structural.pitch) < toMidi(bass.structural.pitch),
        )
      )
        return;
      const missing = tones.filter(
        (tone) =>
          !voices.some((item) => pitchClassEquals(tone, item.structural.pitch)),
      );
      if (!best || missing.length < best.missing.length)
        best = { voices, bass, unresolved, missing };
    };
    choose(0, []);
    return best;
  };
}

/** 装饰投影不得掩盖它自己声部可听的平行运动；规则仍独立分析全部发声音对。 */
function hasWrittenPerfectParallel(
  frames: readonly OrnamentalFrame[],
  indices: ReadonlyMap<number, number>,
  motion: WrittenOrnament,
) {
  const events = new Set(motion.ornaments.map((note) => note.id));
  return motion.crossedSliceTicks.some((tick) => {
    const i = indices.get(tick)!;
    const before = frames[i - 1]?.notes;
    const after = frames[i].notes;
    const from = before?.[motion.voice];
    const to = after[motion.voice];
    if (!from || !to || (!events.has(from.id) && !events.has(to.id)))
      return false;
    return VOICE_ORDER.some((voice) => {
      if (voice === motion.voice) return false;
      const left = before[voice];
      const right = after[voice];
      if (!left || !right) return false;
      const pair = observeVoicePairMotion(from, left, to, right);
      if (
        pair.firstMotion === "stationary" ||
        pair.secondMotion === "stationary"
      )
        return false;
      const interval = writtenPerfectClass(pair.previousInterval);
      return (
        interval !== 0 && interval === writtenPerfectClass(pair.currentInterval)
      );
    });
  });
}

/** 从切片直接构造结构化声部读取器（人工乐句边界与调号声明作为切口）。 */
export function createSliceStructuralVoicingReader(
  slices: readonly AnalysisSlice[],
  project: ProjectSnapshot,
  metricAt: (tick: number) => OrnamentalFrame["metric"],
) {
  const cuts = [
    ...project.phraseBoundaries
      .filter((boundary) => boundary.source === "manual")
      .map((boundary) => boundary.tick),
    ...project.keyEvents.map((event) => event.tick),
  ];
  const frames = slices.map((slice) => {
    const identity =
      slice.chord?.identity ?? readSoundingTertianIdentity(slice, true);
    return {
      ...slice,
      identities: identity ? [identity] : [],
      harmonyRegionId: slice.chord?.id,
      metric: metricAt(slice.tick),
      harmonicKey:
        slice.chord?.semantics &&
        primaryHarmonyInterpretation(slice.chord.semantics).localKey,
    };
  });
  return createStructuralVoicingReader(frames, cuts, 2 * SATB_PPQ);
}
