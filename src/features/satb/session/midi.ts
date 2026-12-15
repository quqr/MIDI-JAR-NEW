import { Midi } from "@tonejs/midi";
import { SATB_PPQ } from "@/domain/satb/model/constants";
import { createId, VOICE_ORDER, type VoiceId } from "@/domain/satb/model/ids";
import { spellMidi } from "@/domain/satb/model/pitch";
import {
  createEmptySession,
  getVoiceTrack,
  touchSession,
  type NoteEvent,
  type SatbSession,
} from "@/domain/satb/model/session";
import { ticksForMeasures } from "@/domain/satb/model/time";

/**
 * 四声部会话 ↔ 标准 MIDI 文件。
 * 导出：4 条声部轨 + 额外声部轨，保留速度/拍号。
 * 导入：按平均音高从高到低分配 S/A/T/B，其余轨道进额外声部，打击乐轨丢弃并记告警。
 */

export interface MidiImportWarning {
  code: "dropped-percussion" | "dropped-empty-track" | "truncated-notes";
  track: string;
}

export interface MidiImportResult {
  session: SatbSession;
  warnings: MidiImportWarning[];
}

function sessionTempos(session: SatbSession, ratio: number) {
  return session.tempoEvents.map((event) => ({
    ticks: Math.round(event.tick * ratio),
    bpm: event.bpm,
  }));
}

export function sessionToMidi(session: SatbSession): Uint8Array {
  const midi = new Midi();
  // 库的 ppq 只读；导出时把 960 tick 换算到文件实际 ppq。
  const ratio = midi.header.ppq / SATB_PPQ;
  midi.header.tempos = sessionTempos(session, ratio);
  midi.header.timeSignatures = session.meterEvents.map((event) => ({
    ticks: Math.round(event.tick * ratio),
    timeSignature: [event.numerator, event.denominator] as [number, number],
  }));

  for (const voice of VOICE_ORDER) {
    const track = getVoiceTrack(session, voice);
    if (!track) continue;
    const midiTrack = midi.addTrack();
    midiTrack.name = track.name;
    midiTrack.channel = VOICE_ORDER.indexOf(voice);
    for (const note of track.notes) {
      midiTrack.addNote({
        midi: midiPitchOf(note),
        ticks: Math.round(note.startTick * ratio),
        durationTicks: Math.round(note.durationTicks * ratio),
        velocity: note.velocity / 127,
      });
    }
  }

  for (const track of session.tracks) {
    if (track.kind !== "auxiliary" || track.notes.length === 0) continue;
    const midiTrack = midi.addTrack();
    midiTrack.name = track.name;
    midiTrack.channel = track.program > 0 ? 1 : 0;
    midiTrack.instrument.number = track.program;
    for (const note of track.notes) {
      midiTrack.addNote({
        midi: midiPitchOf(note),
        ticks: Math.round(note.startTick * ratio),
        durationTicks: Math.round(note.durationTicks * ratio),
        velocity: note.velocity / 127,
      });
    }
  }

  return midi.toArray();
}

const STEPS = ["C", "D", "E", "F", "G", "A", "B"];
const NATURALS = [0, 2, 4, 5, 7, 9, 11];

export function midiPitchOf(note: NoteEvent) {
  const { step, alter, octave } = note.pitch;
  return (octave + 1) * 12 + NATURALS[STEPS.indexOf(step)] + alter;
}

function measureCeil(lengthTicks: number) {
  const measure = SATB_PPQ * 4;
  return Math.max(measure, Math.ceil(lengthTicks / measure) * measure);
}

export function midiToSession(
  data: ArrayBuffer | Uint8Array,
  options: { title?: string } = {},
): MidiImportResult {
  const midi = new Midi(data);
  const warnings: MidiImportWarning[] = [];
  const ppq = midi.header.ppq || SATB_PPQ;

  const trackInfos = midi.tracks.map((track) => {
    const notes = track.notes.filter((note) => note.durationTicks > 0);
    const average =
      notes.length > 0
        ? notes.reduce((sum, note) => sum + note.midi, 0) / notes.length
        : 0;
    return { track, notes, average };
  });

  const usable = trackInfos.filter((info) => {
    if (info.track.channel === 9) {
      warnings.push({
        code: "dropped-percussion",
        track: info.track.name || "percussion",
      });
      return false;
    }
    if (info.notes.length === 0) {
      warnings.push({
        code: "dropped-empty-track",
        track: info.track.name || "empty",
      });
      return false;
    }
    return true;
  });

  usable.sort((left, right) => right.average - left.average);
  const session = createEmptySession({
    title: options.title ?? "MIDI import",
    measures: 4,
  });
  const key = session.keyEvents[0];

  const scale = SATB_PPQ / ppq;
  let maxTick = 0;

  const assign = (voice: VoiceId, info: (typeof usable)[number]) => {
    const target = getVoiceTrack(session, voice);
    if (!target) return;
    target.notes = info.notes
      .map((note) => {
        const startTick = Math.round(note.ticks * scale);
        const durationTicks = Math.max(
          1,
          Math.round(note.durationTicks * scale),
        );
        maxTick = Math.max(maxTick, startTick + durationTicks);
        const imported: NoteEvent = {
          id: createId("note"),
          startTick,
          durationTicks,
          pitch: spellMidi(note.midi, { tonic: key.tonic, mode: key.mode }),
          velocity: Math.max(1, Math.min(127, Math.round(note.velocity * 127))),
          locked: false,
          spellingSource: "midi-inferred",
        };
        return imported;
      })
      .sort((a, b) => a.startTick - b.startTick);
  };

  const primary = usable.slice(0, 4);
  VOICE_ORDER.forEach((voice, index) => {
    const info = primary[index];
    if (info) assign(voice, info);
  });

  for (const info of usable.slice(4)) {
    session.tracks.push({
      id: createId("aux"),
      kind: "auxiliary",
      role: "midi-import",
      participatesInHarmony: false,
      monophonic: false,
      name: info.track.name || "MIDI track",
      shortName: (info.track.name || "MIDI").slice(0, 4),
      notes: info.notes.map((note) => ({
        id: createId("note"),
        startTick: Math.round(note.ticks * scale),
        durationTicks: Math.max(1, Math.round(note.durationTicks * scale)),
        pitch: spellMidi(note.midi, { tonic: key.tonic, mode: key.mode }),
        velocity: Math.max(1, Math.min(127, Math.round(note.velocity * 127))),
        locked: false,
        spellingSource: "midi-inferred" as const,
      })),
      visible: true,
      muted: false,
      solo: false,
      locked: false,
      volume: 0.85,
      pan: 0,
      program: info.track.instrument?.number ?? 0,
      showInScorePreview: false,
    });
  }

  if (midi.header.tempos.length > 0) {
    session.tempoEvents = midi.header.tempos.map((tempo) => ({
      id: createId("tempo"),
      tick: Math.round(tempo.ticks * scale),
      bpm: tempo.bpm,
    }));
    if (session.tempoEvents[0].tick !== 0)
      session.tempoEvents.unshift({ id: createId("tempo"), tick: 0, bpm: 120 });
  }

  if (midi.header.timeSignatures.length > 0) {
    session.meterEvents = midi.header.timeSignatures.map((signature) => ({
      id: createId("meter"),
      tick: Math.round(signature.ticks * scale),
      numerator: signature.timeSignature[0],
      denominator: signature.timeSignature[1] as 2 | 4 | 8 | 16,
    }));
    if (session.meterEvents[0].tick !== 0)
      session.meterEvents.unshift({
        id: createId("meter"),
        tick: 0,
        numerator: 4,
        denominator: 4,
      });
  }

  const lengthTicks = measureCeil(
    Math.max(maxTick, ticksForMeasures(session, 4)),
  );
  session.lengthTicks = lengthTicks;
  session.loop = { enabled: false, startTick: 0, endTick: lengthTicks };
  touchSession(session);

  return { session, warnings };
}
